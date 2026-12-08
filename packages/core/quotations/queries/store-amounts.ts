// quotations.storeAmounts.read — D-62 (Vlad, 8 Dec): for the stores a client PO covers, each store's amount by the
// client's price list and the time standard (its active installation plan, its scope on the sent quotation, else full),
// for the part of the work the PO covers; and the sent quotations that cover each store. The PO screen compares the
// three: calculated, quoted and ordered. Read only.
import { z } from 'zod';
import { defineQuery } from '../../kernel/index.ts';
import { quotationsPermissions } from '../permissions.ts';
import { activeConfig, pricesOf, proposalsOfSites, sentQuotationsOfSites, sitesOf } from '../repository.ts';
import { quotedDevices, type PlanLine } from '../rules/plan.ts';
import { sensorsOf, storeAmount } from '../rules/quotation.ts';

export const storeAmounts = defineQuery({
  name: 'quotations.storeAmounts.read',
  permission: quotationsPermissions.storeAmounts,
  input: z.object({
    siteIds: z.array(z.uuid()).min(1).max(200),
    part: z.enum(['all', 'hardware', 'installation']).default('all'),
  }),
  handle: async (ctx, i) => {
    const sites = await sitesOf(ctx.tx, i.siteIds);
    const plans = await proposalsOfSites(ctx.tx, i.siteIds);
    const quotes = (await sentQuotationsOfSites(ctx.tx, i.siteIds)).filter(
      (q) => i.part === 'all' || q.part === 'all' || q.part === i.part,
    );
    const out = [];
    for (const s of sites) {
      const mine = quotes
        .filter((q) => q.siteId === s.id)
        .sort((a, b) => b.issueDate.localeCompare(a.issueDate));
      const quotations = mine.map((q) => ({
        number: q.number,
        part: q.part,
        currency: q.currency,
        total: q.total,
      }));
      const config = await activeConfig(ctx.tx, s.clientId, s.countryCode);
      const items = plans.find((p) => p.siteId === s.id)?.items as PlanLine[] | undefined;
      if (!config || !items) {
        out.push({
          siteId: s.id,
          calculated: null,
          missing: !config ? ('settings' as const) : ('plan' as const),
          quotations,
        });
        continue;
      }
      const devices = quotedDevices(items);
      const prices = await pricesOf(
        ctx.tx,
        s.clientId,
        devices.map((d) => d.model),
        config.currency,
      );
      const vat = config.taxMode === 'ddp_local_vat' ? config.vatRate : null;
      const scope = mine[0]?.scope ?? 'full';
      const { amount, missingPrices } = storeAmount(
        { scope, devices },
        i.part,
        prices,
        config.hourlyRate,
        vat,
      );
      out.push({
        siteId: s.id,
        calculated: {
          amount,
          currency: config.currency,
          sensors: sensorsOf(devices),
          scope,
          missingPrices,
        },
        missing: null,
        quotations,
      });
    }
    return out;
  },
});
