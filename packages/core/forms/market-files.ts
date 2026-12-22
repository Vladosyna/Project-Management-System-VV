// forms — the files of a store's form (MI-5), shared by the market's commands and both forms (market and staff). The
// stored files belong to the files module; the database keeps the market to its own (0061).
import type { QueryContext } from '../kernel/index.ts';
import { filesOfForm } from '../files/index.ts';
import { overrideOf } from './overrides.ts';
import { currentAnswersOf, marketFields, marketSettings } from './repository.ts';

/** The questions that take files: a file asked for, and a checklist item's evidence (D-70). */
type Tx = QueryContext['tx'];

export const takesFiles = (type: string) => type === 'attachment_slot' || type === 'checklist_item';

export async function filesOfRequest(tx: Tx, requestId: string) {
  return (await filesOfForm(tx, requestId)).flatMap((f) =>
    f.fieldId === null ? [] : [{ ...f, fieldId: f.fieldId }],
  );
}
/** What a form shows of its files under one question. */
export const filesUnder = (files: Awaited<ReturnType<typeof filesOfRequest>>, fieldId: string) =>
  files
    .filter((f) => f.fieldId === fieldId)
    .map((f) => ({ id: f.id, name: f.name, sizeBytes: f.sizeBytes, confirmed: f.confirmed }));

/** A question of the market that takes files and is in force for the store. */
export async function marketFileField(tx: Tx, request: { templateId: string; siteId: string }, key: string) {
  const field = (await marketFields(tx, request.templateId, request.siteId)).find((f) => f.key === key);
  if (!field || !takesFiles(field.type)) return undefined;
  const off = overrideOf(field.id, request.siteId, await marketSettings(tx))?.action === 'disable';
  return off ? undefined : field;
}

export async function isIncluded(tx: Tx, requestId: string, fieldId: string) {
  const answer = (await currentAnswersOf(tx, requestId)).find((a) => a.fieldId === fieldId)?.value;
  return (answer as { status?: string } | undefined)?.status === 'included';
}
