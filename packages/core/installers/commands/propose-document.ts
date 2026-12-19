// installers.document.propose — D-66 (Vlad, 18 Dec): an installer's quote (plan) or invoice (fact) for one client ×
// country, covering several stores, line by line. Each line names one of the document's stores or none (common). A
// deduction is entered positive and stored negative. A person's entry is confirmed at once; an AI agent's waits for a
// person (D-34 N5) and names its source (D-58). An invoice may name the confirmed quote of the same installer it settles.
import { z } from 'zod';
import { isAmount, isRate, toCents, toEur } from '../../commercial/index.ts';
import { Conflict, defineCommand, NotFound, ValidationFailed } from '../../kernel/index.ts';
import { installersPermissions } from '../permissions.ts';
import { activePartner, insertDocument, lockActiveDocument, marketSites } from '../repository.ts';
import { fmtCents } from '../rules/document-share.ts';

const price = z.string().refine(isAmount, 'up to 12 digits and 2 decimals');
const line = z.object({
  siteId: z.uuid().nullable(),
  kind: z.enum(['unit', 'hour', 'travel', 'wasted_visit', 'extra', 'deduction']),
  description: z.string().trim().min(1).max(300),
  quantity: z.number().positive().max(100_000).multipleOf(0.01),
  unitPrice: price,
});

/** quantity × unit price in cents, rounded half up; negative for a deduction. */
const lineCents = (l: z.infer<typeof line>) => {
  const raw = (BigInt(Math.round(l.quantity * 100)) * toCents(l.unitPrice) + 50n) / 100n;
  return l.kind === 'deduction' ? -raw : raw;
};

export const proposeDocument = defineCommand({
  name: 'installers.document.propose',
  permission: installersPermissions.proposeDocument,
  input: z.object({
    clientId: z.uuid(),
    countryCode: z.string().regex(/^[A-Z]{2}$/),
    partnerId: z.uuid(),
    kind: z.enum(['quote', 'invoice']),
    reference: z.string().trim().min(1).max(100),
    documentDate: z.iso.date(),
    quoteId: z.uuid().optional(),
    currency: z.string().regex(/^[A-Z]{3}$/),
    fxRate: z.string().refine(isRate, 'positive, up to 6 decimals').optional(),
    fxDate: z.iso.date(),
    fxSource: z.enum(['manual', 'agent', 'ecb']).default('manual'),
    sites: z
      .array(z.object({ siteId: z.uuid(), outcome: z.enum(['done', 'skipped', 'partial']).optional() }))
      .min(1)
      .max(500),
    lines: z.array(line).min(1).max(2000),
    sourceRef: z.string().trim().min(1).max(500).optional(),
  }),
  describe: (i) => `Record installer ${i.kind} ${i.reference} for ${String(i.sites.length)} stores`,
  handle: async (ctx, i) => {
    const byAgent = ctx.actor.via !== undefined;
    if (byAgent && !i.sourceRef)
      throw new ValidationFailed([
        { path: 'sourceRef', message: 'required when an AI agent proposes (D-58)' },
      ]);
    if (i.kind === 'quote' && i.quoteId)
      throw new ValidationFailed([{ path: 'quoteId', message: 'only an invoice settles a quote' }]);
    if (i.currency !== 'EUR' && !i.fxRate)
      throw new ValidationFailed([{ path: 'fxRate', message: 'required for a non-EUR document' }]);
    if (!(await activePartner(ctx.tx, i.partnerId))) throw new NotFound('partner', i.partnerId);
    const ids = [...new Set(i.sites.map((s) => s.siteId))];
    if (ids.length !== i.sites.length)
      throw new ValidationFailed([{ path: 'sites', message: 'a store is listed twice' }]);
    const found = await marketSites(ctx.tx, i.clientId, i.countryCode, ids);
    if (found.length !== ids.length)
      throw new ValidationFailed([
        { path: 'sites', message: "every store must be the client's, in this country" },
      ]);
    i.lines.forEach((l, n) => {
      if (l.siteId !== null && !ids.includes(l.siteId))
        throw new ValidationFailed([
          { path: `lines.${String(n)}.siteId`, message: 'not one of the stores listed' },
        ]);
    });
    if (i.quoteId) {
      const q = await lockActiveDocument(ctx.tx, i.quoteId);
      if (q?.kind !== 'quote' || q.clientId !== i.clientId || q.countryCode !== i.countryCode)
        throw new NotFound('installer quote', i.quoteId);
      if (q.partnerId !== i.partnerId) throw new Conflict('the quote is from another installer');
      if (!q.confirmedAt) throw new Conflict('the quote is not confirmed yet');
    }
    const rate = i.currency === 'EUR' ? '1' : (i.fxRate ?? '1');
    const amounts = i.lines.map(lineCents);
    const total = amounts.reduce((a, c) => a + c, 0n);
    if (total < 0n)
      throw new ValidationFailed([{ path: 'lines', message: 'the document total is negative' }]);
    const amount = fmtCents(total);
    const id = ctx.newId();
    const doc = {
      id,
      clientId: i.clientId,
      countryCode: i.countryCode,
      partnerId: i.partnerId,
      kind: i.kind,
      reference: i.reference,
      documentDate: i.documentDate,
      quoteId: i.quoteId ?? null,
      amount,
      currency: i.currency,
      eurAmount: toEur(amount, rate),
      fxRate: rate,
      fxDate: i.fxDate,
      fxSource: i.fxSource,
      status: i.kind === 'invoice' ? ('received' as const) : null,
      sourceRef: i.sourceRef ?? null,
      proposedBy: ctx.actor.id,
      proposedVia: byAgent ? ('ai' as const) : ('web' as const),
      confirmedBy: byAgent ? null : ctx.actor.id,
      confirmedAt: byAgent ? null : ctx.now,
      createdAt: ctx.now,
    };
    await insertDocument(
      ctx.tx,
      doc,
      i.sites.map((s) => ({
        documentId: id,
        clientId: i.clientId,
        siteId: s.siteId,
        outcome: s.outcome ?? null,
      })),
      i.lines.map((l, n) => ({
        id: ctx.newId(),
        documentId: id,
        clientId: i.clientId,
        siteId: l.siteId,
        kind: l.kind,
        description: l.description,
        quantity: l.quantity.toFixed(2),
        unitPrice: l.unitPrice,
        amount: fmtCents(amounts[n] ?? 0n),
        position: n,
      })),
    );
    ctx.emit(
      'installers.document.proposed',
      { documentId: id, kind: i.kind, confirmed: !byAgent },
      i.clientId,
    );
    return {
      result: { id, amount, eurAmount: doc.eurAmount, confirmed: !byAgent },
      audit: {
        objectType: 'installer_document',
        objectId: id,
        clientId: i.clientId,
        before: null,
        after: doc,
      },
    };
  },
});
