// identity.user.read — the users with their active roles and MFA state, for the admin screen. Never credentials.
import { z } from 'zod';
import { defineQuery } from '../../kernel/index.ts';
import { identityPermissions } from '../permissions.ts';
import { listUsers } from '../repository.ts';

export const userList = defineQuery({
  name: 'identity.user.read',
  permission: identityPermissions.readUsers,
  input: z.object({}),
  handle: async (ctx) =>
    (await listUsers(ctx.tx)).map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      kind: u.kind,
      roles: u.roles,
      archived: u.archivedAt !== null,
      mfaEnabled: u.twoFactorEnabled === true,
    })),
});
