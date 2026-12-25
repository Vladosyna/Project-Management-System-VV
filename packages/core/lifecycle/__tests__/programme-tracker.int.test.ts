// lifecycle.programmeTracker.read — E11 AC3: the programme tracker that replaces the hand-kept Excel tracker —
// stores, dates, status and gates, one row per active project, filtered by client, programme or country. Same
// stage / gate / readiness reading as the Lifecycle tab (E3). Anonymised data only.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import {
  aStaffActor,
  createFakeClock,
  createTestDatabase,
  runAsOwner,
  type TestDatabase,
} from '@ocs/testing';
import { Forbidden, openTestKernel, type TestKernel } from '../../kernel/index.ts';
import { createClient, createProgramme, createSite } from '../../org/index.ts';
import { programmeTracker } from '../queries/programme-tracker.ts';
import { programmeTrackerCsv } from '../queries/programme-tracker-csv.ts';
import { installationSchedules } from '../queries/installation-schedules.ts';
import { siteLifecycle } from '../queries/site-lifecycle.ts';

const pm = aStaffActor({ roles: ['pm'] });
const other = aStaffActor({ roles: ['pm'] });
const clock = createFakeClock(new Date('2026-12-07T09:00:00Z')); // a Monday
let testDb: TestDatabase;
let t: TestKernel;
let clientA: string;
let programme: string;
const ids: Record<string, string> = {};

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  t = await openTestKernel(testDb.url, { clock: clock.now });
  t.grant(pm, createClient.permission, createProgramme.permission, createSite.permission);
  t.grant(pm, programmeTracker.permission, siteLifecycle.permission);
  ({ id: clientA } = await t.kernel.execute(
    createClient,
    pm,
    { shortCode: 'CLIENTA', name: 'Client A' },
    'test',
  ));
  const { id: clientB } = await t.kernel.execute(
    createClient,
    pm,
    { shortCode: 'CLIENTB', name: 'Client B' },
    'test',
  );
  ({ id: programme } = await t.kernel.execute(
    createProgramme,
    pm,
    { clientId: clientA, name: 'Programme 1' },
    'test',
  ));
  await runAsOwner(
    testDb.url,
    `INSERT INTO gate_template (id, client_id, name, gates) VALUES ($1, $2, 'Client A gates', $3)`,
    [
      randomUUID(),
      clientA,
      JSON.stringify([
        { key: 'g1', name: 'Gate 1', order: 1 },
        { key: 'g2', name: 'Gate 2', order: 2 },
        { key: 'g3', name: 'Gate 3', order: 3, readinessDays: 2 },
      ]),
    ],
  );
  const gb = { countryCode: 'GB', cityCode: 'LON', cityName: 'London', standard: 'S' };
  const es = { countryCode: 'ES', cityCode: 'MAD', cityName: 'Madrid', standard: 'L' };
  const add = async (name: string, input: Record<string, unknown>) => {
    ({ id: ids[name] } = await t.kernel.execute(createSite, pm, { ...input, name }, 'test'));
    return ids[name] ?? '';
  };
  const a1 = await add('Store 001', { clientId: clientA, programmeId: programme, ...gb });
  await add('Store 002', { clientId: clientA, ...es });
  const archived = await add('Store 003', { clientId: clientA, ...gb });
  await add('Store 101', { clientId: clientB, ...gb });
  await runAsOwner(testDb.url, `UPDATE site SET planned_installation_date = '2026-12-09' WHERE id = $1`, [
    a1,
  ]);
  for (const [step, on] of [
    ['card_received', '2026-11-20'],
    ['card_complete', '2026-11-25'],
    ['g1', '2026-11-26'],
  ])
    await runAsOwner(
      testDb.url,
      `INSERT INTO site_step (id, client_id, site_id, step, done_on, actor_id) VALUES ($1, $2, $3, $4, $5, $6)`,
      [randomUUID(), clientA, a1, step, on, pm.id],
    );
  await runAsOwner(testDb.url, `UPDATE site SET archived_at = now() WHERE id = $1`, [archived]);
});

afterAll(async () => {
  await t.close();
  await testDb.drop();
});

const read = (input: Record<string, unknown> = {}) => t.kernel.read(programmeTracker, pm, input);

describe('lifecycle.programmeTracker.read (E11 AC3)', () => {
  it('one row per active project, by Project ID: store, dates, status and gates', async () => {
    const rows = await read();
    // CLIENTA-ES-MAD-… sorts before CLIENTA-GB-LON-…; the archived Store 003 is not listed.
    expect(rows.map((r) => r.name)).toEqual(['Store 002', 'Store 001', 'Store 101']);
    expect(rows[1]).toMatchObject({
      siteId: ids['Store 001'],
      clientId: clientA,
      programmeId: programme,
      countryCode: 'GB',
      cityName: 'London',
      standard: 'S',
      stage: 'card_complete',
      plannedInstallationDate: '2026-12-09',
      workingDaysToInstallation: 2,
      readinessAtRisk: true,
      stepDates: { card_received: '2026-11-20', card_complete: '2026-11-25', g1: '2026-11-26' },
      gates: [
        { key: 'g1', name: 'Gate 1', status: 'passed', doneOn: '2026-11-26' },
        { key: 'g2', name: 'Gate 2', status: 'current', doneOn: null },
        { key: 'g3', name: 'Gate 3', status: 'not_started', doneOn: null },
      ],
    });
    expect(rows[1]?.projectId).toMatch(/^CLIENTA-GB-LON-\d{3}$/);
    expect(rows[0]).toMatchObject({ stage: null, plannedInstallationDate: null, readinessAtRisk: false });
  });

  it('reads each project the same way as the Lifecycle tab', async () => {
    const [row] = await read({ programmeId: programme });
    const tab = await t.kernel.read(siteLifecycle, pm, { siteId: ids['Store 001'] ?? '' });
    expect(row).toMatchObject({
      stage: tab.stage,
      gates: tab.gates,
      workingDaysToInstallation: tab.workingDaysToInstallation,
      readinessAtRisk: tab.readinessAtRisk,
    });
  });

  it('R4: cameras linked and the day passed, but no installation recorded: both screens ask for the record', async () => {
    const siteId = ids['Store 002'] ?? '';
    const both = async () => [
      (await read({ clientId: clientA, countryCode: 'ES' }))[0]?.camerasToRecord,
      (await t.kernel.read(siteLifecycle, pm, { siteId })).camerasToRecord,
    ];
    const plan = (on: string | null) =>
      runAsOwner(testDb.url, 'UPDATE site SET planned_installation_date = $2 WHERE id = $1', [siteId, on]);
    expect(await both()).toEqual([0, 0]);
    for (const [sn, status] of [
      ['SN-T1', 'planned'],
      ['SN-T2', 'installed'],
      ['SN-T3', 'lost'],
    ])
      await runAsOwner(
        testDb.url,
        `INSERT INTO device (id, client_id, site_id, sn, model, status) VALUES ($1, $2, $3, $4, 'M1', $5)`,
        [randomUUID(), clientA, siteId, sn, status],
      );
    await plan('2030-01-15');
    expect(await both()).toEqual([0, 0]);
    await plan('2026-11-02');
    expect(await both()).toEqual([2, 2]);
    await plan(null);
    expect(await both()).toEqual([1, 1]);
  });

  it('filters by client, programme and country', async () => {
    const names = async (input: Record<string, unknown>) => (await read(input)).map((r) => r.name);
    expect(await names({ clientId: clientA })).toEqual(['Store 002', 'Store 001']);
    expect(await names({ programmeId: programme })).toEqual(['Store 001']);
    expect(await names({ countryCode: 'GB' })).toEqual(['Store 001', 'Store 101']);
    expect(await names({ clientId: clientA, countryCode: 'ES' })).toEqual(['Store 002']);
  });

  it('refuses an actor without the permission', async () => {
    await expect(t.kernel.read(programmeTracker, other, {})).rejects.toBeInstanceOf(Forbidden);
  });

  it('exports one CSV line per project with the configured columns, gates and key dates', async () => {
    const rows = await read({ programmeId: programme });
    const [head, line] = programmeTrackerCsv(rows).slice(1).split('\r\n');
    expect(head).toBe(
      '"projectId","site","country","city","standard","stage","status","cardReceived","readinessConfirmed",' +
        '"plannedInstallation","installed","accepted","readinessAtRisk","Gate 1","Gate 2","Gate 3"',
    );
    expect(line).toMatch(
      /^"CLIENTA-GB-LON-\d{3}","Store 001","GB","London","S","card_complete","open","2026-11-20","","2026-12-09","","","yes","passed 2026-11-26","current","not_started"$/,
    );
  });

  it('adds the commercial columns only when given, and never lets a cell run as a formula', async () => {
    const [row] = await read({ programmeId: programme });
    if (!row) throw new Error('no row');
    const money = new Map([[row.siteId, { poCount: 1, poEur: '100.00', dpia: null, lpa: 'approved' }]]);
    const [head, line] = programmeTrackerCsv([{ ...row, name: '=HYPERLINK("x")' }], money).split('\r\n');
    expect(head).toMatch(/"poCount","poEur","dpia","lpa"$/);
    expect(line).toContain(`"'=HYPERLINK(""x"")"`);
    expect(line).toMatch(/"1","100.00","","approved"$/);
  });

  it('a store on hold keeps its row and date, is not at risk, and leaves the schedule (D-69)', async () => {
    const before = await t.kernel.read(installationSchedules, pm, {});
    const [row] = await read({ programmeId: programme });
    if (!row) throw new Error('no row');
    expect(before.map((r) => r.siteId)).toContain(row.siteId);
    await runAsOwner(
      testDb.url,
      `UPDATE site SET status = 'on_hold', status_reason = 'Client moved the opening', status_since = '2026-12-01' WHERE id = $1`,
      [row.siteId],
    );
    expect((await read({ programmeId: programme }))[0]).toMatchObject({
      status: 'on_hold',
      readinessAtRisk: false,
      plannedInstallationDate: row.plannedInstallationDate,
    });
    const after = await t.kernel.read(installationSchedules, pm, {});
    expect(after.map((r) => r.siteId)).not.toContain(row.siteId);
  });
});
