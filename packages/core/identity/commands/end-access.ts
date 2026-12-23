// identity.user.endAccess / identity.user.restoreAccess — ADR-002 §5: an account is never deleted; archiving it ends
// access at once (sessions, sign-in, AI agents and personal tokens: no actor resolves). The roles stay on record, so a
// restored person has them again. An open reset link stops working. An admin in person only, never for oneself, and OCS
// keeps one admin. What the person owned is handed over with work.leaver.flag and work.owner.transfer (E13 AC3).
import { z } from 'zod';
import { Conflict, defineCommand, Forbidden, NotFound, ValidationFailed } from '../../kernel/index.ts';
import { identityPermissions } from '../permissions.ts';
import {
  activeRoles,
  countActiveRole,
  findOpenInvitationForEmail,
  findUser,
  revokeInvitation,
  setUserArchived,
} from '../repository.ts';

export const endAccess = defineCommand({
  name: 'identity.user.endAccess',
  permission: identityPermissions.endAccess,
  input: z.object({ userId: z.uuid(), reason: z.string().trim().min(1).max(500) }),
  describe: (i) => `End the access of user ${i.userId}: ${i.reason}`,
  handle: async (ctx, i) => {
    if (ctx.actor.via !== undefined)
      throw new Forbidden('identity.user.endAccess (a person, not an AI agent)');
    const user = await findUser(ctx.tx, i.userId);
    if (!user) throw new NotFound('user', i.userId);
    if (user.id === ctx.actor.id)
      throw new ValidationFailed([{ path: 'userId', message: 'Another admin ends your access' }]);
    if (user.archivedAt) throw new Conflict('this access has already ended');
    const roles = await activeRoles(ctx.tx, user.id);
    if (roles.includes('admin') && (await countActiveRole(ctx.tx, 'admin')) <= 1)
      throw new Conflict('OCS needs at least one admin');
    const open = await findOpenInvitationForEmail(ctx.tx, user.email);
    if (open) await revokeInvitation(ctx.tx, open.id, ctx.now);
    await setUserArchived(ctx.tx, user.id, ctx.now);
    ctx.emit('identity.access.ended', { userId: user.id });
    return {
      result: { userId: user.id },
      audit: {
        objectType: 'user',
        objectId: user.id,
        clientId: null,
        before: { access: true, roles },
        after: { access: false, reason: i.reason },
      },
    };
  },
});

export const restoreAccess = defineCommand({
  name: 'identity.user.restoreAccess',
  permission: identityPermissions.restoreAccess,
  input: z.object({ userId: z.uuid(), reason: z.string().trim().min(1).max(500) }),
  describe: (i) => `Restore the access of user ${i.userId}: ${i.reason}`,
  handle: async (ctx, i) => {
    if (ctx.actor.via !== undefined)
      throw new Forbidden('identity.user.restoreAccess (a person, not an AI agent)');
    const user = await findUser(ctx.tx, i.userId);
    if (!user) throw new NotFound('user', i.userId);
    if (!user.archivedAt) throw new Conflict('this person has access');
    await setUserArchived(ctx.tx, user.id, null);
    ctx.emit('identity.access.restored', { userId: user.id });
    return {
      result: { userId: user.id },
      audit: {
        objectType: 'user',
        objectId: user.id,
        clientId: null,
        before: { access: false },
        after: { access: true, reason: i.reason, roles: await activeRoles(ctx.tx, user.id) },
      },
    };
  },
});
