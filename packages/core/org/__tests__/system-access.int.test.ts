// org.systemAccess.* — I6 (D-58): the register of our roles in the clients' systems. Anonymised data only.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import {
  aStaffActor,
  createFakeClock,
  createTestDatabase,
  runAsOwner,
  type TestDatabase,
} from '@ocs/testing';
import { Conflict, Forbidden, NotFound, openTestKernel, type TestKernel } from '../../kernel/index.ts';
import { createClient } from '../commands/create-client.ts';
import {
  extendSystemAccess,
  recordSystemAccess,
  revokeSystemAccess,
} from '../commands/record-system-access.ts';
import { systemAccessList } from '../queries/system-access.ts';

const pm = aStaffActor({ roles: ['pm'] });
const clock = createFakeClock(new Date('2026-12-22T09:00:00Z'));
const holder = randomUUID();
const leaver = randomUUID();
let testDb: TestDatabase;
let t: TestKernel;
let clientId: string;

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  t = await openTestKernel(testDb.url, { clock: clock.now });
  t.grant(pm, createClient.permission, recordSystemAccess.permission, extendSystemAccess.permission);
  t.grant(pm, revokeSystemAccess.permission, systemAccessList.permission);
  const client = { shortCode: 'CLIENTA', name: 'Client A' };
  ({ id: clientId } = await t.kernel.execute(createClient, pm, client, 'test'));
  for (const [id, name] of [
    [holder, 'Person 01'],
    [leaver, 'Person 02'],
  ])
    await runAsOwner(
      testDb.url,
      `INSERT INTO auth."user" (id, name, email, kind) VALUES ($1, $2, $3, 'staff')`,
      [id, name, `${String(id)}@example.com`],
    );
});
afterAll(async () => {
  await t.close();
  await testDb.drop();
});

const record = (over: object = {}) => {
  const base = { clientId, system: 'Client portal', role: 'Admin', holderId: holder };
  return t.kernel.execute(recordSystemAccess, pm, { ...base, grantedOn: '2026-01-10', ...over }, 'test');
};
const list = () => t.kernel.read(systemAccessList, pm, {});

it('records a role, warns 7 days before its end, extends it and takes it back', async () => {
  const { id } = await record({ expiresOn: '2026-12-29' });
  expect(await list()).toMatchObject([
    { id, clientCode: 'CLIENTA', holder: 'Person 01', state: 'expiring', expiresOn: '2026-12-29' },
  ]);
  await expect(record({ system: 'client PORTAL' })).rejects.toBeInstanceOf(Conflict);
  const extend = (expiresOn: string) =>
    t.kernel.execute(extendSystemAccess, pm, { accessId: id, expiresOn }, 'test');
  await expect(extend('2026-12-29')).rejects.toMatchObject({ code: 'validation_failed' });
  await extend('2027-06-30');
  expect((await list())[0]?.state).toBe('held');
  const revoke = (revokedOn: string) =>
    t.kernel.execute(revokeSystemAccess, pm, { accessId: id, revokedOn }, 'test');
  await expect(revoke('2026-12-23')).rejects.toMatchObject({ code: 'validation_failed' });
  await revoke('2026-12-22');
  await expect(revoke('2026-12-22')).rejects.toThrow(/already given back/);
  expect((await list())[0]?.state).toBe('revoked');
  // Once given back it can be granted again.
  await record({ grantedOn: '2026-12-22' });
});

it('puts the roles of somebody who left first', async () => {
  await record({ holderId: leaver, role: 'Viewer' });
  await runAsOwner(testDb.url, `UPDATE auth."user" SET "archivedAt" = now() WHERE id = $1`, [leaver]);
  expect((await list())[0]).toMatchObject({ holder: 'Person 02', state: 'holder_left' });
  await expect(record({ holderId: leaver, role: 'Editor' })).rejects.toBeInstanceOf(NotFound);
});

it('never takes a password or token, and is closed without the permission', async () => {
  for (const note of ['password: hunter2', 'API key abc', '密码 123'])
    await expect(record({ role: 'Editor', note })).rejects.toMatchObject({ code: 'validation_failed' });
  await expect(t.kernel.read(systemAccessList, aStaffActor({ roles: ['sales'] }), {})).rejects.toBeInstanceOf(
    Forbidden,
  );
});
