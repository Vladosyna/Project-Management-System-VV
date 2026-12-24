// UX audit (22 Dec), item 2: a person must be able to read what they accept. An AI proposal's input as label / value
// lines: ids become names, nested records become words, the store and the technical source are left out (the row shows
// both already). An id nobody can resolve says so instead of printing the id.
import { catalogs, type MessageKey } from '@ocs/i18n';

/** The words OCS uses elsewhere for a code: a step, the status of a store or of a case. */
const CODES: Readonly<Record<string, readonly [field: string, words: string]>> = {
  'lifecycle.step.record': ['step', 'lifecycle.step'],
  'lifecycle.step.correct': ['step', 'lifecycle.step'],
  'org.site.setStatus': ['status', 'site.status'],
  'cases.caseStatus.set': ['status', 'cases.status'],
};
/** The input with its code in words; a gate of a template has no word of its own and keeps its key. */
export function inWords(
  target: string,
  input: Record<string, unknown>,
  t: (key: MessageKey) => string,
): Record<string, unknown> {
  const code = CODES[target];
  const value = code && input[code[0]];
  if (!code || typeof value !== 'string') return input;
  const key = `${code[1]}.${value}`;
  // First, whatever order the database keeps: it is the heading, not the reason beside it.
  return { [code[0]]: null, ...input, [code[0]]: key in catalogs.en ? t(key as MessageKey) : value };
}

export interface ProposalLine {
  readonly key: string;
  readonly value: string;
}
/** A record id: 36 characters in groups of 8-4-4-4-12. */
const isId = (v: string) =>
  v.length === 36 &&
  v
    .split('-')
    .map((part) => part.length)
    .join() === '8,4,4,4,12';
const HIDDEN = new Set(['siteId', 'requestId', 'source', 'sourceRef', 'via']);
/** A long list, such as the devices of a store: its number and the first ones. */
const SHOWN = 20;

export const isPlain = (v: unknown): v is string | number | boolean =>
  (typeof v === 'string' && !isId(v)) || typeof v === 'number' || typeof v === 'boolean';

function words(v: unknown, names: ReadonlyMap<string, string>, unknown: string): string {
  if (v === null || v === undefined) return '';
  if (typeof v === 'string') return isId(v) ? (names.get(v) ?? unknown) : v;
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  if (Array.isArray(v)) {
    const first = v.slice(0, SHOWN).map((x) => words(x, names, unknown));
    return v.length > SHOWN
      ? `${String(v.length)}: ${first.join(', ')}, … (+${String(v.length - SHOWN)})`
      : first.join(', ');
  }
  const o = v as Record<string, unknown>;
  // An installation plan line, "4 × G6-W"; an owner, by name.
  if (typeof o.count === 'number') return `${String(o.count)} × ${words(o.code ?? o.model, names, unknown)}`;
  return Object.values(o)
    .map((x) => words(x, names, unknown))
    .filter(Boolean)
    .join(' ');
}

export function proposalLines(
  input: Record<string, unknown>,
  names: ReadonlyMap<string, string>,
  unknown: string,
): ProposalLine[] {
  return Object.entries(input)
    .filter(([key]) => !HIDDEN.has(key))
    .map(([key, v]) => ({ key, value: words(v, names, unknown) }))
    .filter((l) => l.value !== '');
}

/** What a proposal is about, in one line: its own title, else its first readable line. */
export function proposalTitle(
  input: Record<string, unknown>,
  names: ReadonlyMap<string, string>,
  unknown: string,
): string {
  for (const key of ['title', 'summary', 'body', 'sn', 'item', 'labelEn'])
    if (typeof input[key] === 'string' && input[key]) return input[key];
  return proposalLines(input, names, unknown)[0]?.value ?? '';
}

interface FromSource {
  readonly source: { readonly kind: string; readonly ref: string };
}
/** Proposals read from one message or file stand together; the order of the list is kept. */
export function bySource<P extends FromSource>(list: readonly P[]): P[][] {
  const groups = new Map<string, P[]>();
  for (const p of list) {
    const key = `${p.source.kind} ${p.source.ref}`;
    groups.set(key, [...(groups.get(key) ?? []), p]);
  }
  return [...groups.values()];
}
