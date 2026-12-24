// org.partner.setCountries — the countries an installer works in beside the one it is registered in (Vlad, 24 Dec). It only
// orders the choice: any installer may be chosen for any market.
import { z } from 'zod';
import { defineCommand, NotFound, ValidationFailed } from '../../kernel/index.ts';
import { orgPermissions } from '../permissions.ts';
import { findActivePartner, partnerWorkCountries, updatePartnerWorkCountries } from '../repository.ts';

const names = new Intl.DisplayNames(['en'], { type: 'region', fallback: 'none' });

export const setPartnerCountries = defineCommand({
  name: 'org.partner.setCountries',
  permission: orgPermissions.setPartnerCountries,
  input: z.object({
    partnerId: z.uuid(),
    /** ISO 3166-1 alpha-2 codes, e.g. EE, LT. The whole list each time; empty = only its own country. */
    countries: z
      .array(
        z
          .string()
          .trim()
          .toUpperCase()
          .regex(/^[A-Z]{2}$/),
      )
      .max(60),
  }),
  describe: (i) => `Set the countries partner ${i.partnerId} works in: ${i.countries.join(', ') || 'none'}`,
  handle: async (ctx, i) => {
    if (!(await findActivePartner(ctx.tx, i.partnerId))) throw new NotFound('partner', i.partnerId);
    const unknown = i.countries.filter((c) => names.of(c) === undefined);
    if (unknown.length > 0)
      throw new ValidationFailed([{ path: 'countries', message: `no such country: ${unknown.join(', ')}` }]);
    const before = await partnerWorkCountries(ctx.tx, i.partnerId);
    const countries = [...new Set(i.countries)].sort();
    await updatePartnerWorkCountries(ctx.tx, i.partnerId, countries.length > 0 ? countries : null);
    return {
      result: { id: i.partnerId, countries },
      audit: {
        objectType: 'partner',
        objectId: i.partnerId,
        clientId: null,
        before: { workCountries: before ?? [] },
        after: { workCountries: countries },
      },
    };
  },
});
