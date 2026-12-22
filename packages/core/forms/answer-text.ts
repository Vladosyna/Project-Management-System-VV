// forms — an answer in plain English, for a file that leaves OCS (MI-6). The screens translate answers themselves.
interface Structured {
  readonly from?: string;
  readonly to?: string;
  readonly status?: string;
  readonly on?: string;
  readonly note?: string;
  readonly done?: boolean;
  readonly evidence?: string;
  readonly later?: { readonly on: string; readonly blocks: boolean };
  readonly notApplicable?: string;
}
const WORD: Record<string, string> = {
  yes: 'Yes',
  no: 'No',
  tbc: 'To be confirmed',
  included: 'Included',
  not_included: 'Not included',
  to_be_provided: 'To be provided',
};
const joined = (...parts: (string | undefined)[]) => parts.filter((p) => p !== undefined).join(', ');

export function plainAnswer(type: string, value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value !== 'object') {
    const text = typeof value === 'string' ? value : JSON.stringify(value);
    return type === 'yes_no_tbc' ? (WORD[text] ?? text) : text;
  }
  const v = value as Structured;
  if (type === 'date_window') return joined(`${v.from ?? ''} to ${v.to ?? ''}`, v.note);
  if (type === 'attachment_slot') return joined(WORD[v.status ?? ''], v.on && `by ${v.on}`, v.note);
  if (v.later)
    return `Later, on ${v.later.on}${v.later.blocks ? ' (holds the installation)' : ' (does not hold the installation)'}`;
  if (v.notApplicable !== undefined) return `Does not apply: ${v.notApplicable}`;
  return joined(v.done === true ? 'In place' : 'Not in place', v.evidence);
}

const VALUE_OF = new Map(Object.entries(WORD).map(([value, word]) => [word.toLowerCase(), value]));
const DAY = /^\d{4}-\d{2}-\d{2}$/;
/** "A, B, C" → ["A", "B, C"]: the first part, then the rest as it was written. */
const cut = (text: string) => {
  const at = text.indexOf(',');
  return at < 0
    ? [text.trim(), undefined]
    : [text.slice(0, at).trim(), text.slice(at + 1).trim() || undefined];
};

/**
 * The reverse of plainAnswer, for a cell of a returned workbook; undefined when the text cannot be read. The value is
 * still checked against its field. A day is written YYYY-MM-DD (a date cell arrives so): 01/02 is never guessed.
 */
export function answerFromText(type: string, options: readonly string[], cell: string): unknown {
  const text = cell.trim();
  const low = text.toLowerCase();
  if (type === 'number') return text === '' || Number.isNaN(Number(text)) ? undefined : Number(text);
  if (type === 'date') return DAY.test(text) ? text : undefined;
  if (type === 'enum') return options.find((o) => o.toLowerCase() === low);
  if (type === 'yes_no_tbc') {
    const value = low === 'tbc' ? 'tbc' : VALUE_OF.get(low);
    return value === 'yes' || value === 'no' || value === 'tbc' ? value : undefined;
  }
  if (type === 'date_window') {
    const [, from, to, note] = /^(\S+) to ([^\s,]+)(?:,\s*(.+))?$/s.exec(text) ?? [];
    return from ? { from, to, ...(note ? { note } : {}) } : undefined;
  }
  if (type === 'attachment_slot') {
    const [word = '', rest] = cut(text);
    const status = VALUE_OF.get(word.toLowerCase());
    if (status === undefined) return undefined;
    const [, on, note] = /^by (\d{4}-\d{2}-\d{2})(?:,\s*(.+))?$/s.exec(rest ?? '') ?? [];
    const more = on ? note : rest;
    return { status, ...(on ? { on } : {}), ...(more ? { note: more } : {}) };
  }
  if (type === 'checklist_item') {
    const later = /^later, on (\S+) \((holds|does not hold) the installation\)$/i.exec(text);
    if (later) return { done: false, later: { on: later[1], blocks: later[2]?.toLowerCase() === 'holds' } };
    const without = /^does not apply:\s*(.+)$/is.exec(text);
    if (without) return { done: false, notApplicable: without[1] };
    const [word = '', evidence] = cut(text);
    const done = ['in place', 'yes'].includes(word.toLowerCase());
    if (!done && !['not in place', 'no'].includes(word.toLowerCase())) return undefined;
    return { done, ...(evidence ? { evidence } : {}) };
  }
  return text;
}
