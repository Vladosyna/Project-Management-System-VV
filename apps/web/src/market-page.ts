// MI-5 (D-37 decisions 1 and 3): calls and logic of the market's own page, outside the staff session (/api/market). Kept
// apart from the screen so it is tested on its own.
import type { MarketField, CrewMember } from './api.ts';

export interface MarketPageField extends MarketField {
  /** The answer is usually the same for every store of the country: "fill for all open stores" is offered. */
  readonly common: boolean;
}
export interface MarketPageForm {
  readonly requestId: string;
  readonly name: string;
  readonly status: string;
  readonly dueOn: string | null;
  readonly progress: { answered: number; required: number; tbc: number };
  readonly missing: readonly string[];
  /** Submitted and not returned: it can still be changed, each change is recorded (MI-6). */
  readonly submitted: boolean;
  /** Required answers still missing before it can be submitted. */
  readonly toSubmit: readonly string[];
  readonly fields: readonly MarketPageField[];
}
export interface MarketStore {
  readonly id: string;
  readonly projectId: string;
  readonly name: string;
  readonly city: string;
  readonly forms: readonly MarketPageForm[];
}

const call = (path: string, body?: unknown) =>
  fetch(`/api/market${path}`, {
    credentials: 'same-origin',
    ...(body === undefined
      ? {}
      : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
  });

/** A store the market proposed: waiting, or refused with the reason. A created one is in the list of stores. */
export interface ProposedStore {
  readonly id: string;
  readonly name: string;
  readonly city: string;
  readonly status: 'open' | 'rejected';
  readonly reason: string | null;
}
export interface MarketData {
  readonly stores: readonly MarketStore[];
  readonly proposed: readonly ProposedStore[];
  /** I10 (D-87): what the stores' firewall must let the sensors reach; empty when Vionvision has not chosen a list yet. */
  readonly firewall: readonly {
    readonly hosts: readonly string[];
    readonly ip: string;
    readonly ports: readonly number[];
  }[];
  /** D-50: the confirmed people who come to the stores, until the visit is closed. */
  readonly visits: readonly {
    readonly siteId: string;
    readonly on: string;
    readonly members: readonly CrewMember[];
  }[];
  /** The server takes photos and files. */
  readonly files: boolean;
}
/** The stores of the link; undefined when the person has to sign in (again). */
export async function loadMarketStores(): Promise<MarketData | undefined> {
  const res = await call('/forms/all');
  if (res.status === 401) return undefined;
  if (!res.ok) throw new Error(`GET /api/market/forms/all → ${String(res.status)}`);
  return (await res.json()) as MarketData;
}

export type CodeOutcome = 'sent' | 'closed' | 'invalid' | 'too_many' | 'domain' | 'failed';
const CODE: Record<number, CodeOutcome> = {
  202: 'sent',
  400: 'invalid',
  // 401: the server has no market page switched on; 404: the link expired or was taken back.
  401: 'closed',
  404: 'closed',
  409: 'too_many',
  // D-99: the link is for other e-mail domains.
  422: 'domain',
  429: 'too_many',
};
export const askMarketCode = async (input: { token: string; name: string; email: string }) =>
  CODE[(await call('/code', input)).status] ?? 'failed';
export const enterMarketCode = async (input: { token: string; email: string; code: string }) => {
  const { status } = await call('/session', input);
  return status === 201 ? ('ok' as const) : status === 429 ? ('too_many' as const) : ('wrong' as const);
};

export async function saveMarketAnswers(
  requestId: string,
  answers: readonly { field: string; value: unknown }[],
  { onlyEmpty = false, reason = '' } = {},
): Promise<'saved' | 'kept' | 'invalid' | 'signed_out' | 'failed'> {
  const res = await call(`/forms/${encodeURIComponent(requestId)}/answers`, {
    answers,
    onlyEmpty,
    ...(reason.trim() ? { reason } : {}),
  });
  if (res.status === 401) return 'signed_out';
  if (res.status === 400) return 'invalid';
  if (!res.ok) return 'failed';
  return ((await res.json()) as { kept: string[] }).kept.length > 0 ? 'kept' : 'saved';
}

/** What the server accepts (core files/rules/file-kind.ts); it checks the file itself again. */
export const MARKET_FILE_TYPES = '.jpg,.jpeg,.png,.heic,.pdf,.dwg,.docx,.xlsx,.zip';
export type FileOutcome =
  'ok' | 'signed_out' | 'too_big' | 'type' | 'virus' | 'twice' | 'too_many' | 'failed';
const FILE: Record<number, FileOutcome> = {
  201: 'ok',
  401: 'signed_out',
  409: 'twice',
  413: 'too_big',
  415: 'type',
  // 422: the scan found a virus, or a rule refused the file; the body tells which.
  429: 'failed',
};
export async function sendMarketFile(requestId: string, field: string, file: File): Promise<FileOutcome> {
  const body = new FormData();
  body.set('file', file);
  body.set('field', field);
  const path = `/api/market/forms/${encodeURIComponent(requestId)}/files`;
  const res = await fetch(path, { method: 'POST', credentials: 'same-origin', body });
  if (res.status === 422)
    return ((await res.json()) as { error?: string }).error === 'virus' ? 'virus' : 'too_many';
  return FILE[res.status] ?? 'failed';
}
export async function takeBackMarketFile(requestId: string, fileId: string) {
  const { ok, status } = await call(
    `/forms/${encodeURIComponent(requestId)}/files/${encodeURIComponent(fileId)}/take-back`,
    {},
  );
  return ok ? ('ok' as const) : status === 401 ? ('signed_out' as const) : ('failed' as const);
}

/** Ends the visit in this browser only (D-99). */
export const signOutOfMarket = async () => {
  const { ok, status } = await call('/sign-out', {});
  if (!ok && status !== 401) throw new Error(`POST /api/market/sign-out → ${String(status)}`);
};

type Sent = 'ok' | 'signed_out' | 'failed';
const outcome = ({ ok, status }: Response): Sent => (ok ? 'ok' : status === 401 ? 'signed_out' : 'failed');
export const submitMarketForm = async (requestId: string) =>
  outcome(await call(`/forms/${encodeURIComponent(requestId)}/submit`, {}));
export const commentToVionvision = async (requestId: string, field: string, body: string) =>
  outcome(await call(`/forms/${encodeURIComponent(requestId)}/comments`, { field, body }));
const PROPOSED: Record<number, 'ok' | 'signed_out' | 'known' | 'too_many'> = {
  201: 'ok',
  401: 'signed_out',
  409: 'known',
  422: 'too_many',
};
/** Empty fields are left out. */
export async function proposeMarketStore(entry: Record<string, string>) {
  const filled = Object.entries(entry).filter(([, value]) => value.trim() !== '');
  return PROPOSED[(await call('/forms/stores', Object.fromEntries(filled))).status] ?? ('failed' as const);
}

const CLOSED = ['submitted', 'reviewed', 'changed_review_needed'];
export interface FillTarget {
  readonly requestId: string;
  readonly store: MarketStore;
}
/**
 * "Fill for all open stores" for one answered question: the other stores whose form is open and lacks an answer, and
 * the ones that already have a different answer, which are named and left alone (D-37 decision 3).
 */
export function fillTargets(stores: readonly MarketStore[], from: MarketPageForm, field: MarketPageField) {
  const empty: FillTarget[] = [];
  const different: MarketStore[] = [];
  if (!field.common || !field.answer) return { empty, different };
  const value = JSON.stringify(field.answer.value);
  for (const store of stores)
    for (const form of store.forms) {
      if (form.requestId === from.requestId || form.name !== from.name || CLOSED.includes(form.status))
        continue;
      const same = form.fields.find((f) => f.key === field.key && f.applies);
      if (!same) continue;
      if (!same.answer) empty.push({ requestId: form.requestId, store });
      else if (JSON.stringify(same.answer.value) !== value) different.push(store);
    }
  return { empty, different };
}

/** What the market has to do first: a returned store, then the open ones by their date; a sent one has nothing to do. */
export function byUrgency(stores: readonly MarketStore[]): MarketStore[] {
  const rank = (s: MarketStore) =>
    s.forms.some((f) => f.status === 'returned')
      ? 0
      : s.forms.every((f) => CLOSED.includes(f.status))
        ? 2
        : 1;
  const due = (s: MarketStore) => storeProgress(s).due ?? '9999';
  return [...stores].sort((a, b) => rank(a) - rank(b) || due(a).localeCompare(due(b)));
}

/** One store over all its forms, for the overview. */
export function storeProgress(store: MarketStore) {
  const sum = (key: 'answered' | 'required') => store.forms.reduce((n, f) => n + f.progress[key], 0);
  const missing = store.forms.flatMap((form) =>
    form.fields.filter((f) => form.missing.includes(f.key)).map((f) => f.labelEn),
  );
  const due = store.forms.flatMap((f) => (f.dueOn ? [f.dueOn] : [])).sort()[0] ?? null;
  return { answered: sum('answered'), required: sum('required'), missing, due };
}
