// lifecycle.stockCheck.read — R44 (D-59): plan minus store stock minus the installer's free stock, 10 working days ahead.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import {
  aStaffActor,
  createFakeClock,
  createTestDatabase,
  runAsOwner,
  type TestDatabase,
} from '@ocs/testing';
import { addWorkingDays } from '../../calendar/index.ts';
import { createJob, recordStock, setJobStatus } from '../../installers/index.ts';
import { Forbidden, openTestKernel, systemActor, type TestKernel } from '../../kernel/index.ts';
import { createClient, createPartner, createSite } from '../../org/index.ts';
import { stockCheck } from '../queries/stock-check.ts';

const pm = aStaffActor({ roles: ['pm'] });
const system = systemActor('stock-check');
const clock = createFakeClock(new Date('2026-12-07T09:00:00Z')); // a Monday
const D10 = addWorkingDays('2026-12-07', 10, 'GB');
const D11 = addWorkingDays('2026-12-07', 11, 'GB');
let testDb: TestDatabase;
let t: TestKernel;
let partnerId: string;
let clientId: string;
const ids = { first: '', second: '', far: '' };

const sql = (text: string, values: unknown[]) => runAsOwner(testDb.url, text, values);
/** A confirmed shipment to a store with one device per model given. */
async function ship(siteId: string, models: string[], purpose = 'installation', sn: string | null = null) {
  const id = randomUUID();
  await sql(
    `INSERT INTO shipment (id, client_id, country_code, carrier, awb, declared_amount, declared_currency, consignee, status, purpose, proposed_by, proposed_via, confirmed_by, confirmed_at)
     VALUES ($1, $2, 'GB', 'DHL', $3, 1, 'EUR', 'Store', 'in_transit', $4, $5, 'web', $5, now())`,
    [id, clientId, `AWB-${id.slice(0, 8)}`, purpose, pm.id],
  );
  for (const model of models)
    await sql(
      `INSERT INTO shipment_item (id, client_id, shipment_id, site_id, sn, model) VALUES ($1, $2, $3, $4, $5, $6)`,
      [randomUUID(), clientId, id, siteId, sn, model],
    );
}

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  t = await openTestKernel(testDb.url, { clock: clock.now });
  t.grant(pm, createClient.permission, createSite.permission, createPartner.permission);
  t.grant(pm, createJob.permission, setJobStatus.permission, recordStock.permission);
  t.grant(system, stockCheck.permission);
  const client = { shortCode: 'CLIENTA', name: 'Client A' };
  ({ id: clientId } = await t.kernel.execute(createClient, pm, client, 'test'));
  const partner = { realName: 'Installer One', countryCode: 'GB' };
  ({ id: partnerId } = await t.kernel.execute(createPartner, pm, partner, 'test'));
  const place = { clientId, countryCode: 'GB', cityCode: 'LON', cityName: 'London', standard: 'S' };
  for (const [name, date] of [
    ['first', '2026-12-16'],
    ['second', D10],
    ['far', D11],
  ] as const) {
    ({ id: ids[name] } = await t.kernel.execute(createSite, pm, { ...place, name }, 'test'));
    await sql(`UPDATE site SET planned_installation_date = $1 WHERE id = $2`, [date, ids[name]]);
    await sql(
      `INSERT INTO site_proposal (id, client_id, site_id, version, items, proposal_ref, created_by)
       VALUES ($1, $2, $3, 1, $4::jsonb, 'PROP-1', $5)`,
      [randomUUID(), clientId, ids[name], JSON.stringify([{ code: 'G6-W', count: 3 }]), pm.id],
    );
    const job = { siteId: ids[name], partnerId, scope: 'full', sensorCount: 3, sowVersion: 'v1' };
    await t.kernel.execute(createJob, pm, job, 'test');
  }
});
afterAll(async () => {
  await t.close();
  await testDb.drop();
});

const short = async () =>
  Object.fromEntries((await t.kernel.read(stockCheck, system, {})).map((r) => [r.siteId, r.short]));
const stock = (kind: string, quantity: number, more: object = {}) =>
  t.kernel.execute(recordStock, pm, { partnerId, itemCode: 'G6-W', kind, quantity, ...more }, 'test');
const missing = (n: number) => [{ itemCode: 'G6-W', short: n }];

it('nothing anywhere: short of the whole plan at D−10, silent at D−11', async () => {
  expect(await short()).toEqual({ [ids.first]: missing(3), [ids.second]: missing(3), [ids.far]: [] });
});

it('what is on its way to the store counts; spares and goods taken away again do not', async () => {
  await ship(ids.first, ['G6', 'G6-W']);
  await ship(ids.first, ['G6-W'], 'spares');
  await ship(ids.first, ['G6-W'], 'installation', 'SN-0001');
  await sql(
    `INSERT INTO device_movement (id, sn, purpose, recorded_by, recorded_via) VALUES ($1, 'sn-0001', 'return', $2, 'web')`,
    [randomUUID(), pm.id],
  );
  expect((await short())[ids.first]).toEqual(missing(1));
});

it('the installer’s stock serves the earlier installation first; used goods still cover their store', async () => {
  await stock('in_transit', 2);
  expect(await short()).toMatchObject({ [ids.first]: [], [ids.second]: missing(2) });
  await stock('received', 2);
  await stock('used', 2, { siteId: ids.second });
  expect(await short()).toMatchObject({ [ids.first]: missing(1), [ids.second]: missing(1) });
});

it('is for the system only', async () => {
  await expect(t.kernel.read(stockCheck, pm, {})).rejects.toBeInstanceOf(Forbidden);
});
