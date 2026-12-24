// shipments.deviceCode.import / shipments.device.recordMovement — E14 (Vlad's item 5 on #161): device label codes are
// imported with their serial numbers (a factory list or manual entry); a label or SN already linked to something else
// is reported, never overwritten. A scan (or typed SN) then records where the device goes and why; installation and
// replacements need the store, a shipment purpose needs the shipment. Anonymised data only.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { aStaffActor, countRows, createTestDatabase, type TestDatabase } from '@ocs/testing';
import {
  Forbidden,
  NotFound,
  openTestKernel,
  RuleViolation,
  systemActor,
  ValidationFailed,
  type TestKernel,
} from '../../kernel/index.ts';
import { createClient, createSite } from '../../org/index.ts';
import { proposeShipment } from '../commands/propose-shipment.ts';
import { importDeviceCodes } from '../commands/import-device-codes.ts';
import { recordMovement } from '../commands/record-movement.ts';

const pm = aStaffActor({ roles: ['pm'] });
let testDb: TestDatabase;
let t: TestKernel;
let siteId: string;
let clientB: string;
const importCodes = (codes: { deviceId: string; sn: string; model?: string }[], source = 'factory_list') =>
  t.kernel.execute(importDeviceCodes, pm, { codes, source }, 'test');
const move = (input: Record<string, unknown>, actor = pm) =>
  t.kernel.execute(recordMovement, actor, input, 'test');

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  t = await openTestKernel(testDb.url);
  t.grant(
    pm,
    createClient.permission,
    createSite.permission,
    importDeviceCodes.permission,
    recordMovement.permission,
    proposeShipment.permission,
  );
  const a = await t.kernel.execute(createClient, pm, { shortCode: 'CLIENTA', name: 'Client A' }, 'test');
  ({ id: siteId } = await t.kernel.execute(
    createSite,
    pm,
    { clientId: a.id, countryCode: 'ES', cityCode: 'MAD', cityName: 'Madrid', name: 'Store', standard: 'S' },
    'test',
  ));
  ({ id: clientB } = await t.kernel.execute(
    createClient,
    pm,
    { shortCode: 'CLIENTB', name: 'Client B' },
    'test',
  ));
});

afterAll(async () => {
  await t.close();
  await testDb.drop();
});

describe('device codes and movements — E14', () => {
  it('imports codes; the same pair again is unchanged; a label or SN linked to something else is reported', async () => {
    expect(
      await importCodes([
        { deviceId: 'VV-0001', sn: 'SN-AAA-1', model: 'G6' },
        { deviceId: 'VV-0002', sn: 'SN-AAA-2', model: 'G6' },
      ]),
    ).toEqual({ added: 2, unchanged: 0, macsAdded: 0, linked: 0, conflicts: [] });
    expect(
      await importCodes(
        [
          { deviceId: 'vv-0001', sn: 'SN-AAA-1' },
          { deviceId: 'VV-0002', sn: 'SN-OTHER' },
          { deviceId: 'VV-0009', sn: 'sn-aaa-1' },
          { deviceId: 'VV-0003', sn: 'SN-AAA-3' },
        ],
        'manual',
      ),
    ).toEqual({
      added: 1,
      unchanged: 1,
      macsAdded: 0,
      linked: 0,
      conflicts: [
        { deviceId: 'VV-0002', sn: 'SN-OTHER', reason: 'device ID linked to SN-AAA-2' },
        { deviceId: 'VV-0009', sn: 'sn-aaa-1', reason: 'SN linked to device ID VV-0001' },
      ],
    });
    expect(await countRows(testDb.url, 'device_code WHERE archived_at IS NULL')).toBe(3);
  });

  it("a label equal to another device's SN, or an SN equal to another label, is reported (SHOULD 2 on PR 250)", async () => {
    expect(
      await importCodes([
        { deviceId: 'SN-AAA-2', sn: 'SN-NEW-1' },
        { deviceId: 'VV-0100', sn: 'VV-0001' },
        { deviceId: 'VV-0101', sn: 'VV-0102' },
        { deviceId: 'VV-0102', sn: 'SN-NEW-2' },
      ]),
    ).toEqual({
      added: 1,
      unchanged: 0,
      macsAdded: 0,
      linked: 0,
      conflicts: [
        { deviceId: 'SN-AAA-2', sn: 'SN-NEW-1', reason: 'device ID is the SN of device ID VV-0002' },
        { deviceId: 'VV-0100', sn: 'VV-0001', reason: 'SN is the device ID of SN-AAA-1' },
        { deviceId: 'VV-0102', sn: 'SN-NEW-2', reason: 'twice in this list' },
      ],
    });
  });

  it('a scanned label (any case) or the SN records a movement and returns the device', async () => {
    expect(await move({ code: 'vv-0001', purpose: 'warehouse_in', via: 'scan' })).toMatchObject({
      sn: 'SN-AAA-1',
      model: 'G6',
    });
    await move({ code: 'SN-AAA-1', purpose: 'installation', siteId, via: 'web', note: 'Entrance, left' });
    expect(
      await countRows(
        testDb.url,
        `device_movement WHERE sn = 'SN-AAA-1' AND site_id = $1 AND purpose = 'installation'`,
        [siteId],
      ),
    ).toBe(1);
    expect(
      await countRows(testDb.url, `device_movement WHERE scanned_code = 'vv-0001' AND recorded_via = 'scan'`),
    ).toBe(1);
  });

  it("refuses a store of one client with another client's shipment (SHOULD 1 on PR 250)", async () => {
    const { id: storeB } = await t.kernel.execute(
      createSite,
      pm,
      {
        clientId: clientB,
        countryCode: 'ES',
        cityCode: 'MAD',
        cityName: 'Madrid',
        name: 'Store B',
        standard: 'S',
      },
      'test',
    );
    const { id: shipmentB } = await t.kernel.execute(
      proposeShipment,
      pm,
      {
        carrier: 'DHL',
        awb: 'AWB-B-1',
        countryCode: 'ES',
        consignee: 'Market B',
        items: [{ siteId: storeB }],
      },
      'test',
    );
    await expect(
      move({ code: 'VV-0002', purpose: 'installation', siteId, shipmentId: shipmentB, via: 'web' }),
    ).rejects.toBeInstanceOf(RuleViolation);
  });

  it('the system loads the daily list (D-86): new pairs only, a clash is reported, a day with nothing new leaves no audit', async () => {
    const system = systemActor('device-list');
    t.grant(system, importDeviceCodes.permission);
    const codes = [
      { deviceId: 'DAILY-1', sn: 'SN-DAILY-1' },
      { deviceId: 'DAILY-2', sn: 'SN-DAILY-2' },
    ];
    const load = (list: object[]) =>
      t.kernel.execute(importDeviceCodes, system, { codes: list, source: 'factory_list' }, 'system');
    expect(await load(codes)).toMatchObject({ added: 2, conflicts: [] });
    const audits = await countRows(testDb.url, 'audit_event');
    expect(await load(codes)).toMatchObject({ added: 0, unchanged: 2 });
    expect(await load([{ deviceId: 'DAILY-1', sn: 'SN-OTHER' }])).toMatchObject({
      added: 0,
      conflicts: [{ deviceId: 'DAILY-1' }],
    });
    expect(await countRows(testDb.url, 'audit_event')).toBe(audits);
  });

  it('refuses an unknown code, an installation without the store, a shipment without the shipment, and an AI agent', async () => {
    await expect(move({ code: 'VV-9999', purpose: 'warehouse_in', via: 'scan' })).rejects.toBeInstanceOf(
      NotFound,
    );
    await expect(move({ code: 'VV-0002', purpose: 'installation', via: 'scan' })).rejects.toBeInstanceOf(
      ValidationFailed,
    );
    await expect(move({ code: 'VV-0002', purpose: 'shipment', via: 'scan' })).rejects.toBeInstanceOf(
      ValidationFailed,
    );
    await expect(
      move({ code: 'VV-0002', purpose: 'installation', siteId: randomUUID(), via: 'web' }),
    ).rejects.toBeInstanceOf(NotFound);
    await expect(
      move({ code: 'VV-0002', purpose: 'warehouse_in', via: 'web' }, { ...pm, via: 'mcp:test-agent' }),
    ).rejects.toBeInstanceOf(Forbidden);
  });
});
