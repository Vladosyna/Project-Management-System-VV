// installers.supplierInvoice.confirm — 08-ai-and-mcp (D-34 N5): a person confirms an installer invoice an AI agent
// proposed; an agent never confirms money data.
import { z } from 'zod';
import { Conflict, defineCommand, Forbidden, NotFound } from '../../kernel/index.ts';
import { installersPermissions } from '../permissions.ts';
import { lockActiveSupplierInvoice, updateSupplierInvoice } from '../repository.ts';

export const confirmSupplierInvoice = defineCommand({
  name: 'installers.supplierInvoice.confirm',
  permission: installersPermissions.confirmSupplierInvoice,
  input: z.object({ invoiceId: z.uuid() }),
  describe: (i) => `Confirm installer invoice ${i.invoiceId}`,
  handle: async (ctx, i) => {
    if (ctx.actor.via !== undefined)
      throw new Forbidden('installers.supplierInvoice.confirm (a person, not an AI agent)');
    const inv = await lockActiveSupplierInvoice(ctx.tx, i.invoiceId);
    if (!inv) throw new NotFound('supplier_invoice', i.invoiceId);
    if (inv.confirmedAt) throw new Conflict('this invoice is already confirmed');
    await updateSupplierInvoice(ctx.tx, inv.id, { confirmedBy: ctx.actor.id, confirmedAt: ctx.now });
    ctx.emit('installers.supplierInvoice.confirmed', { invoiceId: inv.id, jobId: inv.jobId }, inv.clientId);
    return {
      result: { id: inv.id },
      audit: {
        objectType: 'supplier_invoice',
        objectId: inv.id,
        clientId: inv.clientId,
        before: { confirmedAt: null },
        after: { confirmedBy: ctx.actor.id, confirmedAt: ctx.now },
      },
    };
  },
});
