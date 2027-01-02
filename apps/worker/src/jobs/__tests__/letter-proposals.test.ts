// D-07, E7: what the central agent may do with a letter, whatever the model answers. Invented letters and stores.
import writeExcelFile from 'write-excel-file/node';
import { describe, expect, it } from 'vitest';
import { Conflict } from '@ocs/core/kernel';
import { fakeLetterReader, ReaderError } from '../../adapters/letter-reader/index.ts';
import { letterProposalsJob } from '../letter-proposals.ts';

const now = new Date('2026-12-24T10:00:00Z');
const letter = (id: string, more: Record<string, unknown> = {}) => ({
  ...{ id, direction: 'in', subject: `Letter ${id}`, body: 'Text' },
  ...{ sentAt: new Date('2026-12-23T10:00:00Z'), receivedAt: new Date('2026-12-23T10:02:00Z'), ...more },
});
const store = { clientId: 'client-1', countryCode: 'ES', name: 'Store', cityName: 'Madrid' };
const sites = [
  { ...store, id: 'site-1', projectId: 'CLIENTA-ES-MAD-001', pmId: 'pm-1' },
  { ...store, id: 'site-2', projectId: 'CLIENTA-ES-MAD-002', pmId: null },
];

const requestId = '33333333-0000-4000-8000-000000000000';
const empty = (field: string, format: string, more: Record<string, unknown> = {}) => ({
  ...{ label: `Question ${field}`, format, tool: 'forms.answer.propose', by: 'you', waiting: 0 },
  ...{ input: { requestId, field }, ...more },
});
const emptyFields = [
  empty('height', 'number, 0 or more'),
  empty('network', 'yes | no | tbc'),
  empty('waits', 'text', { waiting: 1 }),
  empty('site_contact', 'text'),
  empty('mail', 'e-mail address'),
  empty('drawing', '{status: included}'),
  empty('po', 'the fields of the tool', { tool: 'commercial.record.propose' }),
];

function set(
  letters: unknown[],
  decided: string[] = [],
  refuse = '',
  recorded: unknown[] = [],
  compliance: unknown = { scope: 'site', records: [] },
) {
  const written: { command: string; input: Record<string, unknown> }[] = [];
  const kernel = {
    read: (
      query: { name: string },
      actor: unknown,
      input: { state?: string; fileId?: string; siteId?: string },
    ) => {
      expect(actor).toMatchObject({ kind: 'system', via: 'ai-central' });
      const proposals = (input.state === 'decided' ? decided : []).map((ref) => ({ source: { ref } }));
      return Promise.resolve(
        {
          'cases.mailFile.read': {
            objectKey: `key-${input.fileId ?? ''}`,
            name: 'plan.xlsx',
            mimeType: XLSX,
          },
          ...{ 'work.proposal.list': proposals, 'cases.mailInbox.read': letters, 'org.site.list': sites },
          'commercial.site.read': input.siteId === 'site-2' ? recorded : [],
          'commercial.countryCompliance.read': compliance,
          'work.openFields.read': { stores: [{ fields: emptyFields }] },
          'cases.caseList.read': [
            { id: 'case-1', number: 'CS-0001', title: 'Open one', status: 'triage', siteId: 'site-1' },
            { number: 'CS-0002', title: 'Closed one', status: 'closed', siteId: 'site-1' },
          ],
          'work.action.list': [
            { id: '11111111-aaaa', siteId: 'site-1', title: 'Send the drawing' },
            { id: '22222222-bbbb', siteId: null, title: 'About no store' },
          ],
        }[query.name],
      );
    },
    execute: (command: { name: string }, _actor: unknown, input: Record<string, unknown>) => {
      if (refuse && command.name === refuse) return Promise.reject(new Conflict('refused'));
      written.push({ command: command.name, input });
      return Promise.resolve({ id: `made-${String(written.length)}` });
    },
  } as unknown as Parameters<typeof letterProposalsJob>[0];
  return { written, kernel };
}
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const found = (...findings: unknown[]) => ({ findings });
const aCase = {
  ...{ kind: 'case', projectId: 'CLIENTA-ES-MAD-001', title: 'Counts are zero' },
  ...{ priority: 'P1', type: 'data' },
};

it("proposes a case for the store's PM, and nothing but proposals", async () => {
  const { written, kernel } = set([letter('1')]);
  const { asked, reader } = fakeLetterReader(() => found(aCase));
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
  await letterProposalsJob(kernel, fakeLetterReader(() => found(task)).reader)(now);
  expect(written[0]?.input).toMatchObject({
    targetCommand: 'work.action.create',
    input: { due: '2026-12-31', owner: { userId: 'pm-1' } },
  });
});

it.each([
  ['a store we do not have', { ...aCase, projectId: 'CLIENTB-ES-MAD-001' }],
  ['a store without a PM', { ...aCase, projectId: 'CLIENTA-ES-MAD-002' }],
  ['nothing', undefined],
])('proposes nothing for %s, and does not ask again', async (_what, answer) => {
  const { written, kernel } = set([letter('1')]);
  const { asked, reader } = fakeLetterReader(() => (answer ? found(answer) : found()));
  const run = letterProposalsJob(kernel, reader);
  expect(await run(now)).toMatchObject({ proposed: 0, nothing: 1 });
  await run(now);
  expect(asked).toHaveLength(1);
  expect(written).toEqual([]);
});

it('refuses P0 and any other shape; a failed letter holds up no other and is read again', async () => {
  const { written, kernel } = set([letter('1'), letter('2'), letter('3')]);
  const { asked, reader } = fakeLetterReader((q) => {
    if (q.letter.subject === 'Letter 1') return found({ ...aCase, priority: 'P0' });
    if (q.letter.subject === 'Letter 2') throw new Error('the provider is away');
    return found(aCase);
  });
  const run = letterProposalsJob(kernel, reader);
  expect(await run(now)).toEqual({ proposed: 1, nothing: 0, failed: 2 });
  expect(written).toHaveLength(1);
  await run(now);
  expect(asked.filter((q) => q.letter.subject === 'Letter 2')).toHaveLength(2);
});

it('leaves a letter to people after three wrong answers, but never because the provider was away', async () => {
  const { kernel } = set([letter('1'), letter('2')]);
  const { asked, reader } = fakeLetterReader((q) => {
    if (q.letter.subject === 'Letter 1') return 'no findings here';
    throw new ReaderError('the AI provider did not answer', true);
  });
  const run = letterProposalsJob(kernel, reader);
  for (let i = 0; i < 5; i += 1) await run(now);
  const times = (subject: string) => asked.filter((q) => q.letter.subject === subject).length;
  expect([times('Letter 1'), times('Letter 2')]).toEqual([3, 5]);
});

it('leaves alone our own letters, old ones, and those with a proposal, also a decided one', async () => {
  const old = { receivedAt: new Date('2026-12-10T10:00:00Z') };
  const { kernel } = set([letter('1', { direction: 'out' }), letter('2', old), letter('3')], ['case_mail:3']);
  const { asked, reader } = fakeLetterReader(() => found(aCase));
  await letterProposalsJob(kernel, reader)(now);
  expect(asked).toEqual([]);
});

const store1 = 'CLIENTA-ES-MAD-001';
const several = [
  { kind: 'sensor_count', projectId: store1, value: '6' },
  { kind: 'installation_date', projectId: store1, value: '2027-01-20' },
  { kind: 'note', projectId: 'CLIENTA-ES-MAD-002', body: 'The loading dock closes at 18:00.' },
  { kind: 'task', projectId: store1, title: 'Send the plan', due: '2026-12-28' },
];

it('enters everything one letter says: facts as stated, a note and a task as proposals', async () => {
  const { written, kernel } = set([letter('1')]);
  const { reader } = fakeLetterReader(() => found(...several));
  expect(await letterProposalsJob(kernel, reader)(now)).toEqual({ proposed: 4, nothing: 0, failed: 0 });
  const stated = { siteId: 'site-1', sourceKind: 'email', sourceRef: 'case_mail:1', statedOn: '2026-12-23' };
  expect(written).toMatchObject([
    { command: 'lifecycle.storeFact.record', input: { ...stated, fact: 'sensor_count', value: '6' } },
    { command: 'lifecycle.storeFact.record', input: { ...stated, fact: 'installation_date' } },
    // A note needs no owner, so also a store without a PM gets it.
    { command: 'work.proposal.create', input: { siteId: 'site-2', targetCommand: 'work.note.save' } },
    { command: 'work.proposal.create', input: { siteId: 'site-1', input: { due: '2026-12-28' } } },
  ]);
});

it('D-103: the types of the cameras go with their number; types that do not fit are left out', async () => {
  const count = (type: string, n: number) => ({
    ...{ kind: 'sensor_count', projectId: store1, value: '6' },
    sensors: [{ type, count: n }],
  });
  const { written, kernel } = set([letter('1')]);
  const { reader } = fakeLetterReader(() => found(count('G6-W', 6), count('G6', 4), count('X1', 6)));
  await letterProposalsJob(kernel, reader)(now);
  expect(written.map((w) => (w.input as { sensors?: unknown }).sensors)).toEqual([
    [{ type: 'G6-W', count: 6 }],
    undefined,
    undefined,
  ]);
});

it('one finding OCS refuses does not hold up the others, and the letter is not read again', async () => {
  const { written, kernel } = set([letter('1')], [], 'lifecycle.storeFact.record');
  const { asked, reader } = fakeLetterReader(() => found(...several));
  const run = letterProposalsJob(kernel, reader);
  expect(await run(now)).toEqual({ proposed: 2, nothing: 0, failed: 0 });
  expect(written).toHaveLength(2);
  await run(now);
  expect(asked).toHaveLength(1);
});

it('D-91: a status, an installation, a case that moves on and a task that is done become proposals', async () => {
  const { written, kernel } = set([letter('1')]);
  const on = { projectId: store1 };
  const { asked, reader } = fakeLetterReader(() =>
    found(
      { ...on, kind: 'store_status', status: 'on_hold', reason: 'The opening moved' },
      { ...on, kind: 'installed', doneOn: '2026-12-22' },
      { ...on, kind: 'case_status', number: 'CS-0001', status: 'waiting', waitingOn: 'client' },
      { ...on, kind: 'task_done', task: '11111111' },
      // Not of this store, or not open: dropped.
      { ...on, kind: 'case_status', number: 'CS-0099', status: 'resolved', waitingOn: null },
      { ...on, kind: 'task_done', task: '22222222' },
    ),
  );
  expect(await letterProposalsJob(kernel, reader)(now)).toMatchObject({ proposed: 4 });
  expect(asked[0]?.openTasks).toEqual([{ ref: '11111111', title: 'Send the drawing', projectId: store1 }]);
  expect(written.map((x) => [x.input.targetCommand, x.input.input])).toEqual([
    ['org.site.setStatus', { siteId: 'site-1', status: 'on_hold', reason: 'The opening moved' }],
    [
      'lifecycle.step.record',
      {
        ...{ siteId: 'site-1', step: 'installed', doneOn: '2026-12-22', withEarlier: true },
        ...{ evidenceKind: 'email', evidence: 'Letter 1 (case_mail:1)' },
      },
    ],
    ['cases.caseStatus.set', { caseId: 'case-1', status: 'waiting', waitingOn: 'client' }],
    ['work.action.complete', { actionId: '11111111-aaaa' }],
  ]);
});

it('answers the empty questions of the store a letter names, each on its own', async () => {
  const { written, kernel } = set([letter('1', { body: 'About CLIENTA-ES-MAD-001: 3.2 m.' }), letter('2')]);
  const answer = (ref: string, value: string, projectId = store1) => ({
    ...{ kind: 'answer', projectId, field: `33333333:${ref}`, value },
  });
  const { asked, reader } = fakeLetterReader(({ letter: l }) =>
    l.subject === 'Letter 2'
      ? found(answer('height', '3'))
      : found(
          answer('height', '3.2'),
          answer('network', 'yes'),
          // Not asked for, or of another store: dropped.
          answer('site_contact', 'Somebody'),
          answer('height', '4', 'CLIENTA-ES-MAD-002'),
        ),
  );
  expect(await letterProposalsJob(kernel, reader)(now)).toMatchObject({ proposed: 2, nothing: 1 });
  expect(asked.map((q) => q.emptyFields.map((f) => f.ref))).toEqual([
    ['33333333:height', '33333333:network'],
    // It names no store, so nothing is compared and an answer goes nowhere.
    [],
  ]);
  expect(asked[0]?.emptyFields[0]).not.toHaveProperty('requestId');
  const from = { requestId, sourceMessage: 'Letter 1 (case_mail:1)' };
  expect(written).toEqual([
    { command: 'forms.answer.propose', input: { ...from, answers: [{ field: 'height', value: 3.2 }] } },
    { command: 'forms.answer.propose', input: { ...from, answers: [{ field: 'network', value: 'yes' }] } },
  ]);
});

it('reads the Excel file of a letter with it; a file that cannot be read never holds up the letter', async () => {
  const file = (id: string, mimeType = XLSX, sizeBytes = 5000) => ({ id, mimeType, sizeBytes });
  const { written, kernel } = set([
    letter('1', {
      files: [file('gone'), file('photo', 'image/jpeg'), file('huge', XLSX, 9e7), file('plan')],
    }),
  ]);
  const plan = await writeExcelFile([[{ value: 'CLIENTA-ES-MAD-001' }, { value: 'zero counts' }]]).toBuffer();
  const opened: string[] = [];
  const store = {
    get: (key: string) => {
      opened.push(key);
      return key === 'key-plan' ? Promise.resolve(new Uint8Array(plan)) : Promise.reject(new Error('gone'));
    },
  };
  const { asked, reader } = fakeLetterReader(() => found(aCase));
  expect(await letterProposalsJob(kernel, reader, store)(now)).toEqual({
    proposed: 1,
    nothing: 0,
    failed: 0,
  });
  expect(opened).toEqual(['key-gone', 'key-plan']);
  expect(asked[0]?.letter.files).toMatchObject([
    { name: 'plan.xlsx', text: expect.stringContaining('CLIENTA-ES-MAD-001 | zero counts') as string },
  ]);
  // The store is named only in the file, and its empty fields go along all the same.
  expect(asked[0]?.emptyFields.length).toBeGreaterThan(0);
  expect(written).toHaveLength(1);
});

describe('a purchase order in a letter', () => {
  const po = {
    ...{ kind: 'client_po', projectId: 'CLIENTA-ES-MAD-001', otherStores: ['CLIENTA-ES-MAD-002'] },
    ...{ number: 'PO-TEST-1', date: '2026-12-22', amount: '1250.00', currency: 'EUR', part: 'all' },
  };
  const read = async (answer: unknown, recorded: unknown[] = []) => {
    const { written, kernel } = set([letter('1')], [], '', recorded);
    const run = await letterProposalsJob(kernel, fakeLetterReader(() => found(answer)).reader)(now);
    return { written, run };
  };

  it('becomes a record to confirm, and the other stores a proposal to link them', async () => {
    const { written, run } = await read(po);
    expect(run).toMatchObject({ proposed: 1 });
    expect(written).toEqual([
      {
        command: 'commercial.record.propose',
        input: {
          ...{
            siteId: 'site-1',
            kind: 'client_po',
            reference: 'PO-TEST-1',
            recordDate: '2026-12-22',
            part: 'all',
          },
          ...{ money: { amount: '1250.00', currency: 'EUR' }, sourceRef: 'Letter 1 (case_mail:1)' },
        },
      },
      {
        command: 'work.proposal.create',
        input: {
          ...{ siteId: 'site-1', targetCommand: 'commercial.record.linkSites' },
          ...{
            input: { recordId: 'made-1', siteIds: ['site-2'] },
            source: { kind: 'mail', ref: 'case_mail:1' },
          },
        },
      },
    ]);
  });

  it('names another currency for the person, and takes the day of the letter when the PO has none', async () => {
    const { written } = await read({ ...po, otherStores: [], currency: 'GBP', date: null });
    expect(written).toHaveLength(1);
    expect(written[0]?.input).toMatchObject({
      recordDate: '2026-12-23',
      sourceRef: 'Letter 1 (case_mail:1); amount in the PO: 1250.00 GBP',
    });
    expect(written[0]?.input).not.toHaveProperty('money');
  });

  it('is left to people when it is recorded on one of its stores, or covers a store OCS does not have', async () => {
    const known = await read(po, [{ kind: 'client_po', reference: 'po-test-1 ' }]);
    expect(known).toMatchObject({ written: [], run: { nothing: 1 } });
    const unknown = await read({ ...po, otherStores: ['CLIENTA-ES-MAD-009'] });
    expect(unknown).toMatchObject({ written: [], run: { nothing: 1 } });
  });
});

describe('a DPIA or LPA in a letter', () => {
  const lpa = {
    ...{ kind: 'approval', projectId: 'CLIENTA-ES-MAD-002', approval: 'lpa', covers: 'country' },
    ...{ status: 'approved', reference: 'LPA-TEST-1', date: '2026-12-21' },
  };
  const dpia = { ...lpa, approval: 'dpia', covers: 'store', reference: 'DPIA-TEST-1', date: null };
  const read = async (answer: unknown, compliance?: unknown, recorded: unknown[] = []) => {
    const { written, kernel } = set([letter('1')], [], '', recorded, compliance);
    await letterProposalsJob(kernel, fakeLetterReader(() => found(answer)).reader)(now);
    return written;
  };
  const country = (...records: unknown[]) => ({ scope: 'country', records });
  const record = {
    countryCode: 'ES',
    kind: 'lpa',
    status: 'pending',
    confirmed: true,
    recordDate: '2026-12-01',
  };

  it('becomes a record for the country where the client agrees it per country', async () => {
    expect(await read(lpa, country(record))).toEqual([
      {
        command: 'commercial.country.propose',
        input: {
          ...{ clientId: 'client-1', countryCode: 'ES', kind: 'lpa', status: 'approved' },
          ...{ reference: 'LPA-TEST-1', recordDate: '2026-12-21', sourceRef: 'Letter 1 (case_mail:1)' },
        },
      },
    ]);
  });

  it('becomes a record on the store where the client agrees it per store', async () => {
    expect(await read(dpia)).toEqual([
      {
        command: 'commercial.record.propose',
        input: {
          ...{ siteId: 'site-2', kind: 'dpia', status: 'approved', recordDate: '2026-12-23' },
          sourceRef: 'Letter 1 (case_mail:1); document DPIA-TEST-1',
        },
      },
    ]);
  });

  it.each([
    ['the text speaks of a country and the client agrees per store', lpa, undefined, []],
    ['the text speaks of a store and the client agrees per country', dpia, country(), []],
    ['an LPA of one store', { ...lpa, covers: 'store' }, undefined, []],
    ['OCS has the same status', lpa, country({ ...record, status: 'approved', confirmed: false }), []],
    [
      'a confirmed approval stands',
      { ...lpa, status: 'rejected' },
      country({ ...record, status: 'approved' }),
      [],
    ],
    ['OCS has a later status', lpa, country({ ...record, status: 'rejected', recordDate: '2026-12-22' }), []],
    ['the store has it', dpia, undefined, [{ ...record, kind: 'dpia', status: 'approved' }]],
  ])('is left out: %s', async (_why, answer, compliance, recorded) => {
    expect(await read(answer, compliance, recorded)).toEqual([]);
  });
});
