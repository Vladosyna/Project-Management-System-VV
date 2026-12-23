// org.systemAccess.read — I6 (D-58): the register of our roles in the clients' systems, what needs somebody first. The
// hourly alert run (R45) reads the same list. Staff and the system only.
import { z } from 'zod';
import { defineQuery } from '../../kernel/index.ts';
import { orgPermissions } from '../permissions.ts';
import { listSystemAccess } from '../repository.ts';
import { accessState } from '../rules/access-expiry.ts';

const ORDER = { holder_left: 0, expired: 1, expiring: 2, held: 3, revoked: 4 } as const;

export const systemAccessList = defineQuery({
  name: 'org.systemAccess.read',
  permission: orgPermissions.systemAccessList,
  input: z.object({ clientId: z.uuid().optional() }),
  handle: async (ctx, i) => {
    const today = ctx.now.toISOString().slice(0, 10);
    return (await listSystemAccess(ctx.tx, i.clientId))
      .map((r) => ({ ...r, state: accessState({ ...r, today }) }))
      .sort(
        (a, b) =>
          ORDER[a.state] - ORDER[b.state] ||
          (a.expiresOn ?? '9').localeCompare(b.expiresOn ?? '9') ||
          a.system.localeCompare(b.system),
      );
  },
});
