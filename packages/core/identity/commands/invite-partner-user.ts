// identity.partnerUser.invite — PC AC1 (D-10, D-83): a person of an installer company gets an own account, tied to the company.
// Password or passkey and a second factor as for staff. A person only, never an AI agent. The API issues no such invitation
// while external access is closed (core/permissions EXTERNAL_ACCESS_ENABLED).
import { z } from 'zod';
import { Conflict, defineCommand, Forbidden, NotFound } from '../../kernel/index.ts';
import { newInvitationToken } from '../invitation-token.ts';
import { identityPermissions } from '../permissions.ts';
import {
  findOpenInvitationForEmail,
  findUserByEmail,
  insertInvitation,
  isActivePartner,
} from '../repository.ts';
import { invitationPolicy } from '../rules/invitation.config.ts';

export const invitePartnerUser = defineCommand({
  name: 'identity.partnerUser.invite',
  permission: identityPermissions.invitePartnerUser,
  input: z.object({ partnerId: z.uuid(), email: z.email().max(254) }),
  describe: (i) => `Invite ${i.email} of installer ${i.partnerId}`,
  handle: async (ctx, i) => {
    if (ctx.actor.via !== undefined)
      throw new Forbidden('identity.partnerUser.invite (a person, not an AI agent)');
    if (!(await isActivePartner(ctx.tx, i.partnerId))) throw new NotFound('partner', i.partnerId);
    const email = i.email.toLowerCase();
    if (await findUserByEmail(ctx.tx, email)) throw new Conflict(`A user with ${email} already exists`);
    if (await findOpenInvitationForEmail(ctx.tx, email))
      throw new Conflict(`${email} already has an open invitation`);
    const { token, tokenHash } = newInvitationToken();
    const id = ctx.newId();
    const expiresAt = new Date(ctx.now.getTime() + invitationPolicy.validDays * 86_400_000);
    const row = {
      id,
      email,
      kind: 'partner' as const,
      roles: ['partner'],
      partnerId: i.partnerId,
      expiresAt,
    };
    await insertInvitation(ctx.tx, { ...row, tokenHash, invitedBy: ctx.actor.id, createdAt: ctx.now });
    ctx.emit('identity.invitation.created', { invitationId: id });
    return {
      // The token leaves OCS only here, once, as for staff. It is never stored or audited.
      result: { invitationId: id, token, expiresAt },
      audit: { objectType: 'invitation', objectId: id, clientId: null, before: null, after: row },
    };
  },
});
