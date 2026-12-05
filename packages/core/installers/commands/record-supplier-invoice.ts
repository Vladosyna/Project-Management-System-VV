// installers.supplierInvoice.record — E12 AC7 (D-34 N1, N5): an installer's invoice for a job, in its currency and in
// EUR with the rate used (as quotes and commercial records). A person's entry is confirmed at once; an AI agent's
// (actor.via) waits for a person to confirm it. It starts as received; the check against the approved quote and the
// visit outcome, a dispute and the payment request follow. One active invoice per installer and number.
import { z } from 'zod';
import { isAmount, isRate, toEur } from '../../commercial/index.ts';
import { Conflict, defineCommand, NotFound, ValidationFailed } from '../../kernel/index.ts';
import { installersPermissions } from '../permissions.ts';
import { activeJob, activePartner, insertSupplierInvoice } from '../repository.ts';

export const recordSupplierInvoice = defineCommand({
  name: 'installers.supplierInvoice.record',
  permission: installersPermissions.recordSupplierInvoice,
  input: z.object({
    jobId: z.uuid(),
    partnerId: z.uuid(),
    reference: z.string().trim().min(1).max(100),
    invoiceDate: z.iso.date(),
    amount: z.string().refine(isAmount, 'up to 12 digits and 2 decimals'),
    currency: z.string().regex(/^[A-Z]{3}$/),
    /** EUR per 1 unit of the currency; required unless EUR. */
    fxRate: z.string().refine(isRate, 'positive, up to 6 decimals').optional(),
    fxDate: z.iso.date(),
    fxSource: z.enum(['manual', 'agent', 'ecb']).default('manual'),
    sourceRef: z.string().trim().min(1).max(500).optional(),
  }),
  describe: (i) => `Record installer invoice ${i.reference} for job ${i.jobId} in ${i.currency}`,
  handle: async (ctx, i) => {
    // D-58 (audit pass → OCS proposals): an AI agent's proposal always names the message it came from.
    if (ctx.actor.via !== undefined && !i.sourceRef)
      throw new ValidationFailed([
        { path: 'sourceRef', message: 'required when an AI agent proposes (D-58)' },
      ]);
    const job = await activeJob(ctx.tx, i.jobId);
    if (!job) throw new NotFound('installer_job', i.jobId);
    if (!(await activePartner(ctx.tx, i.partnerId))) throw new NotFound('partner', i.partnerId);
    const eur = i.currency === 'EUR';
    if (!eur && !i.fxRate)
      throw new ValidationFailed([{ path: 'fxRate', message: 'required for a non-EUR invoice' }]);
    const rate = eur ? '1' : (i.fxRate ?? '1');
    const byAgent = ctx.actor.via !== undefined;
    const row = {
      id: ctx.newId(),
      clientId: job.clientId,
      siteId: job.siteId,
      jobId: job.id,
      partnerId: i.partnerId,
      reference: i.reference,
      invoiceDate: i.invoiceDate,
      amount: i.amount,
      currency: i.currency,
      eurAmount: toEur(i.amount, rate),
      fxRate: rate,
      fxDate: i.fxDate,
      fxSource: i.fxSource,
      sourceRef: i.sourceRef ?? null,
      proposedBy: ctx.actor.id,
      proposedVia: byAgent ? ('ai' as const) : ('web' as const),
      confirmedBy: byAgent ? null : ctx.actor.id,
      confirmedAt: byAgent ? null : ctx.now,
      createdAt: ctx.now,
    };
    if (!(await insertSupplierInvoice(ctx.tx, row)))
      throw new Conflict(`this installer's invoice ${i.reference} is already recorded`);
    ctx.emit(
      'installers.supplierInvoice.recorded',
      { invoiceId: row.id, jobId: job.id, confirmed: !byAgent },
      job.clientId,
    );
    return {
      result: { id: row.id, eurAmount: row.eurAmount, confirmed: !byAgent },
      audit: {
        objectType: 'supplier_invoice',
        objectId: row.id,
        clientId: job.clientId,
        before: null,
        after: row,
      },
    };
  },
});
