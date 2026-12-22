// D-59: an installer's stock ledger — in transit, received, used for a store, adjusted; never below zero, never edited.
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { aStaffActor, createTestDatabase, type TestDatabase } from '@ocs/testing';
import { Forbidden, NotFound, openTestKernel, type TestKernel } from '../../kernel/index.ts';
import { createClient, createPartner, createSite } from '../../org/index.ts';
import { recordStock } from '../commands/record-stock.ts';
import { stock } from '../queries/stock.ts';

const pm = aStaffActor({ roles: ['pm'] });
let testDb: TestDatabase;
let t: TestKernel;
let partnerId: string;
let siteId: string;

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  t = await openTestKernel(testDb.url);
  t.grant(pm, createClient.permission, createSite.permission, createPartner.permission);
  t.grant(pm, recordStock.permission, stock.permission);
  const client = { shortCode: 'CLIENTA', name: 'Client A' };
  const { id: clientId } = await t.kernel.execute(createClient, pm, client, 'test');
  const place = { countryCode: 'GB', cityCode: 'LON', cityName: 'London', standard: 'S', name: 'Store 1' };
  ({ id: siteId } = await t.kernel.execute(createSite, pm, { ...place, clientId }, 'test'));
  const partner = { realName: 'Installer One', countryCode: 'GB' };
  ({ id: partnerId } = await t.kernel.execute(createPartner, pm, partner, 'test'));
});
afterAll(async () => {
  await t.close();
  await testDb.drop();
});

const record = (kind: string, quantity: number, more: object = {}) =>
  t.kernel.execute(recordStock, pm, { partnerId, itemCode: 'G6-W', kind, quantity, ...more }, 'test');

it('goods on their way arrive, are used for a store and counted again', async () => {
  expect(await record('in_transit', 10)).toMatchObject({ onHand: 0, inTransit: 10 });
  expect(await record('received', 8)).toMatchObject({ onHand: 8, inTransit: 2 });
  expect(await record('used', 5, { siteId })).toMatchObject({ onHand: 3, inTransit: 2 });
  expect(await record('adjusted', -1, { reason: 'One was broken' })).toMatchObject({ onHand: 2 });
  // More arrives than was announced: nothing on its way goes below zero.
  expect(await record('received', 4)).toMatchObject({ onHand: 6, inTransit: 0 });
  const read = await t.kernel.read(stock, pm, {});
  expect(read.balances).toEqual([
    { partnerId, partner: 'Installer One', itemCode: 'G6-W', onHand: 6, inTransit: 0 },
  ]);
  expect(read.recent).toHaveLength(7);
  expect(read.recent.find((e) => e.kind === 'used')).toMatchObject({ quantity: -5, recordedBy: pm.id });
});

it('refuses more than is on hand, a missing reason or store, an unknown installer or item', async () => {
  await expect(record('used', 7, { siteId })).rejects.toThrow(/only 6 × G6-W on hand/);
  await expect(record('adjusted', -7, { reason: 'Counted again' })).rejects.toThrow(/on hand/);
  await expect(record('adjusted', 1)).rejects.toMatchObject({ code: 'validation_failed' });
  await expect(record('used', 1)).rejects.toMatchObject({ code: 'validation_failed' });
  await expect(record('received', -1)).rejects.toMatchObject({ code: 'validation_failed' });
  await expect(record('received', 1, { itemCode: 'NOPE' })).rejects.toMatchObject({
    code: 'validation_failed',
  });
  await expect(record('received', 1, { partnerId: siteId })).rejects.toBeInstanceOf(NotFound);
});

it('two people cannot use the same goods', async () => {
  const both = await Promise.allSettled([record('used', 4, { siteId }), record('used', 4, { siteId })]);
  expect(both.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
});

it('is closed without the permission', async () => {
  await expect(t.kernel.read(stock, aStaffActor({ roles: ['sales'] }), {})).rejects.toBeInstanceOf(Forbidden);
});
