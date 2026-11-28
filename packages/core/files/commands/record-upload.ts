// files.upload.record — D-46 (2): the upload worker records the outcome of one attempt. Uploaded: the file keeps its
// DingTalk link, dentry and version (it then opens from OCS by that link). Failed: the attempt is counted with the
// error; after MAX_ATTEMPTS the upload stops ('failed') and the result says so, so the worker alerts the PM
// (ocs-integration §4). System actor only.
import { z } from 'zod';
import { Conflict, defineCommand, NotFound } from '../../kernel/index.ts';
import { filesPermissions } from '../permissions.ts';
import { lockActiveFile, lockUpload, updateFile, updateUpload } from '../repository.ts';

export const MAX_ATTEMPTS = 5;

export const recordUpload = defineCommand({
  name: 'files.upload.record',
  permission: filesPermissions.recordUpload,
  input: z.object({
    uploadId: z.uuid(),
    outcome: z.enum(['uploaded', 'failed']),
    folderPath: z.string().min(1).max(1000).optional(),
    spaceId: z.string().min(1).max(200).optional(),
    dentryId: z.string().min(1).max(200).optional(),
    dentryVersion: z.string().min(1).max(100).optional(),
    url: z.url().startsWith('https://').optional(),
    /** A short reason, never a token or a file content. */
    error: z.string().min(1).max(500).optional(),
  }),
  describe: (i) => `Record upload ${i.uploadId}: ${i.outcome}`,
  handle: async (ctx, i) => {
    const upload = await lockUpload(ctx.tx, i.uploadId);
    if (!upload) throw new NotFound('dingtalk_upload', i.uploadId);
    if (upload.status !== 'pending') throw new Conflict(`this upload is already ${upload.status}`);
    let set: Parameters<typeof updateUpload>[2];
    if (i.outcome === 'uploaded') {
      if (!i.dentryId || !i.url) throw new Conflict('an uploaded file needs its DingTalk dentry and link');
      const file = await lockActiveFile(ctx.tx, upload.fileId);
      if (!file) throw new NotFound('stored_file', upload.fileId);
      await updateFile(ctx.tx, file.id, {
        dingtalkSpaceId: i.spaceId ?? null,
        dingtalkDentryId: i.dentryId,
        dingtalkUrl: i.url,
      });
      set = {
        status: 'uploaded',
        folderPath: i.folderPath ?? null,
        dentryId: i.dentryId,
        dentryVersion: i.dentryVersion ?? null,
        attempts: upload.attempts + 1,
        uploadedAt: ctx.now,
        lastError: null,
      };
    } else {
      const attempts = upload.attempts + 1;
      set = {
        attempts,
        lastError: i.error ?? 'unknown error',
        ...(attempts >= MAX_ATTEMPTS ? { status: 'failed' } : {}),
      };
    }
    await updateUpload(ctx.tx, upload.id, set);
    const gaveUp = set.status === 'failed';
    ctx.emit(
      'files.upload.recorded',
      { uploadId: upload.id, fileId: upload.fileId, outcome: i.outcome, gaveUp },
      upload.clientId,
    );
    return {
      result: { uploadId: upload.id, status: set.status ?? 'pending', gaveUp },
      audit: {
        objectType: 'dingtalk_upload',
        objectId: upload.id,
        clientId: upload.clientId,
        before: { status: upload.status, attempts: upload.attempts },
        after: set,
      },
    };
  },
});
