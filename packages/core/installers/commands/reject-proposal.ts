// installers.quote.reject / .supplierInvoice.reject / .document.reject — 08-ai-and-mcp (D-34 N5, D-66): a person refuses an
// installer quote or invoice an AI agent proposed, with a reason. It is archived, never deleted; its number is free again.
// A confirmed one is not refused here: an invoice is disputed with its check (P-05).
import { z } from 'zod';
import { Conflict, defineCommand, Forbidden, NotFound, type CommandContext } from '../../kernel/index.ts';
import { installersPermissions } from '../permissions.ts';
import {
  archiveDocumentRow,
  archiveQuoteRow,
  lockActiveDocument,
  lockActiveQuote,
  lockActiveSupplierInvoice,
  updateSupplierInvoice,
} from '../repository.ts';

const reason = z.string().trim().min(1).max(500);
type Row = { id: string; clientId: string; confirmedAt: Date | null } | undefined;

/** The checks all three share, and what the audit log says. */
function refused<R extends Row>(
  ctx: Pick<CommandContext, 'actor' | 'now'>,
  row: R,
  i: { id: string; reason: string; command: string; objectType: string },
) {
  if (ctx.actor.via !== undefined) throw new Forbidden(`${i.command} (a person, not an AI agent)`);
  if (!row) throw new NotFound(i.objectType, i.id);
  if (row.confirmedAt) throw new Conflict('it is already confirmed');
  return {
    result: { id: row.id },
    audit: {
      ...{ objectType: i.objectType, objectId: row.id, clientId: row.clientId, before: row },
      after: { archivedAt: ctx.now, reason: i.reason, decision: 'rejected' },
    },
  };
}

export const rejectQuote = defineCommand({
  name: 'installers.quote.reject',
  permission: installersPermissions.rejectQuote,
  input: z.object({ quoteId: z.uuid(), reason }),
  describe: (i) => `Reject installer quote ${i.quoteId}: ${i.reason}`,
  handle: async (ctx, i) => {
    const row = await lockActiveQuote(ctx.tx, i.quoteId);
    const what = { command: 'installers.quote.reject', objectType: 'price_proposal' };
    const done = refused(ctx, row, { id: i.quoteId, reason: i.reason, ...what });
    await archiveQuoteRow(ctx.tx, i.quoteId, ctx.now);
    ctx.emit('installers.quote.rejected', { quoteId: i.quoteId }, done.audit.clientId);
    return done;
  },
});

export const rejectSupplierInvoice = defineCommand({
  name: 'installers.supplierInvoice.reject',
  permission: installersPermissions.rejectSupplierInvoice,
  input: z.object({ invoiceId: z.uuid(), reason }),
  describe: (i) => `Reject installer invoice ${i.invoiceId}: ${i.reason}`,
  handle: async (ctx, i) => {
    const row = await lockActiveSupplierInvoice(ctx.tx, i.invoiceId);
    const what = { command: 'installers.supplierInvoice.reject', objectType: 'supplier_invoice' };
    const done = refused(ctx, row, { id: i.invoiceId, reason: i.reason, ...what });
    await updateSupplierInvoice(ctx.tx, i.invoiceId, { archivedAt: ctx.now });
    ctx.emit('installers.supplierInvoice.rejected', { invoiceId: i.invoiceId }, done.audit.clientId);
    return done;
  },
});

export const rejectDocument = defineCommand({
  name: 'installers.document.reject',
  permission: installersPermissions.rejectDocument,
  input: z.object({ documentId: z.uuid(), reason }),
  describe: (i) => `Reject installer document ${i.documentId}: ${i.reason}`,
  handle: async (ctx, i) => {
    const row = await lockActiveDocument(ctx.tx, i.documentId);
    const what = { command: 'installers.document.reject', objectType: 'installer_document' };
    const done = refused(ctx, row, { id: i.documentId, reason: i.reason, ...what });
    await archiveDocumentRow(ctx.tx, i.documentId, ctx.now);
    ctx.emit('installers.document.rejected', { documentId: i.documentId }, done.audit.clientId);
    return done;
  },
});
