// Calibration alerts (R3, R10, R11, R50): what the job asks core to do; the rules have their own examples.
import { expect, it } from 'vitest';
import { runCalibrationAlertsJob } from '../calibration-alerts.ts';

it('one action per store and rule that applies; the others are withdrawn', async () => {
  const calls: unknown[] = [];
  const store = {
    siteId: 's1',
    runningId: 'c2',
    endedIds: ['c1'],
    projectId: 'CLIENTA-ES-MAD-001',
    r3: false,
    r50: true,
    r10: true,
    r11: true,
    engineerId: null,
    calibrations: [],
  };
  const kernel = {
    read: () =>
      Promise.resolve({ directors: ['d1'], stores: [{ ...store, accessUntil: '2027-02-12T08:00:00.000Z' }] }),
    execute: (_cmd: unknown, _actor: unknown, input: unknown) => {
      calls.push(input);
      return Promise.resolve({ created: [{}, {}], withdrawn: [{}] });
    },
  };
  const run = await runCalibrationAlertsJob(
    kernel as unknown as Parameters<typeof runCalibrationAlertsJob>[0],
  );
  expect(run).toEqual({ raised: 2, withdrawn: 1 });
  expect(calls[0]).toMatchObject({
    alerts: [
      { ref: 'R50:s1', level: 'P2' },
      { ref: 'R10:c2', siteId: 's1', level: 'P0' },
      {
        ref: 'R11:c2',
        level: 'P1',
        title: 'CLIENTA-ES-MAD-001: calibration access ends 2027-02-12 08:00 UTC, not done yet (R11)',
      },
    ],
  });
  expect(calls[1]).toMatchObject({ refs: ['R3:s1', 'R10:c1', 'R11:c1'] });
});
