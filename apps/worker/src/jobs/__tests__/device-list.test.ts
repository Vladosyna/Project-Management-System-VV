// D-86: the platform's shipped devices go into the factory list every day. Invented numbers only.
import { expect, it } from 'vitest';
import { fakePlatformStorage } from '../../adapters/platform-storage/index.ts';
import { DAYS_BACK, runDeviceListJob } from '../device-list.ts';

const now = () => new Date('2026-12-24T22:00:00Z');
const device = (sn: string, mac: string | null = null) => ({ sn, deviceId: `ID-${sn}`, model: 'M1', mac });

it('reads the last days, a day at a time, leaves empty ones out and goes on after a day that fails', async () => {
  const fake = fakePlatformStorage({
    '2026-12-11': [device('SN1', 'AA:BB:CC:00:00:01')],
    '2026-12-10': [device('TOO-OLD')],
    '2026-12-24': [device('SN2')],
  });
  const asked: string[] = [];
  const storage = {
    shippedOn: (day: string) => {
      asked.push(day);
      return day === '2026-12-20' ? Promise.reject(new Error('HTTP 502')) : fake.shippedOn(day);
    },
  };
  const calls: { actor: unknown; input: unknown }[] = [];
  const kernel = {
    execute: (_command: unknown, actor: unknown, input: unknown) => {
      calls.push({ actor, input });
      return Promise.resolve({ added: 1, unchanged: 0, macsAdded: 0, linked: 1, conflicts: [] });
    },
  } as unknown as Parameters<typeof runDeviceListJob>[0];
  expect(await runDeviceListJob(kernel, storage, now)).toEqual({
    ...{ days: DAYS_BACK - 1, devices: 2, added: 2, macsAdded: 0, linked: 2, conflicts: 0, failed: 1 },
  });
  expect([asked[0], asked.at(-1), asked.length]).toEqual(['2026-12-11', '2026-12-24', DAYS_BACK]);
  expect(calls).toMatchObject([
    {
      actor: { kind: 'system', via: 'device-list' },
      input: { source: 'factory_list', codes: [{ sn: 'SN1', deviceId: 'ID-SN1', mac: 'AA:BB:CC:00:00:01' }] },
    },
    { input: { codes: [{ sn: 'SN2', deviceId: 'ID-SN2', model: 'M1' }] } },
  ]);
});
