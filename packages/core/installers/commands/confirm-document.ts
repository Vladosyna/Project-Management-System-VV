// installers.document.confirm — D-66, 08-ai-and-mcp (D-34 N5): a person confirms an installer quote or invoice an AI
// agent proposed; an agent never confirms money data.
import { z } from 'zod';
import { Conflict, defineCommand, Forbidden, NotFound } from '../../kernel/index.ts';
import { installersPermissions } from '../permissions.ts';
import { confirmDocumentRow, lockActiveDocument } from '../repository.ts';

export const confirmDocument = defineCommand({
  name: 'installers.document.confirm',
  permission: installersPermissions.confirmDocument,
  input: z.object({ documentId: z.uuid() }),
  describe: (i) => `Confirm installer document ${i.documentId}`,
  handle: async (ctx, i) => {
    if (ctx.actor.via !== undefined)
      throw new Forbidden('installers.document.confirm (a person, not an AI agent)');
    const d = await lockActiveDocument(ctx.tx, i.documentId);
    if (!d) throw new NotFound('installer_document', i.documentId);
    if (d.confirmedAt) throw new Conflict('this document is already confirmed');
    await confirmDocumentRow(ctx.tx, d.id, ctx.actor.id, ctx.now);
    ctx.emit('installers.document.confirmed', { documentId: d.id, kind: d.kind }, d.clientId);
    return {
      result: { id: d.id },
      audit: {
        objectType: 'installer_document',
        objectId: d.id,
        clientId: d.clientId,
        before: { confirmedAt: null },
        after: { confirmedBy: ctx.actor.id, confirmedAt: ctx.now },
      },
    };
  },
});
