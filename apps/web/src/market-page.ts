// MI-5 (D-37 decisions 1 and 3): calls and logic of the market's own page, outside the staff session (/api/market). Kept
// apart from the screen so it is tested on its own.
import type { MarketField } from './api.ts';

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

/** The stores of the link; undefined when the person has to sign in (again). */
export async function loadMarketStores(): Promise<readonly MarketStore[] | undefined> {
  const res = await call('/forms/all');
  if (res.status === 401) return undefined;
  if (!res.ok) throw new Error(`GET /api/market/forms/all → ${String(res.status)}`);
  return ((await res.json()) as { stores: MarketStore[] }).stores;
}

export type CodeOutcome = 'sent' | 'closed' | 'invalid' | 'too_many' | 'failed';
const CODE: Record<number, CodeOutcome> = {
  202: 'sent',
  400: 'invalid',
  // 401: the server has no market page switched on; 404: the link expired or was taken back.
  401: 'closed',
  404: 'closed',
  409: 'too_many',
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
  onlyEmpty = false,
): Promise<'saved' | 'kept' | 'invalid' | 'signed_out' | 'failed'> {
  const res = await call(`/forms/${encodeURIComponent(requestId)}/answers`, { answers, onlyEmpty });
  if (res.status === 401) return 'signed_out';
  if (res.status === 400) return 'invalid';
  if (!res.ok) return 'failed';
  return ((await res.json()) as { kept: string[] }).kept.length > 0 ? 'kept' : 'saved';
}

const CLOSED = ['submitted', 'reviewed'];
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

/** One store over all its forms, for the overview. */
export function storeProgress(store: MarketStore) {
  const sum = (key: 'answered' | 'required') => store.forms.reduce((n, f) => n + f.progress[key], 0);
  const missing = store.forms.flatMap((form) =>
    form.fields.filter((f) => form.missing.includes(f.key)).map((f) => f.labelEn),
  );
  const due = store.forms.flatMap((f) => (f.dueOn ? [f.dueOn] : [])).sort()[0] ?? null;
  return { answered: sum('answered'), required: sum('required'), missing, due };
}
