// D-88: what the central agent reads of a submitted form and what it enters. Invented form, store and answers.
import { expect, it } from 'vitest';
import { fakeLetterReader } from '../../adapters/letter-reader/index.ts';
import { formFindingHandlers } from '../form-findings.ts';

const now = new Date('2026-12-24T10:00:00Z');
const day = (n: number) => `2026-12-${String(n)}T09:00:00.000Z`;
const site = {
  id: 'site-1',
  projectId: 'CLIENTA-ES-MAD-001',
  name: 'Store',
  cityName: 'Madrid',
  pmId: 'pm-1',
};
const field = (key: string, value: unknown, at: string, more: object = {}) => ({
  ...{ key, labelEn: key, type: 'text', applies: true, comments: [], answer: { value, at, via: 'link' } },
  ...more,
});
const comment = { side: 'market', body: 'Only before 9:00', at: day(20) };
const form = (submitted: string[]) => ({
  ...{ id: 'request-1', siteId: 'site-1', template: { name: 'Market Input' } },
  fields: [
    field('opening_hours', '10-22', day(20), { comments: [comment, { ...comment, side: 'vionvision' }] }),
    field('onsite_contact_name', 'Person Example', day(20)),
    field('it_mail', 'person@example.test', day(20), { type: 'email' }),
    field('not_asked', 'x', day(20), { applies: false }),
    field('ceiling', '3.4', day(23)),
  ],
  // Newest first; a change after a submission is a revision with its fields.
  revisions: submitted.map((at, i) => ({ revision: submitted.length - i, at, changes: [] })),
});

function set(of: object) {
  const written: { command: string; input: Record<string, unknown> }[] = [];
  const kernel = {
    read: (q: { name: string }) =>
      Promise.resolve(
        {
          'forms.request.read': of,
          'org.site.list': [site],
          'cases.caseList.read': [],
          'work.action.list': [],
        }[q.name],
      ),
    execute: (command: { name: string }, actor: unknown, input: Record<string, unknown>) => {
      expect(actor).toMatchObject({ via: 'ai-central' });
      written.push({ command: command.name, input });
      return Promise.resolve({});
    },
  } as unknown as Parameters<typeof formFindingHandlers>[0];
  return { written, kernel };
}
const event = {
  ...{ id: 'e', eventType: 'forms.request.submitted', clientId: 'client-1', attempts: 0 },
  payload: { requestId: 'request-1', revision: 1 },
};
const task = { kind: 'task', projectId: site.projectId, title: 'Book the early slot', due: null };
const sensors = { kind: 'sensor_count', projectId: site.projectId, value: '6' };

it('sends the answers and the comments of the market, never the people named in the form', async () => {
  const { written, kernel } = set(form([day(23)]));
  const { asked, reader } = fakeLetterReader(() => ({ findings: [task, sensors] }));
  await formFindingHandlers(kernel, reader, () => now)['forms.request.submitted']?.(event);
  expect(asked[0]?.letter.body.split('\n')).toEqual([
    'opening_hours: 10-22',
    'opening_hours, comment: Only before 9:00',
    'ceiling: 3.4',
  ]);
  expect(asked[0]?.stores.map((s) => s.projectId)).toEqual([site.projectId]);
  const ref = 'form_request:request-1';
  expect(written).toMatchObject([
    { command: 'work.proposal.create', input: { source: { kind: 'form', ref }, input: { source: { ref } } } },
    { command: 'lifecycle.storeFact.record', input: { sourceKind: 'record', sourceRef: ref, value: '6' } },
  ]);
});

it('reads of a form sent again only what is new since the last time', async () => {
  const { kernel } = set(form([day(24), day(21)]));
  const { asked, reader } = fakeLetterReader(() => ({ findings: [] }));
  await formFindingHandlers(kernel, reader, () => now)['forms.request.submitted']?.(event);
  expect(asked[0]?.letter.body).toBe('ceiling: 3.4');
});

it('another shape of answer is an error, so that the outbox tries again; nothing is written', async () => {
  const { written, kernel } = set(form([day(23)]));
  const { reader } = fakeLetterReader(() => ({ findings: [{ ...task, kind: 'send_mail' }] }));
  await expect(
    formFindingHandlers(kernel, reader, () => now)['forms.request.submitted']?.(event),
  ).rejects.toThrow();
  expect(written).toEqual([]);
});

it('leaves a form alone that was submitted long before the agent was switched on', async () => {
  const { written, kernel } = set(form([day(10)]));
  const { asked, reader } = fakeLetterReader(() => ({ findings: [task] }));
  await formFindingHandlers(kernel, reader, () => now)['forms.request.submitted']?.(event);
  expect(asked).toEqual([]);
  expect(written).toEqual([]);
});
