// files.pendingUploads.read — D-46 (2): for the upload worker, every file a person asked to put into DingTalk and not
// uploaded yet, with its SOP-DEL-02 folder path and file name (rules/sop-path.ts) and its stored copy. System only.
import { z } from 'zod';
import { defineQuery } from '../../kernel/index.ts';
import { filesPermissions } from '../permissions.ts';
import { pendingUploads as pending } from '../repository.ts';
import { sopPath } from '../rules/sop-path.ts';

export const pendingUploads = defineQuery({
  name: 'files.pendingUploads.read',
  permission: filesPermissions.pendingUploads,
  input: z.object({}),
  handle: async (ctx) =>
    (await pending(ctx.tx)).map((u) => ({
      uploadId: u.uploadId,
      fileId: u.fileId,
      siteId: u.siteId,
      attempts: u.attempts,
      objectKey: u.objectKey,
      mimeType: u.mimeType,
      ...sopPath(u),
    })),
});
