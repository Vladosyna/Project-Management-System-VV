// MI-2 (D-37): the logic of the staff Market input tab, kept apart from the screen so it is tested on its own.
import type { MessageKey } from '@ocs/i18n';
import type { MarketField } from './api.ts';

/** The fields to show: the missing required ones first, then the rest in template order; one not applying is hidden. */
export function shownFields<F extends MarketField>(form: {
  readonly missing: readonly string[];
  readonly fields: readonly F[];
}) {
  const missing = new Set(form.missing);
  const applying = form.fields.filter((f) => f.applies);
  return [
    ...applying.filter((f) => missing.has(f.key)).map((field) => ({ field, missing: true })),
    ...applying.filter((f) => !missing.has(f.key)).map((field) => ({ field, missing: false })),
  ];
}

/** The same fields by section, in template order: how many are answered, how many required answers are missing, and how
 *  many questions end with a comment of Vionvision, which the market still has to answer. `asAsked` keeps the questions in
 *  the order of the form, so an answered one does not move away from under the person who types. */
export function formSections<F extends MarketField>(
  form: {
    readonly missing: readonly string[];
    readonly fields: readonly F[];
  },
  asAsked = false,
) {
  const shown = shownFields(form);
  if (asAsked) {
    const order = form.fields.map((f) => f.key);
    shown.sort((a, b) => order.indexOf(a.field.key) - order.indexOf(b.field.key));
  }
  const keys = [...new Set(form.fields.filter((f) => f.applies).map((f) => f.section))];
  return keys.map((key) => {
    const fields = shown.filter((x) => x.field.section === key);
    return {
      key,
      fields,
      answered: fields.filter((x) => x.field.answer !== null).length,
      missing: fields.filter((x) => x.missing).length,
      asked: fields.filter((x) => x.field.comments.at(-1)?.side === 'vionvision').length,
    };
  });
}

/** The questions that take files: a file asked for, and a checklist item's evidence (D-70). */
export const takesFiles = (type: string) => type === 'attachment_slot' || type === 'checklist_item';

/**
 * What a typed entry saves as, by the field's type (forms/answers.ts checks it again); undefined saves nothing. A date
 * window is typed as "from/to"; an attachment slot as its status. A checklist item has its own input (checklistValue).
 */
export function answerFrom(type: string, raw: string): unknown {
  const s = raw.trim();
  if (s === '') return undefined;
  if (type === 'number') return Number.isFinite(Number(s)) ? Number(s) : undefined;
  if (type === 'attachment_slot') return { status: s };
  if (type === 'date_window') {
    const [from = '', to = ''] = s.split('/');
    return from && to ? { from, to } : undefined;
  }
  return s;
}

/** The typed form of a saved answer, the reverse of answerFrom, to fill the input. */
export function entryOf(type: string, value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean')
    return String(value);
  if (typeof value !== 'object') return '';
  const v = value as { status?: string; done?: boolean; from?: string; to?: string };
  if (type === 'attachment_slot') return v.status ?? '';
  if (type === 'checklist_item') return checklistEntry(value).choice;
  if (type === 'date_window') return `${v.from ?? ''}/${v.to ?? ''}`;
  return '';
}

/** The day a file "to be provided" is promised for (R38): '' without one, null when the answer is not a promise. */
export function promisedOn(type: string, value: unknown): string | null {
  if (type !== 'attachment_slot' || entryOf(type, value) !== 'to_be_provided') return null;
  return (value as { on?: string }).on ?? '';
}

/** An answer as read, for suggestions and the change history. */
export function answerText(type: string, value: unknown, t: (k: MessageKey) => string): string {
  const entry = entryOf(type, value);
  const promised = promisedOn(type, value);
  if (['yes_no_tbc', 'attachment_slot', 'checklist_item'].includes(type) && entry)
    return t(`mi.value.${entry}` as MessageKey) + (promised ? ` · ${promised}` : '');
  return entry.replace('/', ' – ') || '—';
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

export const CHECKLIST_CHOICES = ['true', 'later', 'later_blocks', 'na', 'false'] as const;
/** A checklist item as typed (D-70): the choice, the date for "later", the evidence or the reason. */
export interface ChecklistEntry {
  readonly choice: (typeof CHECKLIST_CHOICES)[number] | '';
  readonly on: string;
  readonly text: string;
}

export function checklistEntry(value: unknown): ChecklistEntry {
  if (typeof value !== 'object' || value === null) return { choice: '', on: '', text: '' };
  const v = value as {
    done?: boolean;
    evidence?: string;
    later?: { on: string; blocks: boolean };
    notApplicable?: string;
  };
  if (v.later) return { choice: v.later.blocks ? 'later_blocks' : 'later', on: v.later.on, text: '' };
  if (v.notApplicable !== undefined) return { choice: 'na', on: '', text: v.notApplicable };
  return { choice: v.done === true ? 'true' : 'false', on: '', text: v.evidence ?? '' };
}

/** D-70 (2): the market says "later, does not block"; it blocks until a PM or director agrees. */
export function awaitsAgreement(value: unknown): boolean {
  return (value as { later?: { agreed?: boolean } } | null | undefined)?.later?.agreed === false;
}

/** What the entry saves as; undefined while a date or a reason is still missing. */
export function checklistValue(e: ChecklistEntry): unknown {
  const text = e.text.trim();
  if (e.choice === '') return undefined;
  if (e.choice === 'true') return { done: true, ...(text ? { evidence: text } : {}) };
  if (e.choice === 'false') return { done: false };
  if (e.choice === 'na') return text ? { done: false, notApplicable: text } : undefined;
  return e.on ? { done: false, later: { on: e.on, blocks: e.choice === 'later_blocks' } } : undefined;
}
