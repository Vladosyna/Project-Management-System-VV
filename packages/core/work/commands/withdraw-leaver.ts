// work.leaver.withdraw — D-34 C8: a leaver flag set by mistake, or a person who stays after all: the flag is withdrawn,
// never deleted. What was already moved to the successor stays there. A person only.
import { z } from 'zod';
import { defineCommand, Forbidden, NotFound } from '../../kernel/index.ts';
import { workPermissions } from '../permissions.ts';
import { lockActiveLeaver, setLeaverWithdrawn } from '../repository.ts';

export const withdrawLeaver = defineCommand({
  name: 'work.leaver.withdraw',
  permission: workPermissions.withdrawLeaver,
  input: z.object({ userId: z.uuid() }),
  describe: (i) => `Withdraw the leaving flag of ${i.userId}`,
  handle: async (ctx, i) => {
    if (ctx.actor.via !== undefined) throw new Forbidden('work.leaver.withdraw (a person, not an AI agent)');
    const before = await lockActiveLeaver(ctx.tx, i.userId);
    if (!before) throw new NotFound('staff_leaver', i.userId);
    await setLeaverWithdrawn(ctx.tx, i.userId, ctx.now);
    ctx.emit('work.leaver.withdrawn', { userId: i.userId }, null);
    return {
      result: { userId: i.userId },
      audit: {
        objectType: 'staff_leaver',
        objectId: i.userId,
        clientId: null,
        before,
        after: { withdrawnAt: ctx.now },
      },
    };
  },
});
