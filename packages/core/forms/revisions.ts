// forms — revisions (D-37 decision 5, MI-6): the submission of a store's form and every later change are frozen: the
// answers at that moment, who, when, through which channel, and what changed with the reason. Never overwritten.
import type { CommandContext } from '../kernel/index.ts';
import { answersWithKeys, insertRevision, type RequestStatus, setRequestStatus } from './repository.ts';

export interface RevisedRequest {
  readonly id: string;
  readonly clientId: string;
  readonly currentRevision: number;
}
export interface FieldChange {
  readonly fieldId: string;
  readonly key: string;
  readonly old: unknown;
  readonly new: unknown;
  readonly reason: string | null;
  /** A file the market added to the question or took back, instead of a value: `old` and `new` are then null. */
  readonly file?: { readonly name: string; readonly added: boolean };
}
export const fileChange = (
  field: { readonly id: string; readonly key: string },
  name: string,
  added: boolean,
): FieldChange => ({
  fieldId: field.id,
  key: field.key,
  old: null,
  new: null,
  reason: null,
  file: { name, added },
});

/** Submitted and not returned: a change now makes a revision, and staff give a reason. */
export const isSubmitted = (status: RequestStatus) =>
  status === 'submitted' || status === 'reviewed' || status === 'changed_review_needed';

/**
 * Freezes the answers as they stand now and moves the request to `status`. What the market freezes are the answers to its
 * own questions: it sees no others (0058).
 */
export async function freezeRevision(
  ctx: CommandContext,
  request: RevisedRequest,
  via: 'link' | 'agent' | 'staff' | 'excel',
  status: RequestStatus,
  changedFields: readonly FieldChange[] = [],
): Promise<number> {
  const revision = request.currentRevision + 1;
  await insertRevision(ctx.tx, {
    id: ctx.newId(),
    clientId: request.clientId,
    requestId: request.id,
    revision,
    answers: await answersWithKeys(ctx.tx, request.id),
    changedFields,
    submittedBy: ctx.actor.id,
    submittedVia: via,
    submittedAt: ctx.now,
  });
  await setRequestStatus(ctx.tx, request.id, status, revision);
  return revision;
}
