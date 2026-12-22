// forms — answer values and writing, shared by forms.answer.save, forms.answer.propose and forms.proposal.decide (a
// command never calls another command). Values are checked against the field's type and options; writing supersedes
// the current answer, then inserts the new one (history kept) and moves the request's status.
import { z } from 'zod';
import { ChecklistValue } from './checklist.ts';
import type { CommandContext } from '../kernel/index.ts';
import {
  currentAnswersOf,
  fieldsOfTemplate,
  insertAnswers,
  setRequestStatus,
  supersedeAnswers,
} from './repository.ts';

type Field = Awaited<ReturnType<typeof fieldsOfTemplate>>[number];
type Status = Parameters<typeof setRequestStatus>[2];
interface Request {
  id: string;
  clientId: string;
  siteId: string;
  templateId: string;
  status: Status;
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
  attachment_slot: z.object({
    status: z.enum(['included', 'not_included', 'to_be_provided']),
    note: line.optional(),
  }),
  checklist_item: ChecklistValue,
};

/** Each answer checked against its field of the request's template; the issues name the answer. */
export async function checkAnswers(
  ctx: CommandContext,
  request: Request,
  answers: readonly { field: string; value: unknown }[],
) {
  const fields = new Map(
    (await fieldsOfTemplate(ctx.tx, request.templateId, request.siteId)).map((f) => [f.key, f]),
  );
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
 * not started to in progress; a change after submission (submitted or reviewed) gives changed, review needed (Vlad on
 * #161, MI revisions). Returns the current answer id per field written or already equal.
 */
export async function writeAnswers(
  ctx: CommandContext,
  request: Request,
  valid: readonly { field: Field; value: unknown }[],
  via: 'staff' | 'agent',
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
  const next: Status =
    changed.length === 0
      ? request.status
      : request.status === 'not_started'
        ? 'in_progress'
        : request.status === 'submitted' || request.status === 'reviewed'
          ? 'changed_review_needed'
          : request.status;
  if (next !== request.status) await setRequestStatus(ctx.tx, request.id, next);
  const answerIds = new Map([
    ...valid.flatMap((a) =>
      current.has(a.field.id) ? [[a.field.id, current.get(a.field.id)?.id ?? '']] : [],
    ),
    ...rows.map((r) => [r.fieldId, r.id]),
  ] as [string, string][]);
  return { changed, superseded, next, answerIds };
}
