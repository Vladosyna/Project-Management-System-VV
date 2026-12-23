// quotations.storeAmounts.read — D-62 (Vlad, 8 Dec): for the stores a client PO covers, each store's amount by the
// client's price list and the time standard (its active installation plan, its scope on the sent quotation, else full),
// for the part of the work the PO covers; and the quotations (sent or recorded, D-68) that cover each store. The PO screen compares the
// three: calculated, quoted and ordered. Read only.
import { z } from 'zod';
import { defineQuery } from '../../kernel/index.ts';
import { quotationsPermissions } from '../permissions.ts';
import {
  activeConfig,
  activePricingOf,
  pricesOf,
  proposalsOfSites,
  quotationsBeyond,
  recordedQuotesOfSites,
  sentQuotationsOfSites,
  sitesOf,
} from '../repository.ts';
import { quotedDevices, type PlanLine } from '../rules/plan.ts';
import {
  sensorsOf,
  standardHours,
  standardOf,
  storeAmount,
  type Devices,
  type TimeStandard,
} from '../rules/quotation.ts';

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
    const own = await activePricingOf(ctx.tx, i.siteIds);
    // D-68: quotations drafted here and sent, and those issued outside OCS and recorded; one number counts once.
    const sent = await sentQuotationsOfSites(ctx.tx, i.siteIds);
    const recorded = (await recordedQuotesOfSites(ctx.tx, i.siteIds)).filter(
      (r) => !sent.some((q) => q.number === r.number),
    );
    const quotes = [...sent, ...recorded].filter(
      (q) => i.part === 'all' || q.part === 'all' || q.part === i.part,
    );
    const beyond = await quotationsBeyond(
      ctx.tx,
      quotes.map((q) => q.quotationId),
      i.siteIds,
    );
    /** D-78: units of work, to divide a document when there is no price: sensors for hardware, else hours. */
    const workOf = (devices: readonly Devices[], std?: TimeStandard, hours?: string | null) =>
      i.part === 'hardware'
        ? sensorsOf(devices, std)
        : hours
          ? Number(hours)
          : sensorsOf(devices, std) > 0
            ? standardHours([{ scope: 'full', devices }], std)
            : null;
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
        /** It also covers stores outside this list. */
        wider: beyond.has(q.quotationId),
      }));
      const config = await activeConfig(ctx.tx, s.clientId, s.countryCode);
      const items = plans.find((p) => p.siteId === s.id)?.items as PlanLine[] | undefined;
      // D-63: the store's own pricing first (rate, hours, devices), then the client's settings and the plan.
      const pricing = own.find((p) => p.siteId === s.id);
      const devices = pricing?.devices ?? (items ? quotedDevices(items) : null);
      if (!config || !devices) {
        out.push({
          siteId: s.id,
          calculated: null,
          work: devices ? workOf(devices, config ? standardOf(config) : undefined, pricing?.hours) : null,
          missing: !config ? ('settings' as const) : ('plan' as const),
          quotations,
        });
        continue;
      }
      const prices = await pricesOf(
        ctx.tx,
        s.clientId,
        devices.map((d) => d.model),
        config.currency,
      );
      const vat = config.taxMode === 'ddp_local_vat' ? config.vatRate : null;
      const scope = mine.find((q) => q.scope !== null)?.scope ?? 'full';
      const std = standardOf(config);
      const { amount, missingPrices } = storeAmount(
        { scope, devices },
        i.part,
        prices,
        pricing?.hourlyRate ?? config.hourlyRate,
        vat,
        std,
        pricing?.hours === null || pricing?.hours === undefined ? undefined : Number(pricing.hours),
      );
      out.push({
        siteId: s.id,
        calculated: {
          amount,
          currency: config.currency,
          sensors: sensorsOf(devices, std),
          scope,
          basis: pricing?.basis ?? 'standard',
          pricingReason: pricing?.reason ?? null,
          missingPrices,
        },
        work: workOf(devices, std, pricing?.hours),
        missing: null,
        quotations,
      });
    }
    return out;
  },
});
