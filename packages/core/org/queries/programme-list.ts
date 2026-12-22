// org.programme.list — E1 AC1, SOP-DEL-02 §3: the programmes a client runs, for placing a new store in one. Empty for most
// clients: the level exists "only when the client runs separate programmes".
import { z } from 'zod';
import { defineQuery } from '../../kernel/index.ts';
import { orgPermissions } from '../permissions.ts';
import { programmesOf } from '../repository.ts';

export const programmeList = defineQuery({
  name: 'org.programme.list',
  permission: orgPermissions.programmeList,
  input: z.object({ clientId: z.uuid() }),
  handle: (ctx, i) => programmesOf(ctx.tx, i.clientId),
});
