// Shipments (E14, D-34 N3): AC1 shipment with declared value and consignee, AC2 proposals confirmed by a person,
// arrival confirmed by a person. Anonymised data only (Client A).
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { aStaffActor, countRows, createTestDatabase, runAsOwner, type TestDatabase } from '@ocs/testing';
import {
  Conflict,
  Forbidden,
  NotFound,
  openTestKernel,
  RuleViolation,
  ValidationFailed,
  type TestKernel,
} from '../../kernel/index.ts';
import { createClient, createSite } from '../../org/index.ts';
import { confirmArrival } from '../commands/confirm-arrival.ts';
import { confirmShipment } from '../commands/confirm-shipment.ts';
import { proposeShipment } from '../commands/propose-shipment.ts';
import { shipmentList } from '../queries/shipment-list.ts';

const pm = aStaffActor({ roles: ['pm'] });
const agentOfPm = { ...pm, via: 'mcp:test-agent' };
const rnd = aStaffActor({ roles: ['rnd'] });
let testDb: TestDatabase;
let t: TestKernel;
let siteA: string;
const base = { carrier: 'DHL', countryCode: 'GB', consignee: 'Store manager, Mall A' };
const value = { amount: '1500.00', currency: 'EUR' };
const propose = (input: Record<string, unknown>, actor = pm) =>
  t.kernel.execute(
    proposeShipment,
    actor,
    {
      ...base,
      items: [{ siteId: siteA, sn: `SN-${String(input.awb)}` }],
      sourceRef: 'Message 0001',
      ...input,
    },
    'test',
  );
const has = (id: string, where: string) => countRows(testDb.url, `shipment WHERE id = $1 AND ${where}`, [id]);

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  t = await openTestKernel(testDb.url);
  t.grant(pm, createClient.permission, createSite.permission, proposeShipment.permission);
  t.grant(pm, confirmShipment.permission, confirmArrival.permission, shipmentList.permission);
  const a = await t.kernel.execute(createClient, pm, { shortCode: 'CLIENTA', name: 'Client A' }, 'test');
  const place = { countryCode: 'GB', cityCode: 'LON', cityName: 'London', name: 'Mall A', standard: 'S' };
  ({ id: siteA } = await t.kernel.execute(createSite, pm, { clientId: a.id, ...place }, 'test'));
});

afterAll(async () => {
  await t.close();
  await testDb.drop();
});

describe('shipments', () => {
  it('refuses roles without the permission and bad input', async () => {
    await expect(propose({ awb: 'AWB0001' }, rnd)).rejects.toBeInstanceOf(Forbidden);
    await expect(propose({ awb: 'AWB0001', countryCode: 'gb' })).rejects.toBeInstanceOf(ValidationFailed);
    await expect(propose({ awb: 'AWB0001', items: [{ siteId: randomUUID() }] })).rejects.toBeInstanceOf(
      NotFound,
    );
  });

  it('AC1: never a departed staff member as consignee (D-34 C8)', async () => {
    const leaver = randomUUID();
    await runAsOwner(
      testDb.url,
      `INSERT INTO auth."user" (id, name, email, kind) VALUES ($1, 'Person 02', 'leaver@example.com', 'staff')`,
      [leaver],
    );
    await runAsOwner(
      testDb.url,
      'INSERT INTO staff_leaver (user_id, left_on, flagged_by) VALUES ($1, $2, $3)',
      [leaver, '2026-11-01', pm.id],
    );
    await expect(propose({ awb: 'AWB0002', consigneeUserId: leaver })).rejects.toBeInstanceOf(RuleViolation);
  });

  it('AC2: a new shipment is a proposal; a person confirms it once the declared value is set', async () => {
    const { id } = await propose({ awb: 'AWB0003' }, agentOfPm);
    await expect(t.kernel.execute(confirmShipment, pm, { shipmentId: id }, 'test')).rejects.toBeInstanceOf(
      ValidationFailed,
    );
    const { id: id2 } = await propose({ awb: 'AWB0004', declared: value });
    await expect(
      t.kernel.execute(confirmShipment, agentOfPm, { shipmentId: id2 }, 'test'),
    ).rejects.toBeInstanceOf(Forbidden);
    await t.kernel.execute(confirmShipment, pm, { shipmentId: id2 }, 'test');
    await expect(t.kernel.execute(confirmShipment, pm, { shipmentId: id2 }, 'test')).rejects.toBeInstanceOf(
      Conflict,
    );
    expect(await has(id2, "status = 'planned' AND confirmed_at IS NOT NULL")).toBe(1);
    expect(await countRows(testDb.url, 'audit_event WHERE command = $1', [proposeShipment.name])).toBe(2);
    expect(await countRows(testDb.url, "outbox WHERE event_type = 'shipments.shipment.confirmed'")).toBe(1);
  });

  it('a person confirms arrival (R2), once', async () => {
    const { id } = await propose({ awb: 'AWB0006', declared: value, eta: '2026-11-01' });
    await t.kernel.execute(confirmShipment, pm, { shipmentId: id }, 'test');
    await t.kernel.execute(confirmArrival, pm, { shipmentId: id, deliveredOn: '2026-11-27' }, 'test');
    expect(await has(id, "status = 'delivered' AND status_source = 'manual'")).toBe(1);
    await expect(
      t.kernel.execute(confirmArrival, pm, { shipmentId: id, deliveredOn: '2026-11-27' }, 'test'),
    ).rejects.toBeInstanceOf(Conflict);
  });

  it('I11: a shipment says what it is for; without it, the installation', async () => {
    await propose({ awb: 'AWB0007', purpose: 'spares' });
    await propose({ awb: 'AWB0008' });
    await expect(propose({ awb: 'AWB0009', purpose: 'gift' })).rejects.toBeInstanceOf(ValidationFailed);
    const list = await t.kernel.read(shipmentList, pm, {});
    const of = (awb: string) => list.find((r) => r.awb === awb)?.purpose;
    expect([of('AWB0007'), of('AWB0008')]).toEqual(['spares', 'installation']);
  });

  it('E14: the list shows each shipment with its stores and devices, open ones first', async () => {
    await propose({
      awb: 'AWB-LIST-1',
      declared: value,
      items: [{ siteId: siteA, sn: 'SN-LIST-1', model: 'G6' }],
    });
    const list = await t.kernel.read(shipmentList, pm, {});
    const row = list.find((r) => r.awb === 'AWB-LIST-1');
    expect(row).toMatchObject({
      clientCode: 'CLIENTA',
      carrier: 'DHL',
      status: 'planned',
      confirmed: false,
      declared: { amount: '1500.00', currency: 'EUR' },
      devices: 1,
    });
    expect(row?.stores).toEqual([expect.stringMatching(/^CLIENTA-GB-LON-\d{3}$/)]);
    // Open shipments first: an earlier test confirmed one as delivered, so it must come after every open one.
    const done = (r: { status: string }) => ['delivered', 'returned', 'lost'].includes(r.status);
    expect(list.some(done)).toBe(true);
    expect(list.findLastIndex((r) => !done(r))).toBeLessThan(list.findIndex(done));
    await expect(t.kernel.read(shipmentList, rnd, {})).rejects.toBeInstanceOf(Forbidden);
  });

  it("D-58: an AI agent's shipment proposal must name its source message", async () => {
    await expect(propose({ awb: 'AWB-SRC', sourceRef: undefined }, agentOfPm)).rejects.toBeInstanceOf(
      ValidationFailed,
    );
  });
});
