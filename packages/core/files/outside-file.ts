// files — a file someone outside sent for a question of a store's form (MI-5, D-46), for the forms module's commands: a
// command never calls another command. Stored like every file, but it waits for a person at Vionvision to confirm it.
import { Conflict, type CommandContext, RuleViolation } from '../kernel/index.ts';
import { fileWithObjectKey, insertFile, updateFile } from './repository.ts';
import { filePolicy } from './rules/file-policy.config.ts';

export interface OutsideFile {
  readonly clientId: string;
  readonly siteId: string;
  readonly requestId: string;
  readonly fieldId: string;
  readonly sopFolder: string;
  readonly objectKey: string;
  readonly sha256: string;
  readonly sizeBytes: number;
  readonly mimeType: string;
  readonly originalName: string;
}

export async function addOutsideFile(ctx: CommandContext, file: OutsideFile) {
  if (!(filePolicy.mimeTypes as readonly string[]).includes(file.mimeType))
    throw new RuleViolation(filePolicy.cite, `file type ${file.mimeType} is not accepted`);
  if (await fileWithObjectKey(ctx.tx, file.objectKey))
    throw new Conflict('this stored object is already recorded');
  const { requestId, ...rest } = file;
  const row = {
    ...rest,
    id: ctx.newId(),
    ownerType: 'form_request' as const,
    ownerId: requestId,
    uploadedBy: ctx.actor.id,
    uploadedVia: 'market_link' as const,
    createdAt: ctx.now,
  };
  await insertFile(ctx.tx, row);
  return row;
}

export const archiveFile = (ctx: CommandContext, id: string) =>
  updateFile(ctx.tx, id, { archivedAt: ctx.now });
