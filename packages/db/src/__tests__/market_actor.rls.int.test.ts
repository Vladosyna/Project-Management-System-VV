// The market as an actor (0058; 03-engineering-rules §7 "Scoped external token", 04-testing §3) — MI-5: through a link it
// sees and answers only the forms of its client and country, and nothing once the link is closed. Anonymised data only.
import { randomBytes, randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { createTestDatabase, runAsOwner, type TestDatabase } from '@ocs/testing';
import {
  client,
  clientNetwork,
  createDatabase,
  formAnswer,
  formComment,
  formField,
  formFieldOverride,
  formRequest,
  formRevision,
  formTemplate,
  inActorTransaction,
  marketCode,
  marketContributor,
  marketLink,
  marketSession,
  marketStoreProposal,
  migrateUp,
  networkEndpoint,
  site,
  storedFile,
  type Database,
  type DbActor,
} from '../index.ts';

type Tx = Parameters<Parameters<typeof inActorTransaction>[2]>[0];
const staff: DbActor = { id: randomUUID(), kind: 'staff', clientIds: [] };
const market = (): DbActor => ({ id: randomUUID(), kind: 'market', clientIds: [] });
const [person, unverified, expired, otherMarket] = [market(), market(), market(), market()];
const [clientA, clientB] = [randomUUID(), randomUUID()];
const [template, templateB] = [randomUUID(), randomUUID()];
const [asked, internal, ofFrance, ofClientB] = [randomUUID(), randomUUID(), randomUUID(), randomUUID()];
const stores = [
  { clientId: clientA, countryCode: 'ES', code: 'CLIENTA-ES-MAD-001', city: 'MAD', no: 1 },
  { clientId: clientA, countryCode: 'FR', code: 'CLIENTA-FR-PAR-001', city: 'PAR', no: 1 },
  { clientId: clientB, countryCode: 'ES', code: 'CLIENTB-ES-MAD-001', city: 'MAD', no: 1 },
].map((s) => ({ ...s, id: randomUUID(), request: randomUUID() }));
const spain = stores[0]?.request ?? '';
const france = stores[1]?.request ?? '';
const linkA = randomUUID();
let testDb: TestDatabase;
let database: Database;
const as = <T>(actor: DbActor, work: (tx: Tx) => Promise<T>) => inActorTransaction(database.db, actor, work);
const answer = (more: Partial<typeof formAnswer.$inferInsert> = {}) => ({
  id: randomUUID(),
  clientId: clientA,
  requestId: spain,
  fieldId: asked,
  value: 'Store manager',
  answeredBy: person.id,
  answeredVia: 'link' as const,
  ...more,
});
const seen = (actor: DbActor) =>
  as(actor, async (tx) => ({
    stores: (await tx.execute(sql`SELECT project_id FROM app.market_sites()`)).rows.map((r) => r.project_id),
    requests: (await tx.select().from(formRequest)).map((r) => r.id),
    fields: (await tx.select().from(formField)).map((f) => f.id),
    answers: (await tx.select().from(formAnswer)).length,
  }));
const nothing = { stores: [], requests: [], fields: [], answers: 0 };

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  database = createDatabase(testDb.url);
  await migrateUp(database.pool);
  await as(staff, async (tx) => {
    await tx.insert(client).values([
      { id: clientA, shortCode: 'CLIENTA', name: 'Client A' },
      { id: clientB, shortCode: 'CLIENTB', name: 'Client B' },
    ]);
    for (const s of stores)
      await tx.insert(site).values({
        id: s.id,
        clientId: s.clientId,
        projectId: s.code,
        countryCode: s.countryCode,
        cityCode: s.city,
        cityName: 'City',
        runningNo: s.no,
        name: 'Store',
        standard: 'S',
      });
    await tx.insert(formTemplate).values([
      { id: template, name: 'Market Input', version: 1, createdBy: staff.id },
      { id: templateB, clientId: clientB, name: 'Client B form', version: 1, createdBy: staff.id },
    ]);
    const field = (id: string, more: Partial<typeof formField.$inferInsert> = {}) => ({
      id,
      templateId: template,
      key: `x_${id.slice(0, 8)}`,
      section: 'A1',
      sortOrder: 1,
      labelEn: 'Store contact',
      labelZh: '门店联系人',
      type: 'text' as const,
      requirement: 'required' as const,
      answeredBy: 'market' as const,
      ...more,
    });
    await tx
      .insert(formField)
      .values([
        field(asked),
        field(internal, { answeredBy: 'vionvision' }),
        field(ofFrance, { clientId: clientA, countryCode: 'FR' }),
        field(ofClientB, { templateId: templateB }),
      ]);
    for (const s of stores) {
      await tx.insert(formRequest).values({
        id: s.request,
        clientId: s.clientId,
        siteId: s.id,
        templateId: template,
        createdBy: staff.id,
      });
      await tx
        .insert(formAnswer)
        .values(
          answer({ clientId: s.clientId, requestId: s.request, answeredBy: staff.id, answeredVia: 'staff' }),
        );
    }
    await tx
      .insert(formAnswer)
      .values(answer({ fieldId: internal, answeredBy: staff.id, answeredVia: 'staff' }));
    const link = (id: string, clientId: string, countryCode: string, days: number) => ({
      id,
      clientId,
      countryCode,
      tokenHash: randomBytes(32).toString('hex'),
      createdBy: staff.id,
      createdAt: new Date(Date.now() - 10 * 86_400_000),
      expiresAt: new Date(Date.now() + days * 86_400_000),
    });
    const [linkOld, linkB] = [randomUUID(), randomUUID()];
    await tx
      .insert(marketLink)
      .values([
        link(linkA, clientA, 'ES', 30),
        link(linkOld, clientA, 'FR', -1),
        link(linkB, clientB, 'ES', 30),
      ]);
    const contributor = (actor: DbActor, linkId: string, verifiedAt: Date | null = new Date()) => ({
      id: actor.id,
      linkId,
      name: 'Person',
      email: `${actor.id}@example.test`,
      verifiedAt,
    });
    await tx
      .insert(marketContributor)
      .values([
        contributor(person, linkA),
        contributor(unverified, linkA, null),
        contributor(expired, linkOld),
        contributor(otherMarket, linkB),
      ]);
  });
});

afterAll(async () => {
  await database.close();
  await testDb.drop();
});

it('sees the stores, forms and own questions of its client and country only', async () => {
  expect(await seen(person)).toEqual({
    stores: ['CLIENTA-ES-MAD-001'],
    requests: [spain],
    fields: [asked],
    answers: 1,
  });
  expect(await seen(otherMarket)).toMatchObject({
    stores: ['CLIENTB-ES-MAD-001'],
    fields: [asked],
    answers: 1,
  });
});

it('sees nothing before the e-mail is confirmed, after the link expired, or with an unknown id', async () => {
  for (const actor of [unverified, expired, market()]) expect(await seen(actor)).toEqual(nothing);
  // The scope belongs to the market kind: the same id under another kind opens nothing.
  expect(await seen({ ...person, kind: 'client' })).toEqual(nothing);
});

it('no other table lets the market in', async () => {
  const { rows } = await database.pool.query<{ tablename: string; rule: string }>(
    `SELECT tablename, coalesce(qual, '') || ' ' || coalesce(with_check, '') AS rule FROM pg_policies`,
  );
  const open = rows.filter((r) => r.rule.includes("'market'::text")).map((r) => r.tablename);
  expect([...new Set(open)].sort()).toEqual([
    'form_answer',
    'form_comment',
    'form_field',
    'form_request',
    'form_revision',
    'form_template',
    'market_store_proposal',
    'stored_file',
  ]);
  // Every table with rows here, read as the market: only the form's own answer (no file is stored yet).
  const tables = [...new Set(rows.map((r) => r.tablename))];
  const readable: string[] = [];
  for (const table of tables) {
    const n = await as(person, (tx) => tx.execute(sql`SELECT 1 FROM ${sql.identifier(table)} LIMIT 1`)).then(
      (r) => r.rows.length,
      () => 0,
    );
    if (n > 0) readable.push(table);
  }
  expect(readable.sort()).toEqual(['form_answer', 'form_field', 'form_request', 'form_template']);
});

it('answers under its own name through the link, by superseding, in its scope only', async () => {
  const insert = (more: Partial<typeof formAnswer.$inferInsert>) =>
    as(person, (tx) => tx.insert(formAnswer).values(answer({ supersededAt: new Date(), ...more })));
  await expect(insert({ requestId: france })).rejects.toThrow();
  await expect(insert({ fieldId: internal })).rejects.toThrow();
  await expect(insert({ answeredBy: staff.id })).rejects.toThrow();
  await expect(insert({ answeredVia: 'staff' })).rejects.toThrow();
  await expect(as(person, (tx) => tx.update(formAnswer).set({ value: 'Changed' }))).rejects.toThrow();
  await as(person, async (tx) => {
    await tx.update(formAnswer).set({ supersededAt: new Date() });
    await tx.insert(formAnswer).values(answer());
  });
  // Only the Spanish answer was superseded: France, Client B and the internal one stand.
  const current = await as(staff, (tx) =>
    tx
      .select()
      .from(formAnswer)
      .where(sql`${formAnswer.supersededAt} IS NULL`),
  );
  expect(current).toHaveLength(4);
  await as(person, (tx) => tx.update(formRequest).set({ status: 'in_progress' }));
  const requests = await as(staff, (tx) => tx.select().from(formRequest));
  expect(requests.filter((r) => r.status === 'in_progress').map((r) => r.id)).toEqual([spain]);
});

it('0060: sees the form in use and the settings of its scope, never their reasons', async () => {
  const setting = (more: Partial<typeof formFieldOverride.$inferInsert>) => ({
    id: randomUUID(),
    clientId: clientA,
    fieldId: asked,
    action: 'disable' as const,
    reason: 'Internal reason',
    createdBy: staff.id,
    ...more,
  });
  await as(staff, (tx) =>
    tx
      .insert(formFieldOverride)
      .values([
        setting({}),
        setting({ countryCode: 'ES', action: 'enable' }),
        setting({ countryCode: 'FR' }),
        setting({ clientId: clientB }),
      ]),
  );
  const settings = (actor: DbActor) =>
    as(
      actor,
      async (tx) => (await tx.execute(sql`SELECT * FROM app.market_settings() ORDER BY action`)).rows,
    );
  const rows = await settings(person);
  expect(rows.map((r) => [r.action, r.country_code])).toEqual([
    ['disable', null],
    ['enable', 'ES'],
  ]);
  expect(JSON.stringify(rows)).not.toContain('Internal reason');
  expect(await settings(staff)).toEqual([]);
  const templates = await as(person, (tx) => tx.select().from(formTemplate));
  expect(templates.map((r) => r.id)).toEqual([template]);
});

it('0061: sends files for its own questions, sees only those, and takes one back until it is confirmed', async () => {
  const [spainStore, franceStore] = [stores[0]?.id ?? '', stores[1]?.id ?? ''];
  const file = (more: Partial<typeof storedFile.$inferInsert> = {}) => ({
    id: randomUUID(),
    clientId: clientA,
    siteId: spainStore,
    ownerType: 'form_request' as const,
    ownerId: spain,
    fieldId: asked,
    sopFolder: '02',
    objectKey: `sites/${randomUUID()}`,
    sha256: randomBytes(32).toString('hex'),
    sizeBytes: 10,
    mimeType: 'image/jpeg',
    originalName: 'photo.jpg',
    uploadedBy: person.id,
    uploadedVia: 'market_link' as const,
    ...more,
  });
  const send = (more: Partial<typeof storedFile.$inferInsert> = {}, actor = person) =>
    as(actor, (tx) => tx.insert(storedFile).values(file(more)));
  const visible = (actor: DbActor) => as(actor, (tx) => tx.select().from(storedFile));
  await as(staff, (tx) =>
    tx
      .insert(storedFile)
      .values([
        file({ uploadedVia: 'web', uploadedBy: staff.id }),
        file({ siteId: franceStore, ownerId: france, uploadedBy: staff.id }),
      ]),
  );
  for (const refused of [
    { siteId: franceStore, ownerId: france },
    { siteId: franceStore },
    { fieldId: internal },
    { fieldId: null },
    { ownerType: 'commercial_record' as const, fieldId: null },
    { uploadedBy: staff.id },
    { uploadedVia: 'web' as const },
    { confirmedBy: person.id, confirmedAt: new Date() },
    { dingtalkUrl: 'https://example.test/x' },
  ])
    await expect(send(refused), JSON.stringify(refused)).rejects.toThrow();
  await expect(send({}, unverified)).rejects.toThrow();
  await send();
  await send({ originalName: 'mistake.jpg' });
  expect((await visible(person)).map((f) => f.originalName).sort()).toEqual(['mistake.jpg', 'photo.jpg']);
  expect(await visible(otherMarket)).toEqual([]);

  const byName = (name: string) => sql`${storedFile.originalName} = ${name} AND uploaded_via = 'market_link'`;
  await expect(
    as(person, (tx) => tx.update(storedFile).set({ originalName: 'x' }).where(byName('photo.jpg'))),
  ).rejects.toThrow();
  const takeBack = (name: string) =>
    as(
      person,
      async (tx) =>
        (await tx.update(storedFile).set({ archivedAt: new Date() }).where(byName(name))).rowCount,
    );
  expect(await takeBack('mistake.jpg')).toBe(1);
  await as(staff, (tx) =>
    tx.update(storedFile).set({ confirmedBy: staff.id, confirmedAt: new Date() }).where(byName('photo.jpg')),
  );
  expect(await takeBack('photo.jpg')).toBe(0);
});

it('0062: submits revisions it cannot read, and comments under its own questions only', async () => {
  const revision = (more: Partial<typeof formRevision.$inferInsert> = {}) => ({
    id: randomUUID(),
    clientId: clientA,
    requestId: spain,
    revision: 1,
    answers: [],
    submittedBy: person.id,
    submittedVia: 'link' as const,
    ...more,
  });
  const comment = (more: Partial<typeof formComment.$inferInsert> = {}) => ({
    id: randomUUID(),
    clientId: clientA,
    requestId: spain,
    fieldId: asked,
    side: 'market' as const,
    body: 'From the market',
    authorId: person.id,
    ...more,
  });
  const submit = (more = {}) => as(person, (tx) => tx.insert(formRevision).values(revision(more)));
  const say = (more = {}) => as(person, (tx) => tx.insert(formComment).values(comment(more)));
  await submit();
  for (const refused of [{ requestId: france }, { submittedBy: staff.id }, { submittedVia: 'staff' }])
    await expect(submit({ revision: 2, ...refused }), JSON.stringify(refused)).rejects.toThrow();
  expect(await as(person, (tx) => tx.select().from(formRevision))).toEqual([]);

  await say();
  for (const refused of [
    { requestId: france },
    { fieldId: internal },
    { side: 'vionvision' },
    { authorId: staff.id },
  ])
    await expect(say(refused), JSON.stringify(refused)).rejects.toThrow();
  const ours = { side: 'vionvision' as const, authorId: staff.id };
  await as(staff, (tx) =>
    tx
      .insert(formComment)
      .values([
        comment({ ...ours, body: 'For the market' }),
        comment({ ...ours, body: 'Internal question', fieldId: internal }),
        comment({ ...ours, body: 'France', requestId: france }),
      ]),
  );
  const seenComments = await as(person, (tx) => tx.select().from(formComment));
  expect(seenComments.map((c) => c.body).sort()).toEqual(['For the market', 'From the market']);
  await as(person, (tx) => tx.update(formComment).set({ body: 'Changed' }));
  const all = await as(staff, (tx) => tx.select().from(formComment));
  expect(all.filter((c) => c.body === 'Changed')).toEqual([]);
});

it('codes and sessions (0059) are for the system alone: not for the market, nor for staff', async () => {
  const system: DbActor = { id: randomUUID(), kind: 'system', clientIds: [] };
  const row = (hash: string) => ({ id: randomUUID(), contributorId: person.id, expiresAt: new Date(), hash });
  const write = (actor: DbActor) =>
    as(actor, async (tx) => {
      const { hash, ...common } = row(randomBytes(32).toString('hex'));
      await tx.insert(marketCode).values({ ...common, codeHash: hash });
      await tx.insert(marketSession).values({ ...common, tokenHash: hash });
    });
  await write(system);
  for (const actor of [person, staff]) {
    await expect(write(actor)).rejects.toThrow();
    const rows = await as(actor, async (tx) => [
      ...(await tx.select().from(marketCode)),
      ...(await tx.select().from(marketSession)),
    ]);
    expect(rows).toEqual([]);
  }
});

it('proposes stores of its own client and country only, and never decides them (0064)', async () => {
  const proposal = (more: Partial<typeof marketStoreProposal.$inferInsert> = {}) => ({
    id: randomUUID(),
    clientId: clientA,
    countryCode: 'ES',
    name: 'Store 02',
    cityName: 'City 02',
    proposedBy: person.id,
    ...more,
  });
  const propose = (actor: DbActor, more: Partial<typeof marketStoreProposal.$inferInsert> = {}) =>
    as(actor, (tx) => tx.insert(marketStoreProposal).values(proposal(more)));
  const listed = (actor: DbActor) => as(actor, (tx) => tx.select().from(marketStoreProposal));
  await propose(person);
  for (const refused of [
    { countryCode: 'FR' },
    { clientId: clientB },
    { proposedBy: otherMarket.id },
    { status: 'rejected' as const, decidedBy: person.id, decidedAt: new Date(), rejectReason: 'No' },
  ])
    await expect(propose(person, refused), JSON.stringify(refused)).rejects.toThrow();
  for (const actor of [unverified, expired])
    await expect(propose(actor, { proposedBy: actor.id })).rejects.toThrow();

  expect((await listed(person)).map((p) => p.name)).toEqual(['Store 02']);
  const outsiders: DbActor[] = [
    otherMarket,
    unverified,
    expired,
    { id: randomUUID(), kind: 'client', clientIds: [clientA] },
    { id: randomUUID(), kind: 'partner', clientIds: [clientA] },
  ];
  for (const actor of outsiders) expect(await listed(actor), actor.kind).toEqual([]);

  const refuse = {
    status: 'rejected' as const,
    decidedBy: staff.id,
    decidedAt: new Date(),
    rejectReason: 'Twice',
  };
  await as(person, (tx) => tx.update(marketStoreProposal).set(refuse));
  expect((await listed(staff)).map((p) => p.status)).toEqual(['open']);
  await expect(as(staff, (tx) => tx.update(marketStoreProposal).set({ name: 'Other' }))).rejects.toThrow();
  await expect(as(staff, (tx) => tx.delete(marketStoreProposal))).rejects.toThrow();
  // Decided without its reason or its store: refused.
  for (const half of [
    { ...refuse, rejectReason: null },
    { ...refuse, status: 'accepted' as const, rejectReason: null },
  ])
    await expect(as(staff, (tx) => tx.update(marketStoreProposal).set(half))).rejects.toThrow();
  await as(staff, (tx) => tx.update(marketStoreProposal).set(refuse));
  expect((await listed(person)).map((p) => p.rejectReason)).toEqual(['Twice']);
});

it('sees the confirmed people of a visit still to come to its own stores, and no installer (0098, D-50)', async () => {
  const crews = async (actor: DbActor) =>
    (await as(actor, (tx) => tx.execute(sql`SELECT site_id, members FROM app.market_crews()`))).rows;
  const [company, job, foreign] = [randomUUID(), randomUUID(), randomUUID()];
  const [ours, french] = stores.map((s) => s.id);
  const run = (text: string) => runAsOwner(testDb.url, text);
  const crew = (jobId: string, name: string, outcome: string | null) =>
    run(`INSERT INTO installer_crew (id, job_id, client_id, members, created_by, outcome, settled_by, settled_at)
      VALUES ('${randomUUID()}', '${jobId}', '${clientA}', '[{"firstName": "${name}", "passport": "TEST-0001"}]', '${staff.id}',
        ${outcome ? `'${outcome}', '${staff.id}', now()` : 'NULL, NULL, NULL'})`);
  const put = (set: string) => run(`UPDATE installer_job SET ${set} WHERE id = '${job}'`);
  await run(
    `INSERT INTO partner (id, real_name, country_code) VALUES ('${company}', 'Installer Company 02', 'ES')`,
  );
  for (const [id, siteId] of [
    [job, ours],
    [foreign, french],
  ])
    await run(`INSERT INTO installer_job (id, client_id, site_id, partner_id, scope, sensor_count, status, scheduled_on, created_by)
      VALUES ('${id ?? ''}', '${clientA}', '${siteId ?? ''}', '${company}', 'full', 1, 'scheduled', current_date + 3, '${staff.id}')`);
  await crew(foreign, 'Abroad', 'confirmed');
  await crew(job, 'Waiting', null);
  expect(await crews(person)).toEqual([]);
  await crew(job, 'Confirmed', 'confirmed');
  // D-101: the passport number in the list is not handed out.
  const members = [{ firstName: 'Confirmed', lastName: null, phone: null, vehicle: null }];
  const seenNow = [{ site_id: ours, members }];
  expect(await crews(person)).toEqual(seenNow);
  for (const actor of [unverified, expired, otherMarket, market(), staff])
    expect(await crews(actor)).toEqual([]);
  // Without a date, long after it, or once the visit is closed, nobody is shown.
  for (const hidden of ['scheduled_on = NULL', 'scheduled_on = current_date - 8', "status = 'done'"]) {
    await put(hidden);
    expect(await crews(person)).toEqual([]);
    await put("scheduled_on = current_date + 3, status = 'scheduled'");
  }
  expect(await crews(person)).toEqual(seenNow);
  // A changed list waits for a person again.
  await crew(job, 'Changed', null);
  expect(await crews(person)).toEqual([]);
});

it('sees only the firewall lines of its own client and country, and never the lists themselves (0094, D-87)', async () => {
  const lines = async (actor: DbActor) =>
    (await as(actor, (tx) => tx.execute(sql`SELECT * FROM app.market_firewall()`))).rows;
  const line = (ip: string, more: Partial<typeof networkEndpoint.$inferInsert> = {}) => ({
    ...{ id: randomUUID(), platform: 'store' as const, region: 'Region 1', purpose: 'data' as const, ip },
    ...{ hosts: ['data.example.com'], ports: [443, 1883], note: 'Internal note', recordedBy: staff.id },
    ...more,
  });
  expect(await lines(person)).toEqual([]);
  await as(staff, async (tx) => {
    await tx
      .insert(networkEndpoint)
      .values([
        line('192.0.2.10'),
        line('192.0.2.11', { purpose: 'control' }),
        line('192.0.2.12', { archivedAt: new Date() }),
        line('192.0.2.13', { region: 'Region 2' }),
        line('192.0.2.14', { platform: 'mall' }),
      ]);
    const use = (clientId: string, countryCode: string, region: string) => ({
      ...{ id: randomUUID(), clientId, countryCode, platform: 'store' as const, region, setBy: staff.id },
    });
    await tx
      .insert(clientNetwork)
      .values([
        use(clientA, 'ES', 'region 1'),
        use(clientA, 'FR', 'Region 2'),
        use(clientB, 'ES', 'Region 2'),
      ]);
  });
  const shown = { hosts: ['data.example.com'], ports: [443, 1883] };
  expect(await lines(person)).toEqual([
    { ...shown, purpose: 'data', ip: '192.0.2.10' },
    { ...shown, purpose: 'control', ip: '192.0.2.11' },
  ]);
  expect((await lines(otherMarket)).map((l) => l.ip)).toEqual(['192.0.2.13']);
  // The installer of a store there reads the same lines (0097; Vlad, 1 Jan).
  const fitter: DbActor = { id: randomUUID(), kind: 'partner', clientIds: [] };
  const [job, company] = [randomUUID(), randomUUID()];
  const siteId = stores.find((s) => s.clientId === clientA && s.countryCode === 'ES')?.id;
  await runAsOwner(
    testDb.url,
    `INSERT INTO auth."user" (id, name, email, kind) VALUES ('${fitter.id}', 'Person 09', 'person09@example.test', 'partner');
     INSERT INTO partner (id, real_name, country_code) VALUES ('${company}', 'Installer Company 01', 'ES');
     INSERT INTO partner_user (user_id, partner_id) VALUES ('${fitter.id}', '${company}');
     INSERT INTO installer_job (id, client_id, site_id, partner_id, scope, sensor_count, status, created_by)
       VALUES ('${job}', '${clientA}', '${siteId ?? ''}', '${company}', 'full', 1, 'approved', '${staff.id}');
     INSERT INTO installer_page (id, client_id, site_id, content, created_by)
       VALUES ('${randomUUID()}', '${clientA}', '${siteId ?? ''}', '{}', '${staff.id}')`,
  );
  const ofInstaller = await as(fitter, (tx) => tx.execute(sql`SELECT * FROM app.partner_firewall(${job})`));
  expect(ofInstaller.rows).toEqual(await lines(person));
  for (const actor of [unverified, expired, market(), staff]) expect(await lines(actor)).toEqual([]);
  expect(await as(person, (tx) => tx.select().from(networkEndpoint))).toEqual([]);
  expect(await as(person, (tx) => tx.select().from(clientNetwork))).toEqual([]);
});

it('revoking the link closes it at once', async () => {
  await as(staff, (tx) =>
    tx
      .update(marketLink)
      .set({ revokedAt: new Date(), revokedBy: staff.id })
      .where(sql`${marketLink.id} = ${linkA}`),
  );
  expect(await seen(person)).toEqual(nothing);
  await expect(as(person, (tx) => tx.insert(formAnswer).values(answer()))).rejects.toThrow();
  expect(await as(person, (tx) => tx.select().from(marketStoreProposal))).toEqual([]);
});
