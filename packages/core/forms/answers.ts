// forms — answer values and writing, shared by forms.answer.save, forms.answer.propose and forms.proposal.decide (a
// command never calls another command). Values are checked against the field's type and options; writing supersedes
// the current answer, then inserts the new one (history kept) and moves the request's status.
import { z } from 'zod';
import { ChecklistValue } from './checklist.ts';
import { type CommandContext, ValidationFailed } from '../kernel/index.ts';
import {
  currentAnswersOf,
  type fieldsOfTemplate,
  insertAnswers,
  type RequestStatus,
  setRequestStatus,
  supersedeAnswers,
} from './repository.ts';
import { type FieldChange, freezeRevision, isSubmitted, type RevisedRequest } from './revisions.ts';

type Field = Awaited<ReturnType<typeof fieldsOfTemplate>>[number];
interface Request extends RevisedRequest {
  readonly status: RequestStatus;
}

const line = z.string().trim().min(1).max(2000);
const date = z.iso.date();
/** The value each field type accepts (form_field.type, 0028). */
const VALUE: Record<string, z.ZodType> = {
  text: line,
  email: z.email(),
  date,
  date_window: z.object({ from: date, to: date, note: line.optional() }),
  number: z.number().min(0),
  yes_no_tbc: z.enum(['yes', 'no', 'tbc']),
  attachment_slot: z
    .object({
      status: z.enum(['included', 'not_included', 'to_be_provided']),
      note: line.optional(),
      /** The day a file "to be provided" is promised for (R38). */
      on: date.optional(),
    })
    .refine((v) => v.on === undefined || v.status === 'to_be_provided', {
      message: 'a promised date goes only with "to be provided"',
    }),
  checklist_item: ChecklistValue,
};

/** Each answer checked against its field of the request's form; the issues name the answer. */
export function checkAnswers(
  formFields: readonly Field[],
  answers: readonly { field: string; value: unknown }[],
) {
  const fields = new Map(formFields.map((f) => [f.key, f]));
  const issues: { path: string; message: string }[] = [];
  const valid = answers.flatMap((a, n) => {
    const field = fields.get(a.field);
    const schema = field
      ? field.type === 'enum'
        ? z.enum(field.options as [string, ...string[]])
        : VALUE[field.type]
      : undefined;
    const parsed = schema?.safeParse(a.value);
    if (!field || !parsed?.success) {
      issues.push({
        path: `answers.${String(n)}`,
        message: field ? `not a valid ${field.type}` : 'no such field',
      });
      return [];
    }
    return [{ field, value: parsed.data }];
  });
  return { valid, issues };
}

/**
 * Writes the answers that differ from the current ones: supersede, then insert. A first answer moves the request from
 * not started to in progress; a change after submission gives changed, review needed, and is frozen as a revision with
 * its reason, which staff must give (D-37 decision 5, MI-6); a file added or taken back counts as a change. Returns the current answer id per field written or already equal.
 */
export async function writeAnswers(
  ctx: CommandContext,
  request: Request,
  valid: readonly { field: Field; value: unknown }[],
  via: 'staff' | 'agent' | 'link' | 'excel',
  reason?: string,
  files: readonly FieldChange[] = [],
) {
  const current = new Map((await currentAnswersOf(ctx.tx, request.id)).map((a) => [a.fieldId, a]));
  const changed = valid.filter(
    (a) => JSON.stringify(current.get(a.field.id)?.value) !== JSON.stringify(a.value),
  );
  const superseded = changed.flatMap((a) => current.get(a.field.id)?.id ?? []);
  await supersedeAnswers(ctx.tx, superseded, ctx.now);
  const rows = changed.map((a) => ({
    id: ctx.newId(),
    clientId: request.clientId,
    requestId: request.id,
    fieldId: a.field.id,
    value: a.value,
    answeredBy: ctx.actor.id,
    answeredVia: via,
    answeredAt: ctx.now,
  }));
  await insertAnswers(ctx.tx, rows);
  const touched = changed.length + files.length > 0;
  const revised = touched && isSubmitted(request.status);
  if (revised && via === 'staff' && !reason)
    throw new ValidationFailed([{ path: 'reason', message: 'required: the form is submitted (D-37)' }]);
  const next: RequestStatus = !touched
    ? request.status
    : request.status === 'not_started'
      ? 'in_progress'
      : revised
        ? 'changed_review_needed'
        : request.status;
  if (revised)
    await freezeRevision(ctx, request, via, next, [
      ...changed.map((a) => ({
        fieldId: a.field.id,
        key: a.field.key,
        old: current.get(a.field.id)?.value ?? null,
        new: a.value,
        reason: reason ?? null,
      })),
      ...files,
    ]);
  else if (next !== request.status) await setRequestStatus(ctx.tx, request.id, next);
  const answerIds = new Map([
    ...valid.flatMap((a) =>
      current.has(a.field.id) ? [[a.field.id, current.get(a.field.id)?.id ?? '']] : [],
    ),
    ...rows.map((r) => [r.fieldId, r.id]),
  ] as [string, string][]);
  return { changed, superseded, next, answerIds };
}
