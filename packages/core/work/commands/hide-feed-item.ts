// work.feedItem.hide — D-57 (3), Vlad 1 Dec: the client sees the project feed, and staff can hide any item from it.
// Only a client-visible item of this site can be hidden; kinds internal by nature never reach a client. One active hide
// per item; lifting it (work.feedItem.unhide) keeps the row. Staff and a person only.
import { z } from 'zod';
import { Conflict, defineCommand, Forbidden, NotFound } from '../../kernel/index.ts';
import { workPermissions } from '../permissions.ts';
import { CLIENT_KINDS } from '../queries/project-feed.ts';
import {
  CLIENT_FEED_PARTS,
  CLIENT_ONLY_FEED_PARTS,
  clientFeedItemExists,
  findActiveSite,
  insertHide,
  lockActiveHide,
} from '../repository.ts';

export const hideFeedItem = defineCommand({
  name: 'work.feedItem.hide',
  permission: workPermissions.hideFeedItem,
  input: z.object({
    siteId: z.uuid(),
    kind: z.enum(CLIENT_KINDS),
    itemId: z.uuid(),
    reason: z.string().trim().min(1).max(500).optional(),
  }),
  describe: (i) => `Hide ${i.kind} ${i.itemId} from the client`,
  handle: async (ctx, i) => {
    if (ctx.actor.kind !== 'staff' || ctx.actor.via !== undefined)
      throw new Forbidden(
        'work.feedItem.hide (an AI agent proposes it with work.proposal.create; a person accepts)',
      );
    const project = await findActiveSite(ctx.tx, i.siteId);
    if (!project) throw new NotFound('site', i.siteId);
    const parts = [...CLIENT_FEED_PARTS, ...CLIENT_ONLY_FEED_PARTS];
    if (!(await clientFeedItemExists(ctx.tx, project.id, parts, i.kind, i.itemId)))
      throw new NotFound(i.kind, i.itemId);
    if (await lockActiveHide(ctx.tx, i.kind, i.itemId)) throw new Conflict('already hidden from the client');
    const row = {
      id: ctx.newId(),
      clientId: project.clientId,
      siteId: project.id,
      itemKind: i.kind,
      itemId: i.itemId,
      reason: i.reason ?? null,
      hiddenBy: ctx.actor.id,
      hiddenAt: ctx.now,
    };
    await insertHide(ctx.tx, row);
    ctx.emit('work.feedItem.hidden', { siteId: project.id, kind: i.kind, itemId: i.itemId }, null);
    return {
      result: { id: row.id },
      audit: {
        objectType: 'feed_client_hide',
        objectId: row.id,
        clientId: project.clientId,
        before: null,
        after: row,
      },
    };
  },
});
