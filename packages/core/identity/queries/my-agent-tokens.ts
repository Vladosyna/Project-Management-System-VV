// identity.agentToken.read — D-61: the person's own personal agent tokens, newest first. Never the token or hash.
import { z } from 'zod';
import { defineQuery } from '../../kernel/index.ts';
import { identityPermissions } from '../permissions.ts';
import { listAgentTokens } from '../repository.ts';

export const myAgentTokens = defineQuery({
  name: 'identity.agentToken.read',
  permission: identityPermissions.readAgentTokens,
  input: z.object({}),
  handle: async (ctx) =>
    (await listAgentTokens(ctx.tx, ctx.actor.id)).map((t) => ({
      id: t.id,
      name: t.name,
      hint: t.hint,
      createdAt: t.createdAt,
      expiresAt: t.expiresAt,
      revokedAt: t.revokedAt,
      lastUsedAt: t.lastUsedAt,
      active: !t.revokedAt && t.expiresAt > ctx.now,
    })),
});
