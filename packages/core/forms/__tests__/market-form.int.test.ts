// MI-5 (D-37 decision 1, D-70 (2)) — the market reads and fills only its own stores' forms: no internal question, no
// other country, nothing switched off; "fill for all" never overwrites. Anonymised data only.
import { randomBytes, randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import type { Actor } from '@ocs/contracts';
import { aStaffActor, countRows, createTestDatabase, type TestDatabase } from '@ocs/testing';
import {
  Conflict,
  Forbidden,
  NotFound,
  openTestKernel,
  RuleViolation,
  systemActor,
  ValidationFailed,
  type TestKernel,
} from '../../kernel/index.ts';
import { saveNetwork, setClientNetwork } from '../../devices/index.ts';
import { confirmFile } from '../../files/index.ts';
import { createClient, createPartner, createSite, siteList } from '../../org/index.ts';
import {
  addFormComment,
  addMarketComment,
  addMarketFile,
  confirmMarketCode,
  createMarketLink,
  createTemplate,
  marketActor,
  installationChecklist,
  marketFilePolicy,
  marketForms,
  openRequest,
  requestForm,
  requestMarketCode,
  reviewRequest,
  revisionFile,
  marketWorkbook,
  compareWorkbook,
  saveWorkbook,
  saveAnswers,
  saveMarketAnswers,
  setUpField,
  submitMarketForm,
  takeBackMarketFile,
} from '../index.ts';

const staff = aStaffActor({ roles: ['director'] });
const system = systemActor('market-link');
let testDb: TestDatabase;
let t: TestKernel;
let market: Actor;
const requests: string[] = [];
const field = (key: string, more: Record<string, unknown> = {}) => ({
  key,
  section: 'A1',
  labelEn: key,
  labelZh: key,
  type: 'text',
  requirement: 'required',
  answeredBy: 'market',
  ...more,
});
const save = (n: number, answers: Record<string, unknown>, onlyEmpty = false) =>
  t.kernel.execute(
    saveMarketAnswers,
    market,
    {
      requestId: requests[n],
      answers: Object.entries(answers).map(([key, value]) => ({ field: key, value })),
      onlyEmpty,
    },
    'test',
  );
const staffForm = (n: number) => t.kernel.read(requestForm, staff, { requestId: requests[n] });

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  t = await openTestKernel(testDb.url);
  const commands = [createClient, createSite, createTemplate, openRequest, setUpField, saveAnswers];
  t.grant(
    staff,
    ...commands.map((c) => c.permission),
    createMarketLink.permission,
    requestForm.permission,
    siteList.permission,
  );
  t.grant(system, requestMarketCode.permission, confirmMarketCode.permission, marketActor.permission);
  const { id: clientId } = await t.kernel.execute(
    createClient,
    staff,
    { shortCode: 'CLIENTA', name: 'Client A' },
    'test',
  );
  const fields = [
    field('contact'),
    field('sensors', { answeredBy: 'vionvision' }),
    field('parking'),
    field('photos', { type: 'attachment_slot', requirement: 'optional' }),
    field('ladder', { type: 'checklist_item', section: 'C', dueOffset: 'd_minus_2' }),
  ];
  const { id: templateId } = await t.kernel.execute(
    createTemplate,
    staff,
    { name: 'Market Input', version: 1, fields },
    'test',
  );
  // Two stores in Spain, one in France.
  for (const [countryCode, cityCode] of [
    ['ES', 'MAD'],
    ['ES', 'BCN'],
    ['FR', 'PAR'],
  ]) {
    const place = { clientId, countryCode, cityCode, cityName: 'City', name: 'Store', standard: 'S' };
    const { id: siteId } = await t.kernel.execute(createSite, staff, place, 'test');
    const { id } = await t.kernel.execute(openRequest, staff, { siteId, templateId }, 'test');
    requests.push(id);
    if (cityCode === 'MAD')
      await t.kernel.execute(
        setUpField,
        staff,
        {
          siteId,
          requestId: id,
          field: 'parking',
          appliesTo: 'market',
          setting: 'off',
          reason: 'Internal reason',
        },
        'test',
      );
  }
  const lastDay = new Date(Date.now() + 90 * 86_400_000).toISOString().slice(0, 10);
  const link = { clientId, countryCode: 'ES', lastDay, emailDomains: ['example.test'] };
  const { token } = await t.kernel.execute(createMarketLink, staff, link, 'test');
  const email = 'person01@example.test';
  const { code } = await t.kernel.execute(
    requestMarketCode,
    system,
    { token, name: 'Person 01', email },
    'test',
  );
  const { session } = await t.kernel.execute(confirmMarketCode, system, { token, email, code }, 'test');
  const actor = await t.kernel.read(marketActor, system, { session: session?.token });
  if (!actor) throw new Error('no market session');
  market = actor;
  t.grant(market, marketForms.permission, saveMarketAnswers.permission);
  t.grant(market, addMarketFile.permission, takeBackMarketFile.permission);
  t.grant(market, submitMarketForm.permission, addMarketComment.permission);
  t.grant(staff, confirmFile.permission, reviewRequest.permission, addFormComment.permission);
});

afterAll(async () => {
  await t.close();
  await testDb.drop();
});

it('shows the stores of its country with the questions it answers, and no reason or staff id', async () => {
  const page = await t.kernel.read(marketForms, market, {});
  expect(page.stores.map((s) => s.projectId)).toEqual(['CLIENTA-ES-BCN-001', 'CLIENTA-ES-MAD-001']);
  for (const store of page.stores) {
    expect(store.forms.map((f) => f.fields.map((x) => x.key))).toEqual([['contact', 'photos', 'ladder']]);
    expect(store.forms[0]).toMatchObject({ name: 'Market Input', progress: { answered: 0, required: 2 } });
  }
  expect(JSON.stringify(page)).not.toContain('Internal reason');
  expect(JSON.stringify(page)).not.toContain(staff.id);
});

it('saves under the person; other countries, internal and switched-off questions are refused', async () => {
  expect(await save(0, { contact: 'Store manager' })).toEqual({ saved: 1, kept: [], status: 'in_progress' });
  expect(
    await countRows(testDb.url, `form_answer WHERE answered_via = 'link' AND answered_by = $1`, [market.id]),
  ).toBe(1);
  expect(
    await countRows(testDb.url, `audit_event WHERE actor_kind = 'market' AND actor_id = $1`, [market.id]),
  ).toBe(1);
  await expect(save(2, { contact: 'x' })).rejects.toBeInstanceOf(NotFound);
  await expect(save(0, { sensors: 'x' })).rejects.toBeInstanceOf(ValidationFailed);
  await expect(save(0, { parking: 'x' })).rejects.toBeInstanceOf(ValidationFailed);
});

it('"fill for all" fills the empty store and keeps the answered one', async () => {
  expect(await save(0, { contact: 'Market team' }, true)).toMatchObject({ saved: 0, kept: ['contact'] });
  expect(await save(1, { contact: 'Market team' }, true)).toMatchObject({ saved: 1, kept: [] });
  const form = await staffForm(0);
  expect(form.fields.find((f) => f.key === 'contact')?.answer).toMatchObject({
    value: 'Store manager',
    via: 'link',
  });
});

it('"later, does not block" counts only once staff agree (D-70 (2))', async () => {
  const later = { on: '2027-01-15', blocks: false };
  // The browser cannot agree for the PM.
  await save(0, { ladder: { done: false, later: { ...later, agreed: true } } });
  expect((await staffForm(0)).missing).toContain('ladder');
  const agree = { requestId: requests[0], answers: [{ field: 'ladder', value: { done: false, later } }] };
  await t.kernel.execute(saveAnswers, staff, agree, 'test');
  expect((await staffForm(0)).missing).not.toContain('ladder');
});

const addPhoto = (n: number, key: string, more: Record<string, unknown> = {}) =>
  t.kernel.execute(
    addMarketFile,
    market,
    {
      requestId: requests[n],
      field: key,
      objectKey: `market/${randomUUID()}`,
      sha256: randomBytes(32).toString('hex'),
      sizeBytes: 10,
      mimeType: 'image/jpeg',
      originalName: 'photo.jpg',
      ...more,
    },
    'test',
  );
const filesOn = async (key: string) => {
  const f = (await staffForm(0)).fields.find((x) => x.key === key);
  return { status: (f?.answer?.value as { status?: string } | undefined)?.status, files: f?.files };
};

it('MI-5: sends files for a question; they wait for a person, and one sent by mistake is taken back', async () => {
  const { id: photo } = await addPhoto(0, 'photos');
  expect(await filesOn('photos')).toEqual({
    status: 'included',
    files: [{ id: photo, name: 'photo.jpg', sizeBytes: 10, confirmed: false }],
  });
  const takeBack = (fileId: string) =>
    t.kernel.execute(takeBackMarketFile, market, { requestId: requests[0], fileId }, 'test');
  await takeBack(photo);
  expect(await filesOn('photos')).toEqual({ status: 'to_be_provided', files: [] });
  expect(await countRows(testDb.url, 'stored_file WHERE id = $1 AND archived_at IS NOT NULL', [photo])).toBe(
    1,
  );

  const { id: ladder } = await addPhoto(0, 'ladder');
  await t.kernel.execute(confirmFile, staff, { fileId: ladder }, 'test');
  await expect(takeBack(ladder)).rejects.toBeInstanceOf(RuleViolation);
  const page = await t.kernel.read(marketForms, market, {});
  const seen = page.stores.flatMap((s) => s.forms.flatMap((f) => f.fields.flatMap((x) => x.files)));
  expect(seen).toEqual([{ id: ladder, name: 'photo.jpg', sizeBytes: 10, confirmed: true }]);
});

it('MI-5: refuses files elsewhere, of other types, twice, too big or too many', async () => {
  for (const [n, key] of [
    [2, 'photos'],
    [0, 'contact'],
    [0, 'sensors'],
    [0, 'parking'],
  ] as const)
    await expect(addPhoto(n, key), key).rejects.toBeInstanceOf(NotFound);
  await expect(addPhoto(0, 'photos', { mimeType: 'text/html' })).rejects.toBeInstanceOf(RuleViolation);
  await expect(addPhoto(0, 'photos', { sizeBytes: 26 * 1024 * 1024 })).rejects.toThrow();
  const sha256 = 'a'.repeat(64);
  await addPhoto(0, 'photos', { sha256 });
  await expect(addPhoto(0, 'photos', { sha256 })).rejects.toBeInstanceOf(Conflict);
  for (let n = 1; n < 20; n++) await addPhoto(0, 'photos');
  await expect(addPhoto(0, 'photos')).rejects.toBeInstanceOf(RuleViolation);
});

const submit = () => t.kernel.execute(submitMarketForm, market, { requestId: requests[1] }, 'test');
const review = (decision: string, toFix: { field: string; body: string }[] = [], actor = staff) =>
  t.kernel.execute(reviewRequest, actor, { requestId: requests[1], decision, toFix }, 'test');
const staffSave = (value: string, reason?: string) =>
  t.kernel.execute(
    saveAnswers,
    staff,
    { requestId: requests[1], answers: [{ field: 'contact', value }], reason },
    'test',
  );
const marketView = async () =>
  (await t.kernel.read(marketForms, market, {})).stores
    .flatMap((s) => s.forms)
    .find((f) => f.requestId === requests[1]);

it('MI-6: submits once nothing required is missing; "later" on a checklist item does not hold it', async () => {
  await expect(submit()).rejects.toBeInstanceOf(RuleViolation);
  await save(1, { contact: 'Store manager' });
  await save(1, { ladder: { done: false, later: { on: '2027-01-15', blocks: true } } });
  const before = await marketView();
  expect(before).toMatchObject({ submitted: false, toSubmit: [], missing: ['ladder'] });
  expect(await submit()).toEqual({ status: 'submitted', revision: 1 });
  await expect(submit()).rejects.toBeInstanceOf(Conflict);
  const form = await staffForm(1);
  expect(form).toMatchObject({ status: 'submitted', submitted: true, revision: 1 });
  expect(form.revisions).toMatchObject([{ revision: 1, via: 'link', by: 'Person 01', changes: [] }]);
  await expect(
    t.kernel.execute(submitMarketForm, market, { requestId: requests[2] }, 'test'),
  ).rejects.toBeInstanceOf(NotFound);
});

it('MI-6: a change after submission is a revision with its reason, which staff must give', async () => {
  await save(1, { contact: 'New manager' });
  await expect(staffSave('Another manager')).rejects.toBeInstanceOf(ValidationFailed);
  await staffSave('Another manager', 'Told by e-mail, 22 Dec');
  await staffSave('Another manager'); // nothing changes: no revision, no reason asked
  const form = await staffForm(1);
  expect(form.status).toBe('changed_review_needed');
  const change = (old: string, value: string, reason: string | null) => [
    { key: 'contact', old, new: value, reason },
  ];
  expect(form.revisions.map((r) => [r.revision, r.via, r.changes])).toEqual([
    [3, 'staff', change('New manager', 'Another manager', 'Told by e-mail, 22 Dec')],
    [2, 'link', change('Store manager', 'New manager', null)],
    [1, 'link', []],
  ]);
});

it('MI-6: the PM returns it with what to fix; the market answers, submits again, the PM accepts', async () => {
  const fix = [{ field: 'contact', body: 'Add the phone number' }];
  await expect(review('returned')).rejects.toBeInstanceOf(ValidationFailed);
  await expect(review('reviewed', fix)).rejects.toBeInstanceOf(ValidationFailed);
  await expect(review('returned', [{ field: 'sensors', body: 'x' }])).rejects.toBeInstanceOf(
    ValidationFailed,
  );
  await expect(review('reviewed', [], { ...staff, via: 'mcp:test' })).rejects.toBeInstanceOf(Forbidden);
  // Partners are anonymous to clients (CLAUDE.md §3 rule 5): the market would read the name.
  t.grant(staff, createPartner.permission);
  const company = { realName: 'Installer Company 01 Ltd', countryCode: 'ES' };
  await t.kernel.execute(createPartner, staff, company, 'test');
  const named = 'Ask Installer Company 01 for it';
  await expect(review('returned', [{ field: 'contact', body: named }])).rejects.toBeInstanceOf(RuleViolation);
  const comment = { requestId: requests[1], field: 'contact', body: named };
  await expect(t.kernel.execute(addFormComment, staff, comment, 'test')).rejects.toBeInstanceOf(
    RuleViolation,
  );
  await review('returned', fix);
  await t.kernel.execute(
    addMarketComment,
    market,
    { requestId: requests[1], field: 'contact', body: 'Added' },
    'test',
  );
  const page = await marketView();
  expect(page).toMatchObject({ status: 'returned', submitted: false });
  expect(page?.fields.find((f) => f.key === 'contact')?.comments).toMatchObject([
    { side: 'vionvision', body: 'Add the phone number' },
    { side: 'market', body: 'Added' },
  ]);
  expect(JSON.stringify(page)).not.toContain(staff.id);
  await save(1, { contact: 'Manager, +44 20 7946 0000' }); // while returned: part of the next submission
  expect(await submit()).toEqual({ status: 'submitted', revision: 4 });
  await review('reviewed');
  await expect(review('reviewed')).rejects.toBeInstanceOf(Conflict);
  expect((await staffForm(1)).status).toBe('reviewed');
  await expect(
    t.kernel.execute(
      addMarketComment,
      market,
      { requestId: requests[1], field: 'sensors', body: 'x' },
      'test',
    ),
  ).rejects.toBeInstanceOf(ValidationFailed);
});

it("MI-6: a submission's file keeps what was frozen and holds nothing internal", async () => {
  t.grant(staff, revisionFile.permission);
  const file = (revision: number, actor = staff) =>
    t.kernel.read(revisionFile, actor, { requestId: requests[1], revision });
  // An internal answer, changed by staff after the submission: revision 5.
  await t.kernel.execute(
    saveAnswers,
    staff,
    {
      requestId: requests[1],
      answers: [{ field: 'sensors', value: 'Internal answer' }],
      reason: 'Internal reason',
    },
    'test',
  );
  const first = await file(1);
  expect(first).toMatchObject({ projectId: 'CLIENTA-ES-BCN-001', by: 'Person 01', changes: [] });
  expect(first.answers.map((a) => [a.question, a.answer])).toEqual([
    ['contact', 'Store manager'],
    ['ladder', 'Later, on 2027-01-15 (holds the installation)'],
  ]);
  expect((await file(3)).changes).toEqual([
    { question: 'contact', before: 'New manager', after: 'Another manager', reason: '' },
  ]);
  const last = JSON.stringify(await file(5));
  expect(last).toContain('Vionvision');
  for (const internal of ['Internal answer', 'Internal reason', 'sensors', staff.id])
    expect(last).not.toContain(internal);
  await expect(file(9)).rejects.toBeInstanceOf(NotFound);
  await expect(file(1, market)).rejects.toBeInstanceOf(Forbidden);
});

it("MI-6: a market's workbook has one row per store of the country, the latest submission of each", async () => {
  t.grant(staff, marketWorkbook.permission);
  const form = await staffForm(1);
  const clientId = (await t.kernel.read(siteList, staff, {})).find((s) => s.id === form.siteId)?.clientId;
  const book = await t.kernel.read(marketWorkbook, staff, { clientId, countryCode: 'ES' });
  expect(book).toMatchObject({ client: 'CLIENTA', forms: [{ name: 'Market Input v1' }] });
  const [sheet] = book.forms;
  expect(sheet?.questions).toEqual(['contact', 'parking', 'photos', 'ladder']);
  expect(sheet?.stores.map((s) => [s.projectId, s.revision, s.answers[0]])).toEqual([
    ['CLIENTA-ES-BCN-001', 5, 'Manager, +44 20 7946 0000'],
    ['CLIENTA-ES-MAD-001', null, ''], // answered, but not submitted
  ]);
  for (const internal of ['Internal', 'sensors', staff.id, 'CLIENTA-FR'])
    expect(JSON.stringify(book)).not.toContain(internal);
  await expect(t.kernel.read(marketWorkbook, market, { clientId, countryCode: 'ES' })).rejects.toBeInstanceOf(
    Forbidden,
  );
});

it('MI-6: a returned workbook shows what it would change, and saves only what a person chose', async () => {
  t.grant(staff, compareWorkbook.permission, saveWorkbook.permission);
  const bcn = await staffForm(1);
  const clientId = (await t.kernel.read(siteList, staff, {})).find((s) => s.id === bcn.siteId)?.clientId;
  const book = await t.kernel.read(marketWorkbook, staff, { clientId, countryCode: 'ES' });
  const head = ['Project ID', 'Store', 'City', 'Submission', ...(book.forms[0]?.questions ?? [])];
  const rowOf = (n: number) => {
    const s = book.forms[0]?.stores[n];
    return [
      s?.projectId,
      s?.store,
      s?.city,
      s?.revision ? `R${String(s.revision)}, x` : 'Not submitted',
      ...(s?.answers ?? []),
    ];
  };
  const compare = (...rows: unknown[][]) =>
    t.kernel.read(compareWorkbook, staff, {
      clientId,
      countryCode: 'ES',
      sheets: [
        { name: '1 Market Input v1', rows: [head, ...rows] },
        { name: 'Notes', rows: [['x']] },
      ],
    });
  // As it was given out: nothing to change; the sheet that is not ours is named.
  expect(await compare(rowOf(0), rowOf(1))).toEqual({
    stores: [],
    problems: [{ sheet: 'Notes', projectId: null, question: null, text: null, why: 'sheet_unknown' }],
  });
  // columns: contact, parking, photos, ladder
  const filled = rowOf(0);
  filled[4] = 'New manager';
  filled[7] = 'Later, on 2027-02-01 (does not hold the installation)';
  const wrong = rowOf(1);
  wrong[5] = 'Behind the store'; // switched off for this store
  wrong[7] = 'soon';
  const found = await compare(filled, wrong, filled, ['CLIENTA-FR-PAR-001', '', '', '', 'x']);
  expect(found.stores).toMatchObject([
    {
      requestId: requests[1],
      projectId: 'CLIENTA-ES-BCN-001',
      changes: [
        { field: 'contact', to: 'New manager', newer: false },
        { field: 'ladder', value: { done: false, later: { on: '2027-02-01', blocks: false } } },
      ],
    },
  ]);
  expect(found.problems.map((p) => [p.projectId, p.question, p.why])).toEqual([
    ['CLIENTA-ES-MAD-001', 'parking', 'question_unknown'],
    ['CLIENTA-ES-MAD-001', 'ladder', 'not_readable'],
    ['CLIENTA-ES-BCN-001', null, 'store_twice'],
    ['CLIENTA-FR-PAR-001', null, 'store_unknown'],
    [null, null, 'sheet_unknown'],
  ]);
  const input = { requestId: requests[1], fileName: 'es.xlsx', answers: found.stores[0]?.changes };
  await expect(
    t.kernel.execute(saveWorkbook, { ...staff, via: 'mcp:test' }, input, 'test'),
  ).rejects.toBeInstanceOf(Forbidden);
  expect(await t.kernel.execute(saveWorkbook, staff, input, 'test')).toEqual({ saved: 2 });
  const after = await staffForm(1);
  expect(after.status).toBe('changed_review_needed');
  const answer = (key: string) => after.fields.find((f) => f.key === key)?.answer;
  expect(answer('contact')).toMatchObject({ value: 'New manager', via: 'excel' });
  // As on the market's link, "does not block" waits for a PM.
  expect(answer('ladder')?.value).toMatchObject({ later: { agreed: false } });
  // The same file again changes nothing, and what was compared before no longer fits.
  expect((await compare(filled)).stores).toEqual([]);
  await expect(t.kernel.execute(saveWorkbook, staff, input, 'test')).rejects.toBeInstanceOf(Conflict);
  // An older file: the untouched cell is left alone, a changed one is marked as newer in OCS.
  const old = rowOf(0);
  expect((await compare(old)).stores).toEqual([]);
  old[4] = 'Third person';
  expect((await compare(old)).stores[0]?.changes).toMatchObject([{ field: 'contact', newer: true }]);
});

it('MI-6: a file added or taken back after submission is a revision too, to be reviewed', async () => {
  if (!(await staffForm(1)).submitted) await submit();
  await review('reviewed');
  const start = (await staffForm(1)).revisions[0]?.revision ?? 0;
  const latest = async () => {
    const form = await staffForm(1);
    return { status: form.status, ...form.revisions[0] };
  };
  // Evidence of a checklist item: no answer changes, only the file.
  const { id: fileId } = await addPhoto(1, 'ladder', { originalName: 'ladder.jpg' });
  expect(await latest()).toMatchObject({
    status: 'changed_review_needed',
    revision: start + 1,
    by: 'Person 01',
    changes: [{ key: 'ladder', old: null, new: null, file: { name: 'ladder.jpg', added: true } }],
  });
  const read = { requestId: requests[1], revision: start + 1 };
  expect((await t.kernel.read(revisionFile, staff, read)).changes).toMatchObject([
    { before: '', after: 'File added: ladder.jpg' },
  ]);
  await review('reviewed');
  await t.kernel.execute(takeBackMarketFile, market, { requestId: requests[1], fileId }, 'test');
  expect(await latest()).toMatchObject({
    status: 'changed_review_needed',
    revision: start + 2,
    changes: [{ key: 'ladder', file: { name: 'ladder.jpg', added: false } }],
  });
  // The first file asked for also changes the answer: one revision with both.
  await addPhoto(1, 'photos', { originalName: 'front.jpg' });
  expect(await latest()).toMatchObject({
    revision: start + 3,
    changes: [
      { key: 'photos', new: { status: 'included' } },
      { key: 'photos', file: { name: 'front.jpg', added: true } },
    ],
  });
});

it('a form that Vionvision fills in itself stays unknown to the market', async () => {
  const { id: templateId } = await t.kernel.execute(createTemplate, staff, installationChecklist, 'test');
  const store = await t.kernel.read(requestForm, staff, { requestId: requests[0] });
  const input = { siteId: store.siteId, templateId };
  const { id: requestId } = await t.kernel.execute(openRequest, staff, input, 'test');
  const answer = { done: true, evidence: 'Photo from the crew' };
  await t.kernel.execute(
    saveAnswers,
    staff,
    { requestId, answers: [{ field: 'i_arrived', value: answer }] },
    'test',
  );
  const seen = JSON.stringify(await t.kernel.read(marketForms, market, {}));
  expect(seen).toContain('Market Input');
  for (const hidden of [installationChecklist.name, requestId, 'i_arrived'])
    expect(seen).not.toContain(hidden);
  await expect(t.kernel.execute(submitMarketForm, market, { requestId }, 'test')).rejects.toBeInstanceOf(
    NotFound,
  );
});

it('shows what the firewall of its stores must open, once a list is chosen for the country (I10, D-87)', async () => {
  const firewall = async () => (await t.kernel.read(marketForms, market, {})).firewall;
  expect(await firewall()).toEqual([]);
  t.grant(staff, saveNetwork.permission, setClientNetwork.permission);
  const [client] = await t.kernel.read(siteList, staff, {});
  const list = { platform: 'store', region: 'Region 1' };
  const line = {
    purpose: 'data',
    hosts: ['data.example.com'],
    ip: '192.0.2.10',
    ports: [443],
    note: 'Internal',
  };
  await t.kernel.execute(saveNetwork, staff, { ...list, lines: [line] }, 'test');
  await t.kernel.execute(
    setClientNetwork,
    staff,
    { ...list, clientId: client?.clientId, countryCode: 'ES' },
    'test',
  );
  expect(await firewall()).toEqual([{ hosts: ['data.example.com'], ip: '192.0.2.10', ports: [443] }]);
});

it('security review: a file sent and taken back still counts, so the store cannot be filled that way', async () => {
  const { sentPerForm } = marketFilePolicy;
  const sent = () =>
    countRows(testDb.url, "stored_file WHERE owner_id = $1 AND uploaded_via = 'market_link'", [requests[1]]);
  for (let n = await sent(); n < sentPerForm; n++) {
    const { id: fileId } = await addPhoto(1, 'photos');
    await t.kernel.execute(takeBackMarketFile, market, { requestId: requests[1], fileId }, 'test');
  }
  await expect(addPhoto(1, 'photos')).rejects.toBeInstanceOf(RuleViolation);
});
