// files.storedCopy.read — D-46 (1): where the stored copy of a file is, so the API can hand its bytes to a person who may
// see the project's files, before and after it is in DingTalk. A file found only in DingTalk opens by its link there.
import { z } from 'zod';
import { defineQuery, NotFound } from '../../kernel/index.ts';
import { filesPermissions } from '../permissions.ts';
import { activeFile } from '../repository.ts';
import { technicalFilesOnly } from '../rules/who-may-see.ts';

export const storedCopy = defineQuery({
  name: 'files.storedCopy.read',
  permission: filesPermissions.storedCopy,
  input: z.object({ fileId: z.uuid() }),
  handle: async (ctx, i) => {
    const file = await activeFile(ctx.tx, i.fileId);
    if (!file?.objectKey) throw new NotFound('stored_file', i.fileId);
    // The same answer as for a file that is not there: R&D sees only the files of a device log (D-76).
    if (technicalFilesOnly(ctx.actor.roles) && file.ownerType !== 'device_record')
      throw new NotFound('stored_file', i.fileId);
    return { objectKey: file.objectKey, name: file.originalName, mimeType: file.mimeType };
  },
});
