// Form reminders job (R34, R35, R38, R39): what it raises and what it clears (the query has its own integration test).
import { expect, it } from 'vitest';
import { runFormRemindersJob } from '../form-reminders.ts';

it('raises what is due as actions for the PM and clears the rest, moved promises and earlier returns included', async () => {
  const calls: { name: string; input: Record<string, unknown> }[] = [];
  const form = {
    projectId: 'CLIENTA-GB-LON-001',
    plannedInstallationDate: '2026-12-18',
    revision: 0,
    r34: false,
    r35: [],
    r38: null,
    r39: false,
    promisedDays: [],
  };
  const forms = [
    { ...form, siteId: 's1', requestId: 'a', r34: true, r35: ['Hours', 'Floor plan', 'Photos', 'Permit'] },
    {
      ...form,
      siteId: 's2',
      requestId: 'b',
      revision: 2,
      r39: true,
      r38: { day: '2026-12-14', items: ['Floor plan'] },
      promisedDays: ['2026-12-10', '2026-12-14'],
    },
  ];
  const kernel = {
    read: () => Promise.resolve(forms),
    execute: (cmd: { name: string }, _actor: unknown, input: Record<string, unknown>) => {
      calls.push({ name: cmd.name, input });
      return Promise.resolve({ created: [{}, {}, {}, {}], withdrawn: [{}] });
    },
  } as unknown as Parameters<typeof runFormRemindersJob>[0];
  expect(await runFormRemindersJob(kernel)).toEqual({ raised: 4, withdrawn: 1 });
  expect(calls.map((c) => c.name)).toEqual(['work.alert.raise', 'work.alert.resolve']);
  const alerts = calls[0]?.input.alerts as { ref: string; level: string; title: string }[];
  expect(alerts.map((a) => [a.ref, a.level])).toEqual([
    ['R34:a', 'P2'],
    ['R35:a', 'P1'],
    ['R38:b:2026-12-14', 'P1'],
    ['R39:b:2', 'P1'],
  ]);
  expect(alerts[1]?.title).toContain('still misses Hours, Floor plan, Photos and 1 more');
  expect(calls[1]?.input.refs).toEqual(['R34:b', 'R35:b', 'R38:b:2026-12-10', 'R39:b:1']);
});
