// Shipments (E14, D-34 N3): AC2 automatic tracking (idempotent, never back in time), AC3 R2/R28 flags for the
// alert run. Anonymised data only (Client A).
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { aStaffActor, createTestDatabase, type TestDatabase } from '@ocs/testing';
import { NotFound, openTestKernel, systemActor, type TestKernel } from '../../kernel/index.ts';
import { createClient, createSite } from '../../org/index.ts';
import { confirmArrival } from '../commands/confirm-arrival.ts';
import { confirmShipment } from '../commands/confirm-shipment.ts';
import { proposeShipment } from '../commands/propose-shipment.ts';
import { recordTracking } from '../commands/record-tracking.ts';
import { alerts } from '../queries/alerts.ts';
import { tracked } from '../queries/tracked.ts';

const pm = aStaffActor({ roles: ['pm'] });
const system = systemActor('test');
let now = new Date('2026-11-28T10:00:00Z');
let testDb: TestDatabase;
let t: TestKernel;
let siteA: string;
const base = { carrier: 'DHL', countryCode: 'GB', consignee: 'Store manager, Mall A' };
const value = { amount: '1500.00', currency: 'EUR' };
const propose = (input: Record<string, unknown>, actor = pm) =>
  t.kernel.execute(
    proposeShipment,
    actor,
    { ...base, items: [{ siteId: siteA, sn: `SN-${String(input.awb)}` }], ...input },
    'test',
  );
const track = (awb: string, status: string, at: string, extra: Record<string, unknown> = {}) =>
  t.kernel.execute(
    recordTracking,
    system,
    {
      carrier: 'DHL',
      awb,
      key: `dhl:${awb}:${at}:${status}`,
      status,
      eta: null,
      deliveredOn: null,
      description: null,
      at,
      ...extra,
    },
    'system',
  );
const row = async (id: string) => (await t.kernel.read(alerts, system, {})).find((s) => s.id === id);

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  t = await openTestKernel(testDb.url, { clock: () => now });
  t.grant(pm, createClient.permission, createSite.permission, proposeShipment.permission);
  t.grant(pm, confirmShipment.permission, confirmArrival.permission);
  t.grant(system, recordTracking.permission, alerts.permission, tracked.permission);
  const a = await t.kernel.execute(createClient, pm, { shortCode: 'CLIENTA', name: 'Client A' }, 'test');
  const place = { countryCode: 'GB', cityCode: 'LON', cityName: 'London', name: 'Mall A', standard: 'S' };
  ({ id: siteA } = await t.kernel.execute(createSite, pm, { clientId: a.id, ...place }, 'test'));
});

afterAll(async () => {
  await t.close();
  await testDb.drop();
});

describe('shipments', () => {
  it('AC2/AC3: tracking updates status and ETA once per key; R28 on customs hold; R2 after ETA + 3 days', async () => {
    const { id } = await propose({ awb: 'AWB0005', declared: value });
    await t.kernel.execute(confirmShipment, pm, { shipmentId: id }, 'test');
    const at1 = '2026-11-20T08:00:00Z';
    expect(await track('AWB0005', 'in_transit', at1, { eta: '2026-11-24' })).toMatchObject({ applied: true });
    expect(await track('AWB0005', 'in_transit', at1, { eta: '2026-11-24' })).toMatchObject({
      applied: false,
    });
    expect(await row(id)).toMatchObject({ status: 'in_transit', eta: '2026-11-24', r2: true });
    await track('AWB0005', 'customs_hold', '2026-11-21T08:00:00Z', { description: 'Customs clearance' });
    expect(await row(id)).toMatchObject({ r2: false, r28: true });
    // An older update does not move it back.
    expect(await track('AWB0005', 'in_transit', at1.replace('08', '09'))).toMatchObject({ applied: false });
    await track('AWB0005', 'in_transit', '2026-11-26T08:00:00Z');
    now = new Date('2026-11-27T10:00:00Z');
    expect(await row(id)).toMatchObject({ r2: false, r28: false });
    now = new Date('2026-11-28T10:00:00Z');
    expect(await row(id)).toMatchObject({ r2: true });
    await expect(track('AWB9999', 'in_transit', at1)).rejects.toBeInstanceOf(NotFound);
  });

  it('R2: a person confirms arrival; later carrier updates do not overwrite it', async () => {
    const { id } = await propose({ awb: 'AWB0006', declared: value, eta: '2026-11-01' });
    await t.kernel.execute(confirmShipment, pm, { shipmentId: id }, 'test');
    await track('AWB0006', 'in_transit', '2026-11-01T08:00:00Z');
    expect(await row(id)).toMatchObject({ r2: true });
    await t.kernel.execute(confirmArrival, pm, { shipmentId: id, deliveredOn: '2026-11-27' }, 'test');
    expect(await track('AWB0006', 'in_transit', '2026-11-28T08:00:00Z')).toMatchObject({ applied: false });
    expect(await row(id)).toMatchObject({ status: 'delivered', r2: false });
  });

  it('"DHL Express" with a spaced number is found by DHL; a new ETA counts without a new event', async () => {
    const { id } = await propose({ carrier: 'DHL Express', awb: '00 0000 0007', declared: value });
    await propose({ carrier: 'DHLX', awb: '0000000008' });
    await t.kernel.execute(confirmShipment, pm, { shipmentId: id }, 'test');
    expect(await t.kernel.read(tracked, system, { carrier: 'DHL' })).toContain('00 0000 0007');
    expect(await t.kernel.read(tracked, system, { carrier: 'DHL' })).not.toContain('0000000008');
    const at = '2026-11-26T08:00:00Z';
    await track('0000000007', 'in_transit', at, { eta: '2026-12-01' });
    expect(await track('0000000007', 'in_transit', at, { eta: '2026-12-03' })).toMatchObject({
      applied: true,
    });
    expect(await track('0000000007', 'in_transit', at, { eta: '2026-12-03' })).toMatchObject({
      applied: false,
    });
    expect(await row(id)).toMatchObject({ status: 'in_transit', eta: '2026-12-03' });
    await track('0000000007', 'delivered', '2026-12-02T08:00:00Z');
    expect(await t.kernel.read(tracked, system, { carrier: 'DHL' })).not.toContain('00 0000 0007');
  });
});
