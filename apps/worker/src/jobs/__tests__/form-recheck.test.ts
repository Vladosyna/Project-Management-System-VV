// Form recheck job (R43): what it asks core to do (the query and the command have their own integration test).
import { expect, it } from 'vitest';
import { formRecheckRef, goNoGoRef, runFormRecheckJob } from '../form-recheck.ts';

it('raises the current revision, takes the go/no-go back after its alert, and clears what is settled', async () => {
  const calls: { name: string; input: Record<string, unknown> }[] = [];
  const site = { siteId: 's1', projectId: 'CLIENTA-GB-LON-001', late: false, reopen: null, settledSteps: [] };
  const changed = [{ key: 'opening_hours', labelEn: 'Opening hours', topic: 'visit' }];
  const sites = [
    { ...site, forms: [{ requestId: 'r1', revision: 2, changed }] },
    { ...site, siteId: 's2', settledSteps: ['old'], forms: [{ requestId: 'r2', revision: 1, changed: [] }] },
    { ...site, siteId: 's3', late: true, forms: [], reopen: { stepId: 'go', items: ['Ladder'] } },
  ];
  const kernel = {
    read: () => Promise.resolve(sites),
    execute: (cmd: { name: string }, _actor: unknown, input: Record<string, unknown>) => {
      calls.push({ name: cmd.name, input });
      return Promise.resolve({ created: [{}, {}], withdrawn: [{}] });
    },
  } as unknown as Parameters<typeof runFormRecheckJob>[0];
  expect(await runFormRecheckJob(kernel)).toEqual({ raised: 2, reopened: 1, withdrawn: 1 });
  expect(calls.map((c) => c.name)).toEqual([
    'work.alert.raise',
    'lifecycle.goNoGo.reopen',
    'work.alert.resolve',
  ]);
  expect(calls[0]?.input).toEqual({
    alerts: [
      {
        siteId: 's1',
        ref: formRecheckRef('r1', 2),
        level: 'P1',
        title:
          "CLIENTA-GB-LON-001: the store's form changed (Opening hours) — check what the installer was told, then accept the form (R43)",
      },
      {
        siteId: 's3',
        ref: goNoGoRef('go'),
        level: 'P0',
        title:
          'CLIENTA-GB-LON-001: go/no-go reopened, no longer in place: Ladder — settle it and record the go/no-go again (R43)',
      },
    ],
  });
  expect(calls[2]?.input.refs).toEqual([formRecheckRef('r1', 1), formRecheckRef('r2', 1), goNoGoRef('old')]);
});
