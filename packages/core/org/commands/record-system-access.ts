// org.systemAccess.record / extend / revoke — I6 (D-58): who of us holds which role in which client system, from when and
// until when. Never a password or a token (SOP-DEL-04 §4): a note that looks like one is refused. A role is given back,
// never deleted.
import { z } from 'zod';
import { Conflict, defineCommand, NotFound, RuleViolation, ValidationFailed } from '../../kernel/index.ts';
import { orgPermissions } from '../permissions.ts';
import {
  activeStaffMember,
  heldAccess,
  insertSystemAccess,
  lockActiveClient,
  lockSystemAccess,
  updateSystemAccess,
} from '../repository.ts';

const SECRET = /pass(word|wd|code)|\bpwd\b|\btoken\b|\bapi.?key\b|secret|密码|口令|contraseña/i;
const audited = (row: { id: string; clientId: string }, before: object | null, after: object) => ({
  objectType: 'system_access',
  objectId: row.id,
  clientId: row.clientId,
  before,
  after,
});
const text = z.string().trim().min(1).max(200);

export const recordSystemAccess = defineCommand({
  name: 'org.systemAccess.record',
  permission: orgPermissions.recordSystemAccess,
  input: z.object({
    clientId: z.uuid(),
    /** The client's system, e.g. "Client portal". */
    system: text,
    role: text,
    holderId: z.uuid(),
    grantedOn: z.iso.date(),
    expiresOn: z.iso.date().optional(),
    /** Never a password, token or link that signs somebody in. */
    note: z.string().trim().min(1).max(500).optional(),
  }),
  describe: (i) => `Record a role in a client system: ${i.system}, ${i.role}`,
  handle: async (ctx, i) => {
    for (const path of ['system', 'role', 'note'] as const)
      if (SECRET.test(i[path] ?? ''))
        throw new ValidationFailed([{ path, message: 'no passwords or tokens here (SOP-DEL-04 §4)' }]);
    if (i.expiresOn && i.expiresOn < i.grantedOn)
      throw new ValidationFailed([{ path: 'expiresOn', message: 'not before it was granted' }]);
    // The lock also keeps two people from recording the same role at once.
    if (!(await lockActiveClient(ctx.tx, i.clientId))) throw new NotFound('client', i.clientId);
    if (!(await activeStaffMember(ctx.tx, i.holderId))) throw new NotFound('staff member', i.holderId);
    if (await heldAccess(ctx.tx, i)) throw new Conflict('this person already holds this role; extend it');
    const row = {
      id: ctx.newId(),
      clientId: i.clientId,
      system: i.system,
      role: i.role,
      holderId: i.holderId,
      grantedOn: i.grantedOn,
      expiresOn: i.expiresOn ?? null,
      note: i.note ?? null,
      recordedBy: ctx.actor.id,
      createdAt: ctx.now,
    };
    await insertSystemAccess(ctx.tx, row);
    ctx.emit('org.systemAccess.recorded', { accessId: row.id, holderId: row.holderId }, row.clientId);
    return {
      result: { id: row.id },
      audit: audited(row, null, row),
    };
  },
});

/** The role in force, or the reason it cannot change. */
async function held(tx: Parameters<typeof lockSystemAccess>[0], id: string) {
  const row = await lockSystemAccess(tx, id);
  if (!row) throw new NotFound('system_access', id);
  if (row.revokedOn !== null) throw new RuleViolation('D-58 I6', 'this role was already given back');
  return row;
}

export const extendSystemAccess = defineCommand({
  name: 'org.systemAccess.extend',
  permission: orgPermissions.extendSystemAccess,
  input: z.object({ accessId: z.uuid(), expiresOn: z.iso.date() }),
  describe: (i) => `Extend role ${i.accessId} until ${i.expiresOn}`,
  handle: async (ctx, i) => {
    const row = await held(ctx.tx, i.accessId);
    if (i.expiresOn <= (row.expiresOn ?? row.grantedOn))
      throw new ValidationFailed([{ path: 'expiresOn', message: 'later than it is now' }]);
    await updateSystemAccess(ctx.tx, row.id, { expiresOn: i.expiresOn });
    ctx.emit('org.systemAccess.extended', { accessId: row.id, expiresOn: i.expiresOn }, row.clientId);
    return {
      result: { id: row.id, expiresOn: i.expiresOn },
      audit: audited(row, { expiresOn: row.expiresOn }, { expiresOn: i.expiresOn }),
    };
  },
});

export const revokeSystemAccess = defineCommand({
  name: 'org.systemAccess.revoke',
  permission: orgPermissions.revokeSystemAccess,
  input: z.object({ accessId: z.uuid(), revokedOn: z.iso.date() }),
  describe: (i) => `Record that role ${i.accessId} was given back on ${i.revokedOn}`,
  handle: async (ctx, i) => {
    const row = await held(ctx.tx, i.accessId);
    if (i.revokedOn < row.grantedOn || i.revokedOn > ctx.now.toISOString().slice(0, 10))
      throw new ValidationFailed([{ path: 'revokedOn', message: 'between the grant and today' }]);
    await updateSystemAccess(ctx.tx, row.id, { revokedOn: i.revokedOn });
    ctx.emit('org.systemAccess.revoked', { accessId: row.id }, row.clientId);
    return {
      result: { id: row.id },
      audit: audited(row, { revokedOn: null }, { revokedOn: i.revokedOn }),
    };
  },
});
