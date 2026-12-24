// knowledge.picture.add — D-96: a picture for the articles of the wiki. Its bytes are already in object storage; a text shows
// it with ![words](img/<id>). A person only: an AI agent does not upload files.
import { z } from 'zod';
import { defineCommand, Forbidden } from '../../kernel/index.ts';
import { knowledgePermissions } from '../permissions.ts';
import { insertPicture } from '../repository.ts';

export const wikiPicturePolicy = {
  cite: '03 §7, D-96',
  mimeTypes: ['image/jpeg', 'image/png'],
  maxBytes: 10 * 1024 * 1024,
} as const;

export const addPicture = defineCommand({
  name: 'knowledge.picture.add',
  permission: knowledgePermissions.addPicture,
  input: z.object({
    objectKey: z.string().regex(/^wiki\/[0-9a-f-]{36}$/),
    sha256: z.string().regex(/^[0-9a-f]{64}$/),
    sizeBytes: z.int().positive().max(wikiPicturePolicy.maxBytes),
    mimeType: z.enum(wikiPicturePolicy.mimeTypes),
    name: z.string().trim().min(1).max(255),
  }),
  describe: (i) => `Add the picture ${i.name} to the wiki`,
  handle: async (ctx, i) => {
    if (ctx.actor.via !== undefined) throw new Forbidden(knowledgePermissions.addPicture);
    const row = { id: ctx.newId(), ...i, addedBy: ctx.actor.id, addedAt: ctx.now };
    await insertPicture(ctx.tx, row);
    return {
      result: { id: row.id },
      audit: { objectType: 'wiki_picture', objectId: row.id, clientId: null, before: null, after: i },
    };
  },
});
