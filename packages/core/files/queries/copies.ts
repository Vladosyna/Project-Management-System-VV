// files.copies.read — D-97: the cached copies of files that are in their DingTalk folder, with what is needed to read the
// file back and compare it: for one file, for those neither opened nor checked for `quietDays`, or
// for every one, a page at a time. OCS itself only.
import { z } from 'zod';
import { defineQuery } from '../../kernel/index.ts';
import { filesPermissions } from '../permissions.ts';
import { copiesInDingtalk } from '../repository.ts';

const DAY = 24 * 60 * 60 * 1000;

export const copies = defineQuery({
  name: 'files.copies.read',
  permission: filesPermissions.copies,
  input: z
    .object({
      fileId: z.uuid().optional(),
      quietDays: z.number().int().min(1).max(3650).optional(),
      everyFile: z.literal(true).optional(),
      /** With everyFile: the last file of the page before. */
      afterId: z.uuid().optional(),
      limit: z.number().int().min(1).max(500).default(100),
    })
    .refine(
      (i) => [i.fileId, i.quietDays, i.everyFile].filter((v) => v !== undefined).length === 1,
      'give fileId, quietDays or everyFile',
    ),
  handle: async (ctx, i) => {
    const which =
      i.fileId !== undefined
        ? { fileId: i.fileId }
        : i.everyFile
          ? { afterId: i.afterId, limit: i.limit }
          : { before: new Date(ctx.now.getTime() - (i.quietDays ?? 3650) * DAY), limit: i.limit };
    return (await copiesInDingtalk(ctx.tx, which)).flatMap(({ file: f, dentryVersion, copy }) =>
      // Without its key, hash, place or version a copy cannot be compared, so it is never offered for removal.
      f.objectKey && f.sha256 && f.dingtalkDentryId && dentryVersion
        ? [
            {
              fileId: f.id,
              siteId: f.siteId,
              name: f.originalName,
              objectKey: f.objectKey,
              sha256: f.sha256,
              sizeBytes: f.sizeBytes,
              mimeType: f.mimeType,
              dentryId: f.dingtalkDentryId,
              dentryVersion,
              usedAt: copy?.usedAt?.toISOString() ?? null,
              removed: Boolean(copy?.removedAt),
            },
          ]
        : [],
    );
  },
});
