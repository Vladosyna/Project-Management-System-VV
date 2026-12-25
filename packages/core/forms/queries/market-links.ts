// forms.marketLinks.read — MI-5 (D-37 decision 1): a client's market links for staff, newest first: country, state, who
// issued it and until when. Never the token or its hash.
import { z } from 'zod';
import { defineQuery } from '../../kernel/index.ts';
import { formsPermissions } from '../permissions.ts';
import { marketLinksOf } from '../repository.ts';

export const marketLinks = defineQuery({
  name: 'forms.marketLinks.read',
  permission: formsPermissions.marketLinks,
  input: z.object({ clientId: z.uuid() }),
  handle: async (ctx, i) =>
    (await marketLinksOf(ctx.tx, i.clientId)).map((l) => ({
      id: l.id,
      countryCode: l.countryCode,
      state: l.revokedAt
        ? ('revoked' as const)
        : l.expiresAt <= ctx.now
          ? ('expired' as const)
          : ('active' as const),
      emailDomains: l.emailDomains,
      createdBy: l.createdBy,
      createdAt: l.createdAt.toISOString(),
      expiresAt: l.expiresAt.toISOString(),
      revokedAt: l.revokedAt?.toISOString() ?? null,
    })),
});
