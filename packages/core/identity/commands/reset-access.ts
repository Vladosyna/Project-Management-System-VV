// identity.user.resetAccess — an admin issues a one-time link for a staff user, or a person of an installer (D-83), who cannot sign in (Vlad, 8 Dec: no
// self-service reset; D-73: OCS e-mails the link when mail is set up). The link is an invitation with no roles for the existing account: accepting
// it sets a new password, removes the MFA factor and ends all sessions; the roles stay as they are.
import { z } from 'zod';
import { Conflict, defineCommand, Forbidden, NotFound, ValidationFailed } from '../../kernel/index.ts';
import { newInvitationToken } from '../invitation-token.ts';
import { identityPermissions } from '../permissions.ts';
import { findOpenInvitationForEmail, findUser, insertInvitation } from '../repository.ts';
import { invitationPolicy } from '../rules/invitation.config.ts';

export const resetAccess = defineCommand({
  name: 'identity.user.resetAccess',
  permission: identityPermissions.resetAccess,
  input: z.object({ userId: z.uuid() }),
  describe: (i) => `Issue an access reset link for user ${i.userId}`,
  handle: async (ctx, i) => {
    const user = await findUser(ctx.tx, i.userId);
    if (!user) throw new NotFound('user', i.userId);
    if (user.kind === 'partner' && ctx.actor.via !== undefined)
      throw new Forbidden('identity.user.resetAccess of an installer (a person, not an AI agent)');
    if ((user.kind !== 'staff' && user.kind !== 'partner') || user.archivedAt) {
      throw new ValidationFailed([
        {
          path: 'userId',
          message: 'Only active users of Vionvision or of an installer get a reset link here',
        },
      ]);
    }
    if (user.id === ctx.actor.id) {
      throw new ValidationFailed([{ path: 'userId', message: 'Another admin resets your access' }]);
    }
    if (await findOpenInvitationForEmail(ctx.tx, user.email)) {
      throw new Conflict(`${user.email} already has an open link`);
    }
    const { token, tokenHash } = newInvitationToken();
    const id = ctx.newId();
    const expiresAt = new Date(ctx.now.getTime() + invitationPolicy.validDays * 86_400_000);
    await insertInvitation(ctx.tx, {
      id,
      email: user.email.toLowerCase(),
      kind: user.kind,
      roles: [],
      tokenHash,
      invitedBy: ctx.actor.id,
      createdAt: ctx.now,
      expiresAt,
    });
    ctx.emit('identity.access.resetIssued', { invitationId: id, userId: user.id });
    return {
      // Like an invitation token: returned once, to the admin, never stored or audited.
      result: { invitationId: id, token, expiresAt, email: user.email },
      audit: {
        objectType: 'user',
        objectId: user.id,
        clientId: null,
        before: null,
        after: { resetLink: id, expiresAt },
      },
    };
  },
});
