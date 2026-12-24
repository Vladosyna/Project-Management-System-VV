// knowledge.picture.read — D-96: where a picture of the wiki lies, so the API can hand its bytes to staff.
import { z } from 'zod';
import { defineQuery, NotFound } from '../../kernel/index.ts';
import { knowledgePermissions } from '../permissions.ts';
import { pictureById } from '../repository.ts';

export const picture = defineQuery({
  name: 'knowledge.picture.read',
  permission: knowledgePermissions.picture,
  input: z.object({ fileId: z.uuid() }),
  handle: async (ctx, i) => {
    const row = await pictureById(ctx.tx, i.fileId);
    if (!row) throw new NotFound('wiki_picture', i.fileId);
    return { objectKey: row.objectKey, name: row.name, mimeType: row.mimeType };
  },
});
