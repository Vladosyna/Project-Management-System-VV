// work.feedItem.unhide — D-57 (3): lift a hide, so the client sees the item again. The hide row stays, with who lifted
// it and when (never delete). Staff and a person only.
import { z } from 'zod';
import { defineCommand, Forbidden, NotFound } from '../../kernel/index.ts';
import { workPermissions } from '../permissions.ts';
import { CLIENT_KINDS } from '../queries/project-feed.ts';
import { liftHide, lockActiveHide } from '../repository.ts';

export const unhideFeedItem = defineCommand({
  name: 'work.feedItem.unhide',
  permission: workPermissions.unhideFeedItem,
  input: z.object({ siteId: z.uuid(), kind: z.enum(CLIENT_KINDS), itemId: z.uuid() }),
  describe: (i) => `Show ${i.kind} ${i.itemId} to the client again`,
  handle: async (ctx, i) => {
    if (ctx.actor.kind !== 'staff' || ctx.actor.via !== undefined)
      throw new Forbidden('work.feedItem.unhide (staff, a person)');
    const hide = await lockActiveHide(ctx.tx, i.kind, i.itemId);
    if (hide?.siteId !== i.siteId) throw new NotFound('feed_client_hide', i.itemId);
    await liftHide(ctx.tx, hide.id, ctx.actor.id, ctx.now);
    ctx.emit('work.feedItem.unhidden', { siteId: hide.siteId, kind: i.kind, itemId: i.itemId }, null);
    return {
      result: { id: hide.id },
      audit: {
        objectType: 'feed_client_hide',
        objectId: hide.id,
        clientId: hide.clientId,
        before: { liftedAt: null },
        after: { liftedBy: ctx.actor.id, liftedAt: ctx.now.toISOString() },
      },
    };
  },
});
