// Stock check job (R44, D-59): what it asks core to do (the rule and the query have their own tests).
import { expect, it } from 'vitest';
import { runStockCheckJob, stockRef } from '../stock-check.ts';

it('raises one P1 action per short store with what is short; withdraws the covered ones', async () => {
  const calls: { name: string; input: unknown }[] = [];
  const store = { installationDate: '2026-12-18' };
  const rows = [
    {
      ...store,
      siteId: 's1',
      projectId: 'CLIENTA-GB-LON-001',
      short: [
        { itemCode: 'G6-W', short: 3 },
        { itemCode: 'MOUNT-POLE', short: 2 },
      ],
    },
    { ...store, siteId: 's2', projectId: 'CLIENTA-GB-LON-002', short: [] },
  ];
  const kernel = {
    read: () => Promise.resolve(rows),
    execute: (cmd: { name: string }, _actor: unknown, input: unknown) => {
      calls.push({ name: cmd.name, input });
      return Promise.resolve({ created: [{}], withdrawn: [{}] });
    },
  };
  const run = await runStockCheckJob(kernel as unknown as Parameters<typeof runStockCheckJob>[0]);
  expect(run).toEqual({ raised: 1, withdrawn: 1 });
  expect(calls).toMatchObject([
    {
      name: 'work.alert.raise',
      input: {
        alerts: [
          {
            ref: stockRef('s1'),
            level: 'P1',
            title: 'CLIENTA-GB-LON-001: installation 2026-12-18, short 3 × G6-W, 2 × MOUNT-POLE (R44)',
          },
        ],
      },
    },
    { name: 'work.alert.resolve', input: { refs: [stockRef('s2')] } },
  ]);
});
