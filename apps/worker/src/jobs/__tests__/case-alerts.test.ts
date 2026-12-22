// Case alerts job: what it asks core to do (the core query has its own integration test).
import { expect, it } from 'vitest';
import { runCaseAlertsJob } from '../case-alerts.ts';

it('raises what is due for its owner with the rule in the title, withdraws what is over', async () => {
  const calls: { name: string; input: unknown }[] = [];
  const base = { siteId: 's1', ownerId: 'u1', level: 'P1', about: 'ALG-0003 Fix (CS-0012)' };
  const kernel = {
    read: () =>
      Promise.resolve({
        due: [{ ...base, rule: 'R19', ref: 'R19:w1:2026-12-15', eta: '2026-12-15' }],
        over: ['R17:c1'],
        withoutStore: 2,
      }),
    execute: (cmd: { name: string }, _actor: unknown, input: unknown) => {
      calls.push({ name: cmd.name, input });
      return Promise.resolve({ created: [{}], withdrawn: [{}] });
    },
  };
  const run = await runCaseAlertsJob(kernel as unknown as Parameters<typeof runCaseAlertsJob>[0]);
  expect(run).toEqual({ raised: 1, withdrawn: 1, withoutStore: 2 });
  expect(calls).toEqual([
    {
      name: 'work.alert.raise',
      input: {
        alerts: [
          {
            siteId: 's1',
            ownerId: 'u1',
            level: 'P1',
            ref: 'R19:w1:2026-12-15',
            title:
              'ALG-0003 Fix (CS-0012): ETA passed — finish it, or set a new ETA with the reason, was 2026-12-15 (R19)',
          },
        ],
      },
    },
    { name: 'work.alert.resolve', input: { refs: ['R17:c1'], reason: 'Settled on the case' } },
  ]);
});
