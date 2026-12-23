// E14 AC2: open DHL shipments are asked for one after another, a few per run. Invented numbers only.
import { expect, it } from 'vitest';
import { fakeDhlTracking, type Tracking } from '../../adapters/dhl-tracking/index.ts';
import { dhlTrackingJob, PER_RUN } from '../dhl-tracking.ts';

const moving: Tracking = {
  ...{ status: 'in_transit', eta: '2026-12-29', deliveredOn: null },
  ...{ description: 'Departed facility', at: '2026-12-23T08:00:00Z' },
};
function kernelWith(open: string[]) {
  const calls: { awb: string; key: string }[] = [];
  const kernel = {
    read: () => Promise.resolve([...open].sort()),
    execute: (_cmd: unknown, _actor: unknown, input: { awb: string; key: string }) => {
      calls.push(input);
      return Promise.resolve({ applied: true });
    },
  };
  return { kernel: kernel as unknown as Parameters<typeof dhlTrackingJob>[0], calls };
}
const noWait = () => Promise.resolve();

it('records what DHL says, asks without spaces, and goes on after an unknown or failing number', async () => {
  const { kernel, calls } = kernelWith(['0001 02', '0003', '0004']);
  const fake = fakeDhlTracking({ '000102': moving });
  const dhl = {
    track: (awb: string) => (awb === '0004' ? Promise.reject(new Error('HTTP 500')) : fake.track(awb)),
  };
  expect(await dhlTrackingJob(kernel, dhl, noWait)()).toEqual({
    ...{ open: 3, asked: 3, changed: 1, unknown: 1, failed: 1 },
  });
  expect(calls).toMatchObject([
    { awb: '0001 02', key: 'dhl:0001 02:2026-12-23T08:00:00Z:in_transit', eta: '2026-12-29' },
  ]);
});

it('a long list is shared out over the runs', async () => {
  const open = Array.from({ length: PER_RUN + 5 }, (_, n) => String(1000 + n));
  const { kernel, calls } = kernelWith(open);
  const job = dhlTrackingJob(kernel, { track: () => Promise.resolve(moving) }, noWait);
  await job();
  await job();
  expect(new Set(calls.map((c) => c.awb)).size).toBe(open.length);
  expect(calls).toHaveLength(2 * PER_RUN);
});
