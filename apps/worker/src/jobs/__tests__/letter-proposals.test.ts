// D-07, E7: what the central agent may do with a letter, whatever the model answers. Invented letters and stores.
import { expect, it } from 'vitest';
import { fakeLetterReader } from '../../adapters/letter-reader/index.ts';
import { letterProposalsJob } from '../letter-proposals.ts';

const now = new Date('2026-12-24T10:00:00Z');
const letter = (id: string, more: Record<string, unknown> = {}) => ({
  ...{ id, direction: 'in', subject: `Letter ${id}`, body: 'Text' },
  ...{ sentAt: new Date('2026-12-23T10:00:00Z'), receivedAt: new Date('2026-12-23T10:02:00Z'), ...more },
});
const store = { clientId: 'client-1', name: 'Store', cityName: 'Madrid' };
const sites = [
  { ...store, id: 'site-1', projectId: 'CLIENTA-ES-MAD-001', pmId: 'pm-1' },
  { ...store, id: 'site-2', projectId: 'CLIENTA-ES-MAD-002', pmId: null },
];

function set(letters: unknown[], decided: string[] = []) {
  const written: { command: string; input: Record<string, unknown> }[] = [];
  const kernel = {
    read: (query: { name: string }, actor: unknown, input: { state?: string }) => {
      expect(actor).toMatchObject({ kind: 'system', via: 'ai-central' });
      const proposals = (input.state === 'decided' ? decided : []).map((ref) => ({ source: { ref } }));
      return Promise.resolve(
        {
          ...{ 'work.proposal.list': proposals, 'cases.mailInbox.read': letters, 'org.site.list': sites },
          'cases.caseList.read': [
            { number: 'CS-0001', title: 'Open one', status: 'triage', siteId: 'site-1' },
            { number: 'CS-0002', title: 'Closed one', status: 'closed', siteId: 'site-1' },
          ],
        }[query.name],
      );
    },
    execute: (command: { name: string }, _actor: unknown, input: Record<string, unknown>) => {
      written.push({ command: command.name, input });
      return Promise.resolve({});
    },
  } as unknown as Parameters<typeof letterProposalsJob>[0];
  return { written, kernel };
}
const aCase = {
  ...{ kind: 'case', projectId: 'CLIENTA-ES-MAD-001', title: 'Counts are zero' },
  ...{ priority: 'P1', type: 'data' },
};

it("proposes a case for the store's PM, and nothing but proposals", async () => {
  const { written, kernel } = set([letter('1')]);
  const { asked, reader } = fakeLetterReader(() => aCase);
  expect(await letterProposalsJob(kernel, reader)(now)).toEqual({ proposed: 1, nothing: 0, failed: 0 });
  const source = { kind: 'mail', ref: 'case_mail:1' };
  expect(written).toMatchObject([
    {
      command: 'work.proposal.create',
      input: {
        ...{ siteId: 'site-1', targetCommand: 'cases.case.open', source: { ...source, label: 'Letter 1' } },
        input: { clientId: 'client-1', siteId: 'site-1', ownerId: 'pm-1', priority: 'P1', source },
      },
    },
  ]);
  expect(asked[0]?.openCases).toEqual([
    { number: 'CS-0001', title: 'Open one', projectId: 'CLIENTA-ES-MAD-001' },
  ]);
});

it('gives a task without a day in the letter one week', async () => {
  const { written, kernel } = set([letter('1')]);
  const task = { kind: 'task', projectId: 'CLIENTA-ES-MAD-001', title: 'Send the plan', due: null };
  await letterProposalsJob(kernel, fakeLetterReader(() => task).reader)(now);
  expect(written[0]?.input).toMatchObject({
    targetCommand: 'work.action.create',
    input: { due: '2026-12-31', owner: { userId: 'pm-1' } },
  });
});

it.each([
  ['a store we do not have', { ...aCase, projectId: 'CLIENTB-ES-MAD-001' }],
  ['a store without a PM', { ...aCase, projectId: 'CLIENTA-ES-MAD-002' }],
  ['nothing', { kind: 'nothing' }],
])('proposes nothing for %s, and does not ask again', async (_what, answer) => {
  const { written, kernel } = set([letter('1')]);
  const { asked, reader } = fakeLetterReader(() => answer);
  const run = letterProposalsJob(kernel, reader);
  expect(await run(now)).toMatchObject({ proposed: 0, nothing: 1 });
  await run(now);
  expect(asked).toHaveLength(1);
  expect(written).toEqual([]);
});

it('refuses P0 and any other shape; a failed letter holds up no other and is read again', async () => {
  const { written, kernel } = set([letter('1'), letter('2'), letter('3')]);
  const { asked, reader } = fakeLetterReader((q) => {
    if (q.letter.subject === 'Letter 1') return { ...aCase, priority: 'P0' };
    if (q.letter.subject === 'Letter 2') throw new Error('the provider is away');
    return aCase;
  });
  const run = letterProposalsJob(kernel, reader);
  expect(await run(now)).toEqual({ proposed: 1, nothing: 0, failed: 2 });
  expect(written).toHaveLength(1);
  await run(now);
  expect(asked.filter((q) => q.letter.subject === 'Letter 2')).toHaveLength(2);
});

it('leaves alone our own letters, old ones, and those with a proposal, also a decided one', async () => {
  const old = { receivedAt: new Date('2026-12-10T10:00:00Z') };
  const { kernel } = set([letter('1', { direction: 'out' }), letter('2', old), letter('3')], ['case_mail:3']);
  const { asked, reader } = fakeLetterReader(() => aCase);
  await letterProposalsJob(kernel, reader)(now);
  expect(asked).toEqual([]);
});
