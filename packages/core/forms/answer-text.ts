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
