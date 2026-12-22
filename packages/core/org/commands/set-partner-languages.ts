// org.partner.setLanguages — I5 (D-58): the languages an installer's team works in on site.
import { z } from 'zod';
import { defineCommand, NotFound } from '../../kernel/index.ts';
import { orgPermissions } from '../permissions.ts';
import { findActivePartner, partnerLanguages, updatePartnerLanguages } from '../repository.ts';

export const setPartnerLanguages = defineCommand({
  name: 'org.partner.setLanguages',
  permission: orgPermissions.setPartnerLanguages,
  input: z.object({
    partnerId: z.uuid(),
    /** ISO 639-1 codes, e.g. ja, en. */
    languages: z
      .array(
        z
          .string()
          .trim()
          .toLowerCase()
          .regex(/^[a-z]{2}$/),
      )
      .min(1)
      .max(10),
  }),
  describe: (i) => `Set the languages of partner ${i.partnerId}: ${i.languages.join(', ')}`,
  handle: async (ctx, i) => {
    if (!(await findActivePartner(ctx.tx, i.partnerId))) throw new NotFound('partner', i.partnerId);
    const before = await partnerLanguages(ctx.tx, i.partnerId);
    const languages = [...new Set(i.languages)].sort();
    await updatePartnerLanguages(ctx.tx, i.partnerId, languages);
    return {
      result: { id: i.partnerId, languages },
      audit: {
        objectType: 'partner',
        objectId: i.partnerId,
        clientId: null,
        before: { languages: before },
        after: { languages },
      },
    };
  },
});
