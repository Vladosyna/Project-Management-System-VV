// identity.user.assignRoles — an admin sets the staff roles of a user (Vlad, 8 Dec: the admin may also change their
// own). Added roles are granted, removed ones revoked (revoked_at), never deleted. External users (client, partner)
// get their roles with the client portal (V1.1), not here. The last active admin cannot lose the role.
import { z } from 'zod';
import { staffRoles } from '@ocs/contracts';
import { Conflict, defineCommand, NotFound, ValidationFailed } from '../../kernel/index.ts';
import { identityPermissions } from '../permissions.ts';
import { activeRoles, countActiveRole, findUser, grantRoles, revokeRoles } from '../repository.ts';

export const assignRoles = defineCommand({
  name: 'identity.user.assignRoles',
  permission: identityPermissions.assignRoles,
  input: z.object({ userId: z.uuid(), roles: z.array(z.enum(staffRoles)).min(1) }),
  describe: (i) => `Set roles of user ${i.userId}: ${i.roles.join(', ')}`,
  handle: async (ctx, i) => {
    const user = await findUser(ctx.tx, i.userId);
    if (!user) throw new NotFound('user', i.userId);
    if (user.kind !== 'staff' || user.archivedAt) {
      throw new ValidationFailed([{ path: 'userId', message: 'Only active staff users get roles here' }]);
    }
    const before = await activeRoles(ctx.tx, i.userId);
    const after = [...new Set(i.roles)].sort();
    const added = after.filter((r) => !before.includes(r));
    const removed = before.filter((r) => !(after as string[]).includes(r));
    if (removed.includes('admin') && (await countActiveRole(ctx.tx, 'admin')) <= 1) {
      throw new Conflict('OCS needs at least one admin');
    }
    await revokeRoles(ctx.tx, i.userId, removed, ctx.now);
    await grantRoles(
      ctx.tx,
      added.map((role) => ({
        id: ctx.newId(),
        userId: i.userId,
        role,
        grantedBy: ctx.actor.id,
        grantedAt: ctx.now,
      })),
    );
    return {
      result: { userId: i.userId, roles: after },
      audit: {
        objectType: 'user',
        objectId: i.userId,
        clientId: null,
        before: { roles: before },
        after: { roles: after },
      },
    };
  },
});
