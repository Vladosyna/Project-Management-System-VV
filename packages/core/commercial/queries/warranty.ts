// commercial.warranty.read — D-107 (SOP-DEL-01 A5): whether a store is in warranty today, by the terms of its client and
// the date of its step. Terms of the country go before those of the client in every country. Nothing recorded is said so.
import { z } from 'zod';
import { defineQuery, NotFound } from '../../kernel/index.ts';
import { commercialPermissions } from '../permissions.ts';
import { storeWarranty } from '../repository.ts';

export const warranty = defineQuery({
  name: 'commercial.warranty.read',
  permission: commercialPermissions.warranty,
  input: z.object({ siteId: z.uuid() }),
  handle: async (ctx, i) => {
    const s = await storeWarranty(ctx.tx, i.siteId);
    if (!s) throw new NotFound('site', i.siteId);
    const today = ctx.now.toISOString().slice(0, 10);
    const { clientId, countryCode, terms, from, until } = s;
    return {
      clientId,
      countryCode,
      state: !terms
        ? ('no_terms' as const)
        : until === null
          ? ('not_started' as const)
          : until < today
            ? ('ended' as const)
            : ('running' as const),
      /** The first and the last day of the warranty. */
      from,
      until,
      terms: terms
        ? {
            months: terms.months,
            startsAt: terms.startsAt,
            reference: terms.reference,
            wholeClient: terms.countryCode === null,
          }
        : null,
    };
  },
});
