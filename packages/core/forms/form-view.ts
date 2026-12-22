// forms — a store's form as it stands: the questions in force with their answers, what applies, what is missing. Shared
// by the staff's form (forms.request.read) and the market's (forms.market.read), so both count the same. A conditional
// field applies while the earlier field applies and its current answer equals the named one (a chain), and then it is
// required. TBC, an attachment "to be provided" and a checklist item that comes later and blocks count as missing.
import { checklistState } from './checklist.ts';
import type { currentAnswersOf, fieldsOfTemplate } from './repository.ts';

type Field = Awaited<ReturnType<typeof fieldsOfTemplate>>[number];
type Answer = Awaited<ReturnType<typeof currentAnswersOf>>[number];

const isPending = (type: string, v: unknown) =>
  v === 'tbc' ||
  (typeof v === 'object' && v !== null && (v as { status?: unknown }).status === 'to_be_provided') ||
  (type === 'checklist_item' && checklistState(v, true) === 'blocking');

/** `fields`: the ones not switched off, with the requirement in force, in template order. */
export function formView(fields: readonly Field[], current: readonly Answer[]) {
  const answers = new Map(current.map((a) => [a.fieldId, a]));
  const valueOf = new Map(fields.map((f) => [f.key, answers.get(f.id)?.value]));
  const applied = new Map<string, boolean>(); // in template order: a condition always names an earlier field
  const rows = fields.map((f) => {
    const cond = f.condition as { field: string; equals: string } | null;
    const applies =
      cond === null || (applied.get(cond.field) === true && valueOf.get(cond.field) === cond.equals);
    applied.set(f.key, applies);
    const a = answers.get(f.id);
    return {
      id: f.id,
      key: f.key,
      section: f.section,
      labelEn: f.labelEn,
      labelZh: f.labelZh,
      type: f.type,
      requirement: f.requirement,
      answeredBy: f.answeredBy,
      options: f.options as string[] | null,
      condition: cond,
      guidanceEn: f.guidanceEn,
      guidanceZh: f.guidanceZh,
      dueOffset: f.dueOffset,
      applies,
      required: applies && f.requirement !== 'optional',
      pending: a !== undefined && isPending(f.type, a.value),
      answer: a ? { value: a.value, via: a.answeredVia, at: a.answeredAt.toISOString() } : null,
    };
  });
  const required = rows.filter((r) => r.required);
  const done = (r: (typeof rows)[number]) => r.answer !== null && !r.pending;
  const tbc = rows.filter((r) => r.applies && r.pending).map((r) => r.key);
  return {
    progress: { answered: required.filter(done).length, required: required.length, tbc: tbc.length },
    missing: required.filter((r) => !done(r)).map((r) => r.key),
    tbc,
    fields: rows,
  };
}
