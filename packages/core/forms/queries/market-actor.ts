// forms.marketSession.read — MI-5: the actor behind a market session, or null once the session, or its link, is closed.
// Runs as the system, on every request of the market's page.
import { z } from 'zod';
import type { Actor } from '@ocs/contracts';
import { defineQuery } from '../../kernel/index.ts';
import { hashSecret } from '../market-secret.ts';
import { formsPermissions } from '../permissions.ts';
import { marketSessionPerson } from '../repository.ts';

export const marketActor = defineQuery({
  name: 'forms.marketSession.read',
  permission: formsPermissions.marketActor,
  input: z.object({ session: z.string().min(20).max(200) }),
  handle: async (ctx, i): Promise<Actor | null> => {
    const id = await marketSessionPerson(ctx.tx, hashSecret(i.session), ctx.now);
    // No client ids: the database takes the scope from the link itself (0058).
    return id === undefined ? null : { id, kind: 'market', clientIds: [], roles: ['market'] };
  },
});
