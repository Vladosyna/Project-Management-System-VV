// forms.marketLink.revoke — MI-5 (D-37 decision 1): a PM or director closes a market's link at once, for good. The row
// stays with who closed it and when; a new link can be issued after it.
import { z } from 'zod';
import { Conflict, defineCommand, Forbidden, NotFound } from '../../kernel/index.ts';
import { formsPermissions } from '../permissions.ts';
import { lockMarketLink, revokeMarketLinkRow } from '../repository.ts';

export const revokeMarketLink = defineCommand({
  name: 'forms.marketLink.revoke',
  permission: formsPermissions.revokeMarketLink,
  input: z.object({ linkId: z.uuid(), reason: z.string().trim().min(1).max(500) }),
  describe: (i) => `Revoke market link ${i.linkId}`,
  handle: async (ctx, i) => {
    if (ctx.actor.via !== undefined)
      throw new Forbidden('forms.marketLink.revoke (a person, not an AI agent)');
    const link = await lockMarketLink(ctx.tx, i.linkId);
    if (!link) throw new NotFound('market_link', i.linkId);
    if (link.revokedAt) throw new Conflict('this link is already revoked');
    await revokeMarketLinkRow(ctx.tx, link.id, ctx.actor.id, ctx.now);
    ctx.emit('forms.marketLink.revoked', { linkId: link.id, countryCode: link.countryCode }, link.clientId);
    return {
      result: { id: link.id },
      audit: {
        objectType: 'market_link',
        objectId: link.id,
        clientId: link.clientId,
        before: { revoked: false },
        after: { revoked: true, reason: i.reason },
      },
    };
  },
});
