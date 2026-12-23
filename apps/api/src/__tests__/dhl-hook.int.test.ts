// E14 AC2: the DHL Push webhook — 401 without the right token; validate activates through the (fake) push client;
// push applies tracking once per item key; unknown AWBs and junk are 200 and ignored. Anonymised data (Client A).
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { aStaffActor, countRows, createTestDatabase, type TestDatabase } from '@ocs/testing';
import { openTestKernel, systemActor, type TestKernel } from '@ocs/core/kernel';
import { createClient, createSite } from '@ocs/core/org';
import { confirmShipment, proposeShipment, recordTracking } from '@ocs/core/shipments';
import { fakeDhlPush } from '../../../worker/src/index.ts';
import { receiveDhlPush } from '../dhl-hook.ts';

const pm = aStaffActor({ roles: ['pm'] });
const token = 'test-hook-token-not-a-secret';
const push = fakeDhlPush();
const options = { token, header: 'X-Ocs-Hook-Token', push };
let testDb: TestDatabase;
let t: TestKernel;
let shipmentId: string;
const self = 'https://api-eu.dhl.com/tracking/push/v1/subscription/sub-1';
const pushBody = (awb: string, statusCode: string, timestamp: string) => ({
  scope: 'subscription.push',
  self,
  shipments: [
    {
      id: awb,
      status: { statusCode, status: 'In transit', timestamp },
      estimatedTimeOfDelivery: '2026-12-02',
    },
  ],
});
const call = (body: unknown, header: string | null = token) =>
  receiveDhlPush(t.kernel, options, header ?? undefined, body);

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  t = await openTestKernel(testDb.url);
  t.grant(
    pm,
    createClient.permission,
    createSite.permission,
    proposeShipment.permission,
    confirmShipment.permission,
  );
  t.grant(systemActor('dhl-push'), recordTracking.permission);
  const a = await t.kernel.execute(createClient, pm, { shortCode: 'CLIENTA', name: 'Client A' }, 'test');
  const place = { countryCode: 'GB', cityCode: 'LON', cityName: 'London', name: 'Mall A', standard: 'S' };
  const { id: siteId } = await t.kernel.execute(createSite, pm, { clientId: a.id, ...place }, 'test');
  const shipment = {
    carrier: 'DHL',
    awb: 'AWB0001',
    countryCode: 'GB',
    consignee: 'Store manager, Mall A',
    declared: { amount: '900.00', currency: 'EUR' },
    items: [{ siteId, sn: 'SN-HOOK-0001' }],
  };
  ({ id: shipmentId } = await t.kernel.execute(proposeShipment, pm, shipment, 'test'));
  await t.kernel.execute(confirmShipment, pm, { shipmentId }, 'test');
});

afterAll(async () => {
  await t.close();
  await testDb.drop();
});

describe('POST /api/hooks/dhl', () => {
  it('refuses a missing or wrong token (401) and changes nothing', async () => {
    expect((await call(pushBody('AWB0001', 'transit', '2026-11-28T08:00:00Z'), null)).status).toBe(401);
    expect((await call(pushBody('AWB0001', 'transit', '2026-11-28T08:00:00Z'), 'wrong')).status).toBe(401);
    expect(await countRows(testDb.url, "shipment WHERE status = 'planned'")).toBe(1);
  });

  it('validate activates the subscription through the push client', async () => {
    await push.subscribe({
      awbs: ['AWB0001'],
      hookUri: 'https://ocs.example/api/hooks/dhl',
      hookHeader: 'h',
      hookToken: 'x',
    });
    const r = await call({ scope: 'subscription.validate', self, secret: 'one-time' });
    expect(r).toMatchObject({ status: 200, applied: 1 });
    expect(push.subscriptions.get('sub-1')?.active).toBe(true);
  });

  it('push applies tracking once per item key; unknown AWB and junk are 200 and ignored', async () => {
    const body = pushBody('AWB0001', 'transit', '2026-11-28T08:00:00Z');
    expect(await call(body)).toMatchObject({ status: 200, applied: 1, ignored: 0 });
    expect(await call(body)).toMatchObject({ status: 200, applied: 0, ignored: 1 });
    const where = "shipment WHERE id = $1 AND status = 'in_transit' AND eta = '2026-12-02'";
    expect(await countRows(testDb.url, where, [shipmentId])).toBe(1);
    expect(await call(pushBody('AWB9999', 'transit', '2026-11-28T08:00:00Z'))).toMatchObject({
      status: 200,
      ignored: 1,
    });
    expect(await call({ nonsense: true })).toMatchObject({ status: 200, ignored: 1 });
    expect(await call(null)).toMatchObject({ status: 200, ignored: 1 });
  });
});
