// tickets.platform.recordSyncFailure — D-65: the ticket centre could not be read. Tickets stay as they are; the time
// of the last good read is kept, so the screen can say how old they are. `error` is a short reason from the adapter,
// never a response body or a token.
import { z } from 'zod';
import { defineCommand } from '../../kernel/index.ts';
import { ticketsPermissions } from '../permissions.ts';
import { saveSyncState } from '../repository.ts';

export const recordSyncFailure = defineCommand({
  name: 'tickets.platform.recordSyncFailure',
  permission: ticketsPermissions.recordSyncFailure,
  input: z.object({ center: z.enum(['eu']), error: z.string().trim().min(1).max(200) }),
  describe: (i) => `Ticket centre (${i.center}) could not be read`,
  handle: async (ctx, i) => {
    await saveSyncState(ctx.tx, i.center, { failedAt: ctx.now, error: i.error });
    return {
      result: { center: i.center },
      audit: {
        objectType: 'platform_ticket_sync',
        objectId: i.center,
        clientId: null,
        before: null,
        after: { error: i.error },
      },
    };
  },
});
