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

type Arrived = Omit<OutsideFile, 'requestId' | 'fieldId'> & {
  readonly fieldId?: string;
  readonly ownerType: 'form_request' | 'installer_job';
  readonly ownerId: string;
  readonly uploadedVia: 'market_link' | 'partner';
};

async function keep(ctx: CommandContext, file: Arrived) {
  if (!(filePolicy.mimeTypes as readonly string[]).includes(file.mimeType))
    throw new RuleViolation(filePolicy.cite, `file type ${file.mimeType} is not accepted`);
  if (await fileWithObjectKey(ctx.tx, file.objectKey))
    throw new Conflict('this stored object is already recorded');
  const row = { ...file, id: ctx.newId(), uploadedBy: ctx.actor.id, createdAt: ctx.now };
  await insertFile(ctx.tx, row);
  return row;
}

export const addOutsideFile = (ctx: CommandContext, { requestId, ...file }: OutsideFile) =>
  keep(ctx, { ...file, ownerType: 'form_request', ownerId: requestId, uploadedVia: 'market_link' });

/** PC AC4: a photo or paper an installer sent for its job. */
export const addVisitFile = (
  ctx: CommandContext,
  { jobId, ...file }: Omit<OutsideFile, 'requestId' | 'fieldId'> & { readonly jobId: string },
) => keep(ctx, { ...file, ownerType: 'installer_job', ownerId: jobId, uploadedVia: 'partner' });

export const archiveFile = (ctx: CommandContext, id: string) =>
  updateFile(ctx.tx, id, { archivedAt: ctx.now });
