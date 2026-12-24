// Firewall lists (I10, D-87): saved whole per platform and region, chosen per client and country, shown for one store.
// Documentation addresses only (RFC 5737).
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { aStaffActor, createTestDatabase, type TestDatabase } from '@ocs/testing';
import { Forbidden, openTestKernel, ValidationFailed, type TestKernel } from '../../kernel/index.ts';
import { siteSheet } from '../../installers/index.ts';
import { createClient, createSite } from '../../org/index.ts';
import * as devices from '../index.ts';

const admin = aStaffActor({ roles: ['admin'] });
let testDb: TestDatabase;
let t: TestKernel;
let clientId: string;
let siteId: string;

const data = { purpose: 'data' as const, hosts: ['Data.example.com'], ip: '192.0.2.10', ports: [443] };
const control = {
  purpose: 'control' as const,
  hosts: ['control.example.com'],
  ip: '192.0.2.20',
  ports: [1883, 443],
};
const save = (lines: object[], region = 'Region 1', actor = admin) =>
  t.kernel.execute(devices.saveNetwork, actor, { platform: 'store', region, lines }, 'test');
const choose = (region: string) =>
  t.kernel.execute(
    devices.setClientNetwork,
    admin,
    { clientId, countryCode: 'ES', platform: 'store', region },
    'test',
  );
const firewall = async () => (await t.kernel.read(siteSheet, admin, { siteId })).firewall;

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  t = await openTestKernel(testDb.url);
  t.grant(admin, createClient.permission, createSite.permission, siteSheet.permission);
  t.grant(admin, devices.saveNetwork.permission, devices.setClientNetwork.permission);
  t.grant(admin, devices.network.permission);
  const input = { shortCode: 'CLIENTA', name: 'Client A' };
  ({ id: clientId } = await t.kernel.execute(createClient, admin, input, 'test'));
  const place = { countryCode: 'ES', cityCode: 'MAD', cityName: 'Madrid', name: 'Store', standard: 'S' };
  ({ id: siteId } = await t.kernel.execute(createSite, admin, { clientId, ...place }, 'test'));
});

afterAll(async () => {
  await t.close();
  await testDb.drop();
});

it('refuses the plain HTTP upload ports, an address with a path, a line twice, and an AI agent', async () => {
  for (const lines of [
    [{ ...data, ports: [443, 60808] }],
    [{ ...data, hosts: ['https://data.example.com/upload'] }],
    [data, data],
    [],
  ])
    await expect(save(lines)).rejects.toBeInstanceOf(ValidationFailed);
  await expect(save([data], 'Region 1', { ...admin, via: 'mcp:test-agent' })).rejects.toBeInstanceOf(
    Forbidden,
  );
});

it('the page of a store shows only the list its client uses in that country', async () => {
  await save([data, control]);
  await save([{ ...data, ip: '192.0.2.99' }], 'Region 2');
  expect(await firewall()).toBeNull();
  await expect(choose('Region 9')).rejects.toBeInstanceOf(ValidationFailed);
  await choose('region 1');
  expect(await firewall()).toEqual([
    { ...control, ports: [443, 1883], note: null },
    { ...data, hosts: ['data.example.com'], note: null },
  ]);
});

it('a list saved again replaces the one in force', async () => {
  expect(await save([{ ...data, note: 'New address' }])).toEqual({ saved: 1, replaced: 2 });
  expect(await firewall()).toHaveLength(1);
  await choose('Region 2');
  const now = await t.kernel.read(devices.network, admin, {});
  expect(now.lists.map((l) => [l.region, l.lines.length])).toEqual([
    ['Region 1', 1],
    ['Region 2', 1],
  ]);
  expect(now.clients).toEqual([{ clientId, countryCode: 'ES', platform: 'store', region: 'Region 2' }]);
});
