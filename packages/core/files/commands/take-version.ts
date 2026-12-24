// files.version.take — D-97: a file was changed in its DingTalk folder, where it is the main one. The bytes OCS has just
// read from there become the next version of the same file, of the same owner; the version before is archived, never
// deleted (SOP-DEL-02). Nobody told OCS who changed it or why, so the new version waits for a person's confirmation. When
// only the version number in DingTalk moved and the bytes are the same, just the number is kept. OCS itself only.
import { z } from 'zod';
import { Conflict, defineCommand, NotFound, RuleViolation } from '../../kernel/index.ts';
import { filesPermissions } from '../permissions.ts';
import {
  copiesInDingtalk,
  insertFile,
  insertUpload,
  lockActiveFile,
  saveCopy,
  updateFile,
  updateUpload,
  uploadOf,
} from '../repository.ts';
import { filePolicy } from '../rules/file-policy.config.ts';

export const takeVersion = defineCommand({
  name: 'files.version.take',
  permission: filesPermissions.takeVersion,
  input: z.object({
    fileId: z.uuid(),
    /** The version in DingTalk these bytes are. */
    dentryVersion: z.string().min(1).max(100),
    objectKey: z.string().trim().min(1).max(500),
    sha256: z.string().regex(/^[0-9a-f]{64}$/),
    sizeBytes: z.number().int().positive().max(filePolicy.maxBytes),
    mimeType: z.enum(filePolicy.mimeTypes),
  }),
  describe: (i) => `Version ${i.dentryVersion} of file ${i.fileId} from DingTalk`,
  handle: async (ctx, i) => {
    const old = await lockActiveFile(ctx.tx, i.fileId);
    if (!old) throw new NotFound('stored_file', i.fileId);
    const [known] = await copiesInDingtalk(ctx.tx, { fileId: old.id });
    const upload = await uploadOf(ctx.tx, old.id);
    if (!known || !upload)
      throw new RuleViolation('D-97', 'only a file in its DingTalk folder has versions there');
    if (upload.dentryVersion === i.dentryVersion) throw new Conflict('this version is already known');
    const checked = { checkedAt: ctx.now, checkState: 'same' as const };
    const audit = { objectType: 'stored_file', clientId: old.clientId } as const;
    if (i.sha256 === old.sha256) {
      await updateUpload(ctx.tx, upload.id, { dentryVersion: i.dentryVersion });
      return {
        result: { id: old.id, version: old.version, taken: false },
        audit: {
          ...{ ...audit, objectId: old.id },
          ...{ before: { dentryVersion: upload.dentryVersion }, after: { dentryVersion: i.dentryVersion } },
        },
      };
    }
    // The entry in DingTalk belongs to one file at a time; the old version stays known by its upload (entry, version).
    await updateFile(ctx.tx, old.id, { archivedAt: ctx.now, dingtalkDentryId: null });
    const row = {
      ...old,
      ...{ id: ctx.newId(), version: old.version + 1, supersedesId: old.id },
      ...{ objectKey: i.objectKey, sha256: i.sha256, sizeBytes: i.sizeBytes, mimeType: i.mimeType },
      ...{ uploadedBy: ctx.actor.id, uploadedVia: 'dingtalk_audit' as const, sourceRef: null },
      ...{ confirmedBy: null, confirmedAt: null, createdAt: ctx.now, archivedAt: null },
    };
    await insertFile(ctx.tx, row);
    await insertUpload(ctx.tx, {
      ...upload,
      ...{ id: ctx.newId(), fileId: row.id, dentryVersion: i.dentryVersion },
    });
    await saveCopy(ctx.tx, { fileId: row.id, clientId: row.clientId, ...checked });
    ctx.emit('files.version.taken', { fileId: row.id, supersedesId: old.id }, row.clientId);
    return {
      result: { id: row.id, version: row.version, taken: true },
      audit: { ...audit, objectId: row.id, before: { id: old.id, version: old.version }, after: row },
    };
  },
});
