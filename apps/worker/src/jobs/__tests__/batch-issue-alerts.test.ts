// Known bad batches (R47, I9): what the job asks core to do; the matching and the list have their own tests.
import { expect, it } from 'vitest';
import { batchRef, runBatchIssueAlertsJob } from '../batch-issue-alerts.ts';

it('one action per store with such devices, withdrawn where none is left', async () => {
  const calls: unknown[] = [];
  const sns = ['AB-6', 'AB-2', 'AB-1', 'AB-3', 'AB-4', 'AB-5'];
  const stores = [
    { siteId: 's1', projectId: 'CLIENTA-ES-MAD-001', sns, summaries: ['Image turned by 180°'] },
    { siteId: 's2', projectId: 'CLIENTA-ES-MAD-002', sns: [], summaries: [] },
  ];
  const kernel = {
    read: () => Promise.resolve(stores),
    execute: (_cmd: unknown, _actor: unknown, input: unknown) => {
      calls.push(input);
      return Promise.resolve({ created: [{}], withdrawn: [{}] });
    },
  };
  const run = await runBatchIssueAlertsJob(kernel as unknown as Parameters<typeof runBatchIssueAlertsJob>[0]);
  expect(run).toEqual({ raised: 1, withdrawn: 1 });
  expect(calls[0]).toEqual({
    alerts: [
      {
        siteId: 's1',
        ref: batchRef('s1'),
        level: 'P1',
        title:
          'CLIENTA-ES-MAD-001: 6 device(s) from a batch with a known problem, AB-1, AB-2, AB-3, AB-4, AB-5, … — Image turned by 180° (R47)',
      },
    ],
  });
  expect(calls[1]).toMatchObject({ refs: [batchRef('s2')] });
});
