// identity.agentToken.revoke — D-61: the person revokes one of their own personal agent tokens; it stops working at
// the next call. The row stays as history (never delete). RLS hides other people's tokens, so theirs are "not found".
import { z } from 'zod';
import { Conflict, defineCommand, NotFound } from '../../kernel/index.ts';
import { identityPermissions } from '../permissions.ts';
import { findAgentToken, markAgentTokenRevoked } from '../repository.ts';

export const revokeAgentToken = defineCommand({
  name: 'identity.agentToken.revoke',
  permission: identityPermissions.revokeAgentToken,
  input: z.object({ id: z.uuid() }),
  describe: (i) => `Revoke agent token ${i.id}`,
  handle: async (ctx, i) => {
    const row = await findAgentToken(ctx.tx, i.id);
    if (row?.userId !== ctx.actor.id) throw new NotFound('agent_token', i.id);
    if (row.revokedAt) throw new Conflict('This token is already revoked');
    await markAgentTokenRevoked(ctx.tx, i.id, ctx.now);
    return {
      result: { id: i.id, revokedAt: ctx.now },
      audit: {
        objectType: 'agent_token',
        objectId: i.id,
        clientId: null,
        before: { name: row.name, revokedAt: null },
        after: { name: row.name, revokedAt: ctx.now },
      },
    };
  },
});
