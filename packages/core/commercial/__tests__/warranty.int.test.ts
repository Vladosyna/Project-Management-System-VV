// commercial.warranty — D-107 (SOP-DEL-01 A5): terms per client or country, from the recorded step. Invented data only.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { aStaffActor, countRows, createTestDatabase, runAsOwner, type TestDatabase } from '@ocs/testing';
import {
  Conflict,
  Forbidden,
  NotFound,
  openTestKernel,
  ValidationFailed,
  type TestKernel,
} from '../../kernel/index.ts';
import { createClient, createSite } from '../../org/index.ts';
import { setWarranty } from '../commands/set-warranty.ts';
import { warranty } from '../queries/warranty.ts';

const pm = aStaffActor({ roles: ['pm'] });
let now = new Date('2027-01-02T09:00:00Z');
let testDb: TestDatabase;
let t: TestKernel;
let clientId: string;
let siteId: string;
const set = (more: Record<string, unknown> = {}, actor: typeof pm = pm) => {
  const terms = { clientId, countryCode: null, months: 24, startsAt: 'accepted', reference: 'Contract §9' };
  return t.kernel.execute(setWarranty, actor, { ...terms, ...more }, 'test');
};
const read = () => t.kernel.read(warranty, pm, { siteId });
const step = (name: string, on: string) =>
  runAsOwner(
    testDb.url,
    `INSERT INTO site_step (id, client_id, site_id, step, done_on, actor_id) VALUES ($1, $2, $3, $4, $5, $6)`,
    [randomUUID(), clientId, siteId, name, on, pm.id],
  );

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  t = await openTestKernel(testDb.url, { clock: () => now });
  for (const op of [createClient, createSite, setWarranty, warranty]) t.grant(pm, op.permission);
  const client = { shortCode: 'CLIENTA', name: 'Client A' };
  ({ id: clientId } = await t.kernel.execute(createClient, pm, client, 'test'));
  const place = { countryCode: 'ES', cityCode: 'MAD', cityName: 'Madrid', standard: 'S', name: 'Store 1' };
  ({ id: siteId } = await t.kernel.execute(createSite, pm, { clientId, ...place }, 'test'));
});
afterAll(async () => {
  await t.close();
  await testDb.drop();
});

it('refuses without the permission, from an AI agent, without a source or a client', async () => {
  await expect(set({}, aStaffActor())).rejects.toBeInstanceOf(Forbidden);
  await expect(set({}, { ...pm, via: 'mcp:test-agent' })).rejects.toBeInstanceOf(Forbidden);
  await expect(set({ reference: ' ' })).rejects.toBeInstanceOf(ValidationFailed);
  await expect(set({ clientId: randomUUID() })).rejects.toBeInstanceOf(NotFound);
  await expect(set({ months: null })).rejects.toBeInstanceOf(Conflict);
});

it('runs from the day of the step; the last day is still covered', async () => {
  expect(await read()).toMatchObject({ state: 'no_terms', terms: null, until: null });
  await set();
  await expect(set()).rejects.toBeInstanceOf(Conflict);
  await step('installed', '2025-01-03');
  expect(await read()).toMatchObject({ state: 'not_started', until: null, terms: { wholeClient: true } });
  await step('accepted', '2025-01-03');
  expect(await read()).toMatchObject({ state: 'running', from: '2025-01-03', until: '2027-01-02' });
  now = new Date('2027-01-03T09:00:00Z');
  expect(await read()).toMatchObject({ state: 'ended', until: '2027-01-02' });
});

it('from the delivery of the hardware: the last one by the installation day, never spares or a later parcel', async () => {
  const sent = async (awb: string, purpose: string, on: string) => {
    const id = randomUUID();
    await runAsOwner(
      testDb.url,
      `INSERT INTO shipment (id, client_id, country_code, carrier, awb, consignee, purpose, status, delivered_on, proposed_by, proposed_via, confirmed_by, confirmed_at)
       VALUES ($1, $2, 'ES', 'DHL', $3, 'Store 1', $4, 'delivered', $5, $6, 'web', $6, now())`,
      [id, clientId, awb, purpose, on, pm.id],
    );
    await runAsOwner(
      testDb.url,
      `INSERT INTO shipment_item (id, client_id, shipment_id, site_id, model) VALUES ($1, $2, $3, $4, 'G6')`,
      [randomUUID(), clientId, id, siteId],
    );
  };
  await set({ startsAt: 'delivered', months: 60 });
  expect(await read()).toMatchObject({ state: 'not_started', from: null });
  await sent('TEST-1', 'installation', '2024-12-10');
  await sent('TEST-2', 'installation', '2024-12-12');
  await sent('TEST-3', 'spares', '2025-01-02');
  await sent('TEST-4', 'installation', '2025-06-01');
  expect(await read()).toMatchObject({ state: 'running', from: '2024-12-12', until: '2029-12-11' });
  await set();
});

it('the terms of the country go first; taken away, those of the client hold again', async () => {
  await set({ countryCode: 'ES', months: 36, startsAt: 'installed' });
  await set({ countryCode: 'PT', months: 12 });
  expect(await read()).toMatchObject({
    state: 'running',
    until: '2028-01-02',
    terms: { months: 36, startsAt: 'installed', wholeClient: false },
  });
  await set({ countryCode: 'ES', months: null, reference: 'Entered by mistake' });
  expect(await read()).toMatchObject({ state: 'ended', terms: { months: 24, wholeClient: true } });
  expect(await countRows(testDb.url, 'warranty_term', [])).toBe(5);
});
