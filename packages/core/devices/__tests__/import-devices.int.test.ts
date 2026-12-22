// E4 AC2 — a device list: dry run, import, the same list again. Anonymised data only.
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { aStaffActor, createTestDatabase, type TestDatabase } from '@ocs/testing';
import { Forbidden, openTestKernel, type TestKernel } from '../../kernel/index.ts';
import { createClient, createSite } from '../../org/index.ts';
import { checkDeviceImport, importDevices, registerDevice, siteDevices } from '../index.ts';

const pm = aStaffActor({ roles: ['pm'] });
let testDb: TestDatabase;
let t: TestKernel;
const stores: string[] = [];

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  t = await openTestKernel(testDb.url);
  for (const c of [createClient, createSite, registerDevice, importDevices, checkDeviceImport, siteDevices])
    t.grant(pm, c.permission);
  const { id: clientId } = await t.kernel.execute(
    createClient,
    pm,
    { shortCode: 'CLIENTA', name: 'Client A' },
    'test',
  );
  for (const name of ['Store 1', 'Store 2']) {
    const place = { countryCode: 'ES', cityCode: 'MAD', cityName: 'Madrid', standard: 'S' as const };
    stores.push((await t.kernel.execute(createSite, pm, { clientId, name, ...place }, 'test')).id);
  }
  const [here, there] = stores as [string, string];
  await t.kernel.execute(registerDevice, pm, { siteId: here, sn: 'SN-1', model: 'Model A' }, 'test');
  await t.kernel.execute(registerDevice, pm, { siteId: there, sn: 'SN-9', model: 'Model A' }, 'test');
});

afterAll(async () => {
  await t.close();
  await testDb.drop();
});

const rows = [
  { sn: 'sn-1', mac: 'aabb.ccdd.ee01', switchPort: '4' },
  { sn: 'SN-2', model: 'Model B', ip: '10.0.0.2', status: 'installed' as const },
  { sn: 'SN-9', model: 'Model A' },
  { sn: 'SN-3' },
  { sn: 'SN-4', model: 'Model A', mac: 'no' },
  { sn: 'SN-2', model: 'Model B' },
];

it('the dry run says what each row does and changes nothing; the import does the same, once', async () => {
  const siteId = stores[0] ?? '';
  const check = () => t.kernel.read(checkDeviceImport, pm, { siteId, rows });
  const planned = await check();
  expect(planned.map((p) => p.outcome)).toEqual([
    'changed',
    'new',
    'refused',
    'refused',
    'refused',
    'refused',
  ]);
  expect(planned[0]?.changes).toEqual([
    { field: 'mac', from: null, to: 'AA:BB:CC:DD:EE:01' },
    { field: 'switchPort', from: null, to: '4' },
  ]);
  expect(planned.slice(2).map((p) => p.reason)).toEqual([
    expect.stringContaining('registered on CLIENTA-ES-MAD-002'),
    'a new device needs its model',
    '"no" is not a MAC address',
    'twice in this list',
  ]);
  expect(await t.kernel.read(siteDevices, pm, { siteId })).toHaveLength(1);

  const input = { siteId, rows, source: 'Packing list 0001' };
  expect(await t.kernel.execute(importDevices, pm, input, 'test')).toMatchObject({ added: 1, changed: 1 });
  expect(await t.kernel.read(siteDevices, pm, { siteId })).toHaveLength(2);
  expect((await check()).slice(0, 2).map((p) => p.outcome)).toEqual(['unchanged', 'unchanged']);
  expect(await t.kernel.execute(importDevices, pm, input, 'test')).toMatchObject({
    added: 0,
    changed: 0,
    unchanged: 2,
  });
});

it('a person imports, not an AI agent', async () => {
  const agent = { ...pm, via: { agent: 'Agent 01', tokenId: 'token' } } as unknown as typeof pm;
  const input = { siteId: stores[0] ?? '', rows, source: 'Packing list 0001' };
  await expect(t.kernel.execute(importDevices, agent, input, 'mcp')).rejects.toBeInstanceOf(Forbidden);
});
