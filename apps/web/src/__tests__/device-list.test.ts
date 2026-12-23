// E4 AC2 — reading a device list. Invented serial numbers.
import { expect, it } from 'vitest';
import { readDeviceList } from '../device-list.ts';

it('a table copied from Excel: known columns in any order, unknown ones named', () => {
  const list = readDeviceList(
    'Model\tSerial Number\tShelf\tStatus\nModel A\tSN-1\t7\tInstalled\nModel B\tSN-2\t\t\n',
  );
  expect(list.rows).toEqual([
    { model: 'Model A', sn: 'SN-1', status: 'installed' },
    { model: 'Model B', sn: 'SN-2' },
  ]);
  expect(list).toMatchObject({ unknown: ['Shelf'], problem: null, withoutSn: 0 });
});
it('CSV with semicolons or commas, quotes and a BOM; Chinese column names', () => {
  expect(readDeviceList('\uFEFFSN;Switch\nSN-1;"Rack; left"').rows).toEqual([
    { sn: 'SN-1', switchName: 'Rack; left' },
  ]);
  expect(readDeviceList('序列号,型号\nSN-1,"Model ""A"""').rows).toEqual([
    { sn: 'SN-1', model: 'Model "A"' },
  ]);
});
it('a factory list: the device ID of the platform next to the serial number', () => {
  expect(readDeviceList('Device ID\tSN\tMAC\nAAAA-0000-0000-0001\tSN-1\tAABBCC000001').rows).toEqual([
    { deviceId: 'AAAA-0000-0000-0001', sn: 'SN-1', mac: 'AABBCC000001' },
  ]);
});
it('says what is missing instead of guessing', () => {
  expect(readDeviceList('')).toMatchObject({ problem: 'empty' });
  expect(readDeviceList('SN\tModel')).toMatchObject({ problem: 'empty' });
  expect(readDeviceList('Code\tModel\nX\tModel A')).toMatchObject({ problem: 'no_sn' });
  expect(readDeviceList('SN\tModel\n\tModel A\nSN-2\tModel A')).toMatchObject({ withoutSn: 1 });
});
