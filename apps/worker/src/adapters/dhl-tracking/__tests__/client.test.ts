// DHL tracking client: status mapping, the request it makes (key in a header, never in the URL), retries, unknown AWB.
// A scripted fetch stands in for DHL; no network, test key only.
import { describe, expect, it } from 'vitest';
import { createDhlTracking, mapStatus, TrackingError } from '../client.ts';

const KEY = 'test-key';
function scripted(responses: { status: number; body?: unknown; throws?: boolean }[]) {
  const calls: { url: string; headers: Record<string, string> }[] = [];
  const fetch = (url: string, init: { headers: Record<string, string> }) => {
    calls.push({ url, headers: init.headers });
    const next = responses.shift();
    if (!next) throw new Error('no more scripted responses');
    if (next.throws) return Promise.reject(new Error('ECONNRESET'));
    return Promise.resolve({ status: next.status, json: () => Promise.resolve(next.body) });
  };
  return { fetch, calls };
}
const noWait = () => Promise.resolve();

describe('DHL tracking', () => {
  it('maps DHL statuses to OCS shipment statuses', () => {
    expect(mapStatus('delivered', 'Delivered')).toBe('delivered');
    expect(mapStatus('transit', 'Shipment is on hold, customs clearance')).toBe('customs_hold');
    expect(mapStatus('transit', 'Customs clearance status updated, released')).toBe('in_transit');
    expect(mapStatus('transit', 'Returned to shipper')).toBe('returned');
    expect(mapStatus('pre-transit', 'Shipment information received')).toBe('planned');
    expect(mapStatus('transit', 'Arrived at sort facility')).toBe('in_transit');
  });

  it('sends the key in a header, reads status, ETA and delivery day', async () => {
    const s = scripted([
      {
        status: 200,
        body: {
          shipments: [
            {
              status: {
                timestamp: '2026-11-27T10:05:00Z',
                statusCode: 'delivered',
                description: 'Delivered',
              },
              estimatedTimeOfDelivery: '2026-11-27T18:00:00Z',
            },
          ],
        },
      },
    ]);
    const t = await createDhlTracking({ apiKey: KEY }, { fetch: s.fetch, sleep: noWait }).track('1234567890');
    expect(t).toEqual({
      status: 'delivered',
      eta: '2026-11-27',
      deliveredOn: '2026-11-27',
      description: 'Delivered',
      at: '2026-11-27T10:05:00Z',
    });
    expect(s.calls[0]?.headers['DHL-API-Key']).toBe(KEY);
    expect(s.calls[0]?.url).not.toContain(KEY);
  });

  it('retries a network error and a 5xx, then gives up; an unknown AWB is null', async () => {
    const ok = { status: 200, body: { shipments: [{ status: { statusCode: 'transit' } }] } };
    const s = scripted([{ status: 0, throws: true }, { status: 503 }, ok]);
    expect(
      (await createDhlTracking({ apiKey: KEY }, { fetch: s.fetch, sleep: noWait }).track('1'))?.status,
    ).toBe('in_transit');
    const gone = scripted([{ status: 404 }]);
    expect(
      await createDhlTracking({ apiKey: KEY }, { fetch: gone.fetch, sleep: noWait }).track('2'),
    ).toBeNull();
    const down = scripted([{ status: 503 }, { status: 503 }, { status: 503 }]);
    await expect(
      createDhlTracking({ apiKey: KEY }, { fetch: down.fetch, sleep: noWait }).track('3'),
    ).rejects.toBeInstanceOf(TrackingError);
  });
  it('reads the shape of the DHL spec v1.5.8 example; returnFlag, time-frame ETA and 429 retry', async () => {
    const s = scripted([
      { status: 429 },
      {
        status: 200,
        body: {
          shipments: [
            {
              id: 'TEST000001',
              service: 'ecommerce',
              status: {
                timestamp: '2023-01-29T16:02:00',
                statusCode: 'transit',
                status: 'ARRIVED AT CUSTOMS',
              },
              estimatedDeliveryTimeFrame: {
                estimatedFrom: '2023-02-01',
                estimatedThrough: '2023-02-03T18:00:00',
              },
              events: [
                { timestamp: '2023-01-29T16:02:00', statusCode: 'transit', status: 'ARRIVED AT CUSTOMS' },
              ],
            },
          ],
        },
      },
      {
        status: 200,
        body: {
          shipments: [{ returnFlag: true, status: { timestamp: '2023-02-05', statusCode: 'transit' } }],
        },
      },
    ]);
    const dhl = createDhlTracking({ apiKey: KEY }, { fetch: s.fetch, sleep: noWait });
    const t = await dhl.track('TEST000001');
    expect(t).toMatchObject({ status: 'customs_hold', eta: '2023-02-03', description: 'ARRIVED AT CUSTOMS' });
    expect(s.calls).toHaveLength(2);
    expect((await dhl.track('TEST000002'))?.status).toBe('returned');
  });
});
