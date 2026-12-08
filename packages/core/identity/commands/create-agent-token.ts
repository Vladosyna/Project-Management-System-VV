// identity.agentToken.create — D-61 tier C: a staff member creates a personal token for an AI agent that cannot
// sign in with OAuth. The token acts as the person (same permissions, same RLS). It leaves OCS only in this result,
// once; only its hash is stored and nothing about it is audited but name, hint and expiry.
import { z } from 'zod';
import { defineCommand, Forbidden } from '../../kernel/index.ts';
import { newAgentToken } from '../agent-token.ts';
import { identityPermissions } from '../permissions.ts';
import { insertAgentToken } from '../repository.ts';
import { agentTokenPolicy } from '../rules/agent-token.config.ts';

export const createAgentToken = defineCommand({
  name: 'identity.agentToken.create',
  permission: identityPermissions.createAgentToken,
  input: z.object({
    name: z.string().trim().min(1).max(100),
    days: z.int().min(1).max(agentTokenPolicy.maxDays).default(agentTokenPolicy.defaultDays),
  }),
  describe: (i) => `Create agent token "${i.name}" for ${String(i.days)} days`,
  handle: async (ctx, i) => {
    // A person creates tokens; an agent never mints more of them for itself.
    if (ctx.actor.via) throw new Forbidden(identityPermissions.createAgentToken);
    const { token, tokenHash, hint } = newAgentToken();
    const id = ctx.newId();
    const expiresAt = new Date(ctx.now.getTime() + i.days * 86_400_000);
    await insertAgentToken(ctx.tx, {
      id,
      userId: ctx.actor.id,
      name: i.name,
      tokenHash,
      hint,
      createdAt: ctx.now,
      expiresAt,
    });
    return {
      result: { id, name: i.name, token, hint, expiresAt },
      audit: {
        objectType: 'agent_token',
        objectId: id,
        clientId: null,
        before: null,
        after: { name: i.name, hint, expiresAt },
      },
    };
  },
});
