// MI-2 (D-37): the logic of the staff Market input tab, kept apart from the screen so it is tested on its own.
import type { MarketForm } from './api.ts';

/** The fields to show: the missing required ones first, then the rest in template order; one not applying is hidden. */
export function shownFields(form: MarketForm) {
  const missing = new Set(form.missing);
  const applying = form.fields.filter((f) => f.applies);
  return [
    ...applying.filter((f) => missing.has(f.key)).map((field) => ({ field, missing: true })),
    ...applying.filter((f) => !missing.has(f.key)).map((field) => ({ field, missing: false })),
  ];
}

/** The typed form of a saved answer, the reverse of answerFrom, to fill the input. */
export function entryOf(type: string, value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean')
    return String(value);
  if (typeof value !== 'object') return '';
  const v = value as { status?: string; done?: boolean; from?: string; to?: string };
  if (type === 'attachment_slot') return v.status ?? '';
  if (type === 'checklist_item') return String(v.done === true);
  if (type === 'date_window') return `${v.from ?? ''}/${v.to ?? ''}`;
  return '';
}

/** MI-3 (D-56 (2)): the body of a decision on an AI suggestion; undefined for a rejection without a reason. */
export function decisionInput(
  decision: 'accepted' | 'rejected',
  reason: string,
): { decision: 'accepted' | 'rejected'; reason?: string } | undefined {
  const r = reason.trim();
  if (decision === 'accepted') return { decision };
  return r ? { decision, reason: r } : undefined;
}
