// installers.supplierInvoice.requestPayment — E12 AC7: a person records that a checked installer invoice went to payment,
// with the DingTalk OA reference of the payment request. OCS never pays; it records the request. A person only.
import { z } from 'zod';
import { defineCommand, Forbidden, NotFound, RuleViolation } from '../../kernel/index.ts';
import { installersPermissions } from '../permissions.ts';
import { lockActiveSupplierInvoice, updateSupplierInvoice } from '../repository.ts';

export const requestSupplierPayment = defineCommand({
  name: 'installers.supplierInvoice.requestPayment',
  permission: installersPermissions.requestSupplierPayment,
  input: z.object({ invoiceId: z.uuid(), paymentRef: z.string().trim().min(1).max(200) }),
  describe: (i) => `Record the payment request ${i.paymentRef} for installer invoice ${i.invoiceId}`,
  handle: async (ctx, i) => {
    if (ctx.actor.via !== undefined)
      throw new Forbidden(
        'installers.supplierInvoice.requestPayment (an AI agent proposes it with work.proposal.create; a person accepts)',
      );
    const inv = await lockActiveSupplierInvoice(ctx.tx, i.invoiceId);
    if (!inv) throw new NotFound('supplier_invoice', i.invoiceId);
    if (inv.status !== 'checked')
      throw new RuleViolation(
        'E12 AC7',
        `only a checked invoice goes to payment (this one is ${inv.status})`,
      );
    const set = { status: 'payment_requested' as const, paymentRef: i.paymentRef };
    await updateSupplierInvoice(ctx.tx, inv.id, set);
    ctx.emit('installers.supplierInvoice.paymentRequested', { invoiceId: inv.id }, inv.clientId);
    return {
      result: { id: inv.id },
      audit: {
        objectType: 'supplier_invoice',
        objectId: inv.id,
        clientId: inv.clientId,
        before: { status: inv.status },
        after: set,
      },
    };
  },
});
