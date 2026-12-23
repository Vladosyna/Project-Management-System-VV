// installers.terms.read — I1 (D-58): every installer with its terms in force and what is open against them: confirmed
// invoices without a payment request, over the credit limit or past the payment days. Staff only (rule 5).
import { z } from 'zod';
import { defineQuery } from '../../kernel/index.ts';
import { installersPermissions } from '../permissions.ts';
import { activePartners, openInvoices, termsInForce } from '../repository.ts';
import { openBalance } from '../rules/open-balance.ts';

const cents = (amount: string) => Math.round(Number(amount) * 100);
const money = (c: number) => (c / 100).toFixed(2);

export const terms = defineQuery({
  name: 'installers.terms.read',
  permission: installersPermissions.terms,
  input: z.object({}),
  handle: async (ctx) => {
    const today = ctx.now.toISOString().slice(0, 10);
    const [inForce, invoices] = [await termsInForce(ctx.tx), await openInvoices(ctx.tx)];
    return (await activePartners(ctx.tx)).map((p) => {
      const t = inForce.find((x) => x.partnerId === p.id);
      const open = invoices
        .filter((x) => x.partnerId === p.id)
        .map((x) => ({ ...x, cents: cents(x.amount) }));
      if (!t) return { partnerId: p.id, partner: p.name, terms: null, open: null };
      const limitCents = t.creditLimit === null ? null : cents(t.creditLimit);
      const { cents: sum, ...flags } = openBalance(open, { ...t, limitCents }, today);
      return {
        partnerId: p.id,
        partner: p.name,
        terms: {
          currency: t.currency,
          creditLimit: t.creditLimit,
          paymentDays: t.paymentDays,
          advancePercent: t.advancePercent,
          cancellationRule: t.cancellationRule,
          standbyRule: t.standbyRule,
          validFrom: t.validFrom,
          sourceRef: t.sourceRef,
        },
        open: { amount: money(sum), invoices: open.length, ...flags },
      };
    });
  },
});
