// E4 AC3: where the device list in OCS, the platform and the arrived shipments do not agree. Anonymised data only.
import { describe, expect, it } from 'vitest';
import { deviceFindings, type ArrivedDevice, type ListedDevice } from '../device-check.ts';

const now = new Date('2026-12-23T10:00:00Z');
const before = new Date('2026-12-23T09:45:00Z');
const device = (sn: string, over: Partial<ListedDevice> = {}): ListedDevice => ({
  siteId: 'A',
  projectId: 'CLIENTA-ES-MAD-001',
  sn,
  model: 'G6',
  status: 'installed',
  registeredAt: before,
  syncedAt: now,
  ...over,
});
const box = (over: Partial<ArrivedDevice>): ArrivedDevice => ({
  siteId: 'A',
  sn: null,
  deviceId: null,
  model: null,
  awb: 'AWB1',
  ...over,
});
const kinds = (devices: ListedDevice[], arrived: ArrivedDevice[] = []) =>
  deviceFindings({ devices, arrived }).map((f) => [f.code, f.kind]);

describe('device check', () => {
  it('says nothing when the records agree, in any spelling of the serial number', () => {
    expect(kinds([device('SN-1')], [box({ sn: 'sn-1' })])).toEqual([]);
  });

  it('the platform against the list, both ways', () => {
    expect(
      kinds([
        device('SN-1'),
        device('SN-2', { registeredAt: null }),
        device('SN-3', { syncedAt: null }),
        device('SN-4', { syncedAt: before }),
        device('SN-5', { syncedAt: null, status: 'lost' }),
        device('SN-6', { registeredAt: null, syncedAt: before }),
      ]),
    ).toEqual([
      ['SN-2', 'not_registered'],
      ['SN-3', 'not_on_platform'],
      ['SN-4', 'not_on_platform'],
    ]);
  });

  it('a store the platform never answered for is not compared with it', () => {
    expect(kinds([device('SN-1', { syncedAt: null }), device('SN-2', { siteId: 'B' })])).toEqual([]);
  });

  it('an arrived device in no list, listed at another store, or known by its device ID only', () => {
    const other = device('SN-9', { siteId: 'B', projectId: 'CLIENTA-ES-MAD-002' });
    const arrived = [box({ sn: 'SN-8' }), box({ sn: 'SN-9' }), box({ deviceId: 'ID-1' }), box({})];
    expect(kinds([other], arrived)).toEqual([
      ['SN-8', 'arrived_not_listed'],
      ['SN-9', 'listed_elsewhere'],
      ['ID-1', 'no_serial'],
    ]);
    expect(deviceFindings({ devices: [other], arrived })[1]?.otherStore).toBe('CLIENTA-ES-MAD-002');
  });
});
