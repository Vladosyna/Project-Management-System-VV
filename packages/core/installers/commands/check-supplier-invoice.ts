// installers.supplierInvoice.check — E12 AC7 (P-05, P-07): a person checks a confirmed installer invoice.
// 'checked' needs, for the invoice's job: a CEO-approved quote from the same installer, the invoice in EUR at most the
// configured tolerance above that quote (+10 %, D-56 (1)), and the visit done. Otherwise it is refused with every reason, so the PM can dispute it. 'disputed' needs a
// note (what is wrong). A disputed invoice may be checked again once it is sorted out. A person only.
import { z } from 'zod';
import { Conflict, defineCommand, Forbidden, NotFound, RuleViolation } from '../../kernel/index.ts';
import { installersPermissions } from '../permissions.ts';
import {
  activeJob,
  approvedQuoteOf,
  lockActiveSupplierInvoice,
  updateSupplierInvoice,
} from '../repository.ts';
import { invoiceWithinQuote } from '../rules/invoice-tolerance.ts';

const CITE = 'E12 AC7 (P-05, P-07)';

export const checkSupplierInvoice = defineCommand({
  name: 'installers.supplierInvoice.check',
  permission: installersPermissions.checkSupplierInvoice,
  input: z.object({
    invoiceId: z.uuid(),
    outcome: z.enum(['checked', 'disputed']),
    note: z.string().trim().min(1).max(2000).optional(),
  }),
  describe: (i) => `Mark installer invoice ${i.invoiceId} as ${i.outcome}`,
  handle: async (ctx, i) => {
    if (ctx.actor.via !== undefined)
      throw new Forbidden(
        'installers.supplierInvoice.check (an AI agent proposes it with work.proposal.create; a person accepts)',
      );
    const inv = await lockActiveSupplierInvoice(ctx.tx, i.invoiceId);
    if (!inv) throw new NotFound('supplier_invoice', i.invoiceId);
    if (!inv.confirmedAt)
      throw new RuleViolation(CITE, 'confirm the invoice first (it came from an AI agent)');
    if (inv.status !== 'received' && inv.status !== 'disputed')
      throw new Conflict(`the invoice is ${inv.status} already`);
    if (i.outcome === 'disputed' && !i.note) throw new RuleViolation(CITE, 'say what is wrong in a note');
    if (i.outcome === 'checked') {
      const job = await activeJob(ctx.tx, inv.jobId);
      const quote = await approvedQuoteOf(ctx.tx, inv.jobId);
      const amount = quote ? invoiceWithinQuote(inv.eurAmount, quote.eurAmount) : undefined;
      const reasons = [
        ...(quote ? [] : ['the job has no CEO-approved quote']),
        ...(quote && quote.partnerId !== inv.partnerId
          ? ['the approved quote is from another installer']
          : []),
        ...(amount && !amount.within ? [amount.reason] : []),
        ...(job?.status === 'done' ? [] : ['the visit is not recorded as done']),
      ];
      if (reasons.length > 0) throw new RuleViolation(CITE, reasons.join('; '));
    }
    const set = { status: i.outcome, checkNote: i.note ?? null };
    await updateSupplierInvoice(ctx.tx, inv.id, set);
    ctx.emit('installers.supplierInvoice.checked', { invoiceId: inv.id, outcome: i.outcome }, inv.clientId);
    return {
      result: { id: inv.id, status: i.outcome },
      audit: {
        objectType: 'supplier_invoice',
        objectId: inv.id,
        clientId: inv.clientId,
        before: { status: inv.status, checkNote: inv.checkNote },
        after: set,
      },
    };
  },
});
