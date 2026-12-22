// Leaver alerts job: what it asks core to do (the core query has its own integration test).
import { expect, it } from 'vitest';
import { runLeaverAlertsJob } from '../leaver-alerts.ts';

it('R33: one action per store and director, saying what is left; withdraws the rest', async () => {
  const calls: { name: string; input: unknown }[] = [];
  const row = { siteId: 's1', leaverId: 'u1', leaver: 'Person A', ownerId: 'd1', ref: 'R33:u1:s1:d1' };
  const kernel = {
    read: () =>
      Promise.resolve({
        due: [{ ...row, actions: 2, cases: 0, workItems: 1 }],
        over: ['R33:u1:s2:d1'],
        withoutStore: 0,
      }),
    execute: (cmd: { name: string }, _actor: unknown, input: unknown) => {
      calls.push({ name: cmd.name, input });
      return Promise.resolve({ created: [{}], withdrawn: [{}] });
    },
  };
  await runLeaverAlertsJob(kernel as unknown as Parameters<typeof runLeaverAlertsJob>[0]);
  const title =
    'Person A is leaving and still owns 2 actions, 1 work item here — move them to the successor (R33)';
  expect(calls).toEqual([
    {
      name: 'work.alert.raise',
      input: { alerts: [{ siteId: 's1', ref: row.ref, ownerId: 'd1', level: 'P1', title }] },
    },
    {
      name: 'work.alert.resolve',
      input: { refs: ['R33:u1:s2:d1'], reason: 'Nothing open is left with the leaver' },
    },
  ]);
});
