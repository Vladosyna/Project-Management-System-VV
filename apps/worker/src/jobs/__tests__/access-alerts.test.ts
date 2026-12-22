// Access register job (R45, I6): what it asks core to do (the rule and the list have their own tests).
import { expect, it } from 'vitest';
import { accessRef, runAccessAlertsJob } from '../access-alerts.ts';

it('tells the holder before the end, the recorder once the holder left; withdraws the rest', async () => {
  const calls: { name: string; input: unknown }[] = [];
  const role = { clientId: 'c1', clientCode: 'CLIENTA', system: 'Portal', role: 'Admin', holderId: 'u1' };
  const more = { ...role, holder: 'Person 01', recordedBy: 'u2', expiresOn: '2026-12-29' };
  const rows = [
    { ...more, id: 'a1', state: 'expiring' },
    { ...more, id: 'a2', state: 'holder_left' },
    { ...more, id: 'a3', state: 'held' },
    { ...more, id: 'a4', state: 'revoked' },
  ];
  const kernel = {
    read: () => Promise.resolve(rows),
    execute: (cmd: { name: string }, _actor: unknown, input: unknown) => {
      calls.push({ name: cmd.name, input });
      return Promise.resolve({ created: [{}, {}], withdrawn: [] });
    },
  };
  const run = await runAccessAlertsJob(kernel as unknown as Parameters<typeof runAccessAlertsJob>[0]);
  expect(run).toEqual({ raised: 2, withdrawn: 0 });
  expect(calls[0]?.input).toMatchObject({
    alerts: [
      {
        ref: accessRef('a1'),
        clientId: 'c1',
        ownerId: 'u1',
        title: 'CLIENTA: "Admin" in Portal ends on 2026-12-29 — extend it or give it back (R45)',
      },
      { ref: accessRef('a2'), ownerId: 'u2' },
    ],
  });
  expect(calls[1]?.input).toMatchObject({ refs: [accessRef('a3'), accessRef('a4')] });
});
