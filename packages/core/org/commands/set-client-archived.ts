// org.client.setArchived — D-106: a client that is over, or was only a test, leaves every list with its stores; nothing is
// deleted (SOP-DEL-02). Only when none of its stores is open (D-69), so that no running programme disappears by a click.
// Restoring brings the client back with the stores archived together with it. A director, never an AI agent.
import { z } from 'zod';
import { Conflict, defineCommand, Forbidden, NotFound } from '../../kernel/index.ts';
import { orgPermissions } from '../permissions.ts';
import { listActiveSites, lockClient, setClientArchived as save, sitesOnTakenMalls } from '../repository.ts';

export const setClientArchived = defineCommand({
  name: 'org.client.setArchived',
  permission: orgPermissions.setClientArchived,
  input: z.object({
    clientId: z.uuid(),
    archived: z.boolean(),
    reason: z.string().trim().min(1).max(500),
  }),
  describe: (i) => `${i.archived ? 'Archive' : 'Restore'} client ${i.clientId}`,
  handle: async (ctx, i) => {
    if (ctx.actor.via !== undefined) throw new Forbidden('org.client.setArchived (a person only)');
    const current = await lockClient(ctx.tx, i.clientId);
    if (!current) throw new NotFound('client', i.clientId);
    if ((current.archivedAt !== null) === i.archived)
      throw new Conflict(`${current.shortCode} is already ${i.archived ? 'archived' : 'active'}`);
    if (i.archived) {
      const running = (await listActiveSites(ctx.tx, current.id)).filter((s) => s.status === 'open');
      if (running.length > 0)
        throw new Conflict(
          `close its stores or put them on hold first: ${running.map((s) => s.projectId).join(', ')}`.slice(
            0,
            500,
          ),
        );
    } else {
      const taken = await sitesOnTakenMalls(ctx.tx, current);
      if (taken.length > 0)
        throw new Conflict(
          `the mall of ${taken.join(', ')} is linked to another store now; unlink it there first`,
        );
    }
    const archivedAt = i.archived ? ctx.now : null;
    const stores = await save(ctx.tx, current, archivedAt);
    ctx.emit('org.client.archivedSet', { clientId: current.id, archived: i.archived }, current.id);
    return {
      result: { clientId: current.id, archived: i.archived, stores },
      audit: {
        objectType: 'client',
        objectId: current.id,
        clientId: current.id,
        before: { archived: !i.archived },
        after: { archived: i.archived, stores, reason: i.reason },
      },
    };
  },
});
