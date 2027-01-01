// lifecycle.readinessGaps.read — R9 (domain/rules.md, P0; SOP-DEL-04 steps 6–7): every active project, flagged when
// its installation is within the readiness window (template days, else the default) and readiness is not confirmed.
// Installed projects and projects without a planned date are never flagged; archived projects are not listed.
// R32 (D-47): readiness not confirmed 20 working days before the planned installation (exactly D−20 → flagged).
// R31 (D-34 C3): D−2 checklist items of the store's Market Input request without photo or written evidence.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import {
  aStaffActor,
  createFakeClock,
  createTestDatabase,
  runAsOwner,
  type TestDatabase,
} from '@ocs/testing';
import { addWorkingDays } from '../../calendar/index.ts';
import { Forbidden, openTestKernel, systemActor, type TestKernel } from '../../kernel/index.ts';
import { createClient, createSite } from '../../org/index.ts';
import { readinessGaps } from '../queries/readiness-gaps.ts';

const pm = aStaffActor({ roles: ['pm'] });
const system = systemActor('readiness-alerts');
const clock = createFakeClock(new Date('2026-12-07T09:00:00Z')); // a Monday
let testDb: TestDatabase;
let t: TestKernel;
const ids: Record<string, string> = {};

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  t = await openTestKernel(testDb.url, { clock: clock.now });
  t.grant(pm, createClient.permission, createSite.permission);
  t.grant(system, readinessGaps.permission);
  const a = await t.kernel.execute(createClient, pm, { shortCode: 'CLIENTA', name: 'Client A' }, 'test');
  ids.client = a.id;
  // Anonymised client template with a D−2 readiness check.
  await runAsOwner(
    testDb.url,
    `INSERT INTO gate_template (id, client_id, name, gates) VALUES ($1, $2, 'Client A gates', $3)`,
    [
      randomUUID(),
      a.id,
      JSON.stringify([{ key: 'g3', name: 'Deployment ready', order: 1, readinessDays: 2 }]),
    ],
  );
  const place = { clientId: a.id, countryCode: 'GB', cityCode: 'LON', cityName: 'London', standard: 'S' };
  // Working days after Mon 7 Dec (GB): Wed 9 Dec = 2 (the boundary), Thu 10 Dec = 3.
  const sites: [string, string | null, string[]][] = [
    ['atD2', '2026-12-09', []],
    ['atD3', '2026-12-10', []],
    ['confirmed', '2026-12-09', ['readiness_confirmed']],
    ['installed', '2026-12-09', ['installed']],
    ['unplanned', null, []],
    ['archived', '2026-12-09', []],
    ['atD20', addWorkingDays('2026-12-07', 20, 'GB'), []],
    ['atD21', addWorkingDays('2026-12-07', 21, 'GB'), []],
    ['confirmedD20', addWorkingDays('2026-12-07', 20, 'GB'), ['readiness_confirmed']],
  ];
  for (const [name, planned, steps] of sites) {
    const { id } = await t.kernel.execute(createSite, pm, { ...place, name }, 'test');
    ids[name] = id;
    await runAsOwner(testDb.url, `UPDATE site SET planned_installation_date = $1 WHERE id = $2`, [
      planned,
      id,
    ]);
    for (const step of steps)
      await runAsOwner(
        testDb.url,
        `INSERT INTO site_step (id, client_id, site_id, step, done_on, actor_id) VALUES ($1, $2, $3, $4, '2026-12-04', $5)`,
        [randomUUID(), a.id, id, step, pm.id],
      );
  }
  await runAsOwner(testDb.url, `UPDATE site SET archived_at = now() WHERE id = $1`, [ids.archived]);
});

afterAll(async () => {
  await t.close();
  await testDb.drop();
});

describe('lifecycle.readinessGaps.read (R9)', () => {
  it('flags only the project at D−2 without readiness confirmed; lists every active project', async () => {
    const rows = await t.kernel.read(readinessGaps, system, {});
    const byId = new Map(rows.map((r) => [r.siteId, r]));
    expect(byId.get(ids.atD2 ?? '')).toMatchObject({
      r9: true,
      plannedInstallationDate: '2026-12-09',
      workingDaysToInstallation: 2,
    });
    for (const name of ['atD3', 'confirmed', 'installed', 'unplanned'])
      expect(byId.get(ids[name] ?? '')?.r9, name).toBe(false);
    expect(byId.has(ids.archived ?? '')).toBe(false);
  });

  it('R32: flags readiness not confirmed from D−20 (exactly D−20 yes, D−21 no), never once confirmed or installed', async () => {
    const rows = await t.kernel.read(readinessGaps, system, {});
    const r32 = Object.fromEntries(
      ['atD20', 'atD21', 'confirmedD20', 'atD2', 'confirmed', 'installed', 'unplanned'].map((n) => [
        n,
        rows.find((r) => r.siteId === ids[n])?.r32,
      ]),
    );
    expect(r32).toEqual({
      atD20: true,
      atD21: false,
      confirmedD20: false,
      atD2: true,
      confirmed: false,
      installed: false,
      unplanned: false,
    });
  });

  it('R4: from the working day after the planned one, for a ready store whose installation is not recorded', async () => {
    const late = async () =>
      (await t.kernel.read(readinessGaps, system, {}))
        .filter((r) => r.r4)
        .map((r) => Object.keys(ids).find((n) => ids[n] === r.siteId));
    clock.set(new Date('2026-12-09T09:00:00Z'));
    expect(await late()).toEqual([]);
    clock.set(new Date('2026-12-10T09:00:00Z'));
    // atD2 is past its date too, but R9 already asks about it.
    expect(await late()).toEqual(['confirmed']);
    clock.set(new Date('2026-12-07T09:00:00Z'));
  });

  it('R55: the working day before, ready and without a go/no-go; without readiness it is left to R9', async () => {
    const due = async () =>
      (await t.kernel.read(readinessGaps, system, {}))
        .filter((r) => r.r55)
        .map((r) => Object.keys(ids).find((n) => ids[n] === r.siteId));
    expect(await due()).toEqual([]);
    clock.set(new Date('2026-12-08T09:00:00Z'));
    expect(await due()).toEqual(['confirmed']);
    clock.set(new Date('2026-12-07T09:00:00Z'));
  });

  it('R57: from 3 working days before the installation the store is to be told of the visit', async () => {
    const due = async () =>
      (await t.kernel.read(readinessGaps, system, {})).find((r) => r.siteId === ids.confirmed)?.r57;
    clock.set(new Date('2026-12-03T09:00:00Z'));
    expect(await due()).toBe(false);
    clock.set(new Date('2026-12-04T09:00:00Z'));
    expect(await due()).toBe(true);
    clock.set(new Date('2026-12-07T09:00:00Z'));
  });

  it('R54: a card that came back 2 working days ago and is not checked; no form open is said', async () => {
    const place = { clientId: ids.client ?? '', countryCode: 'GB', cityCode: 'LON', cityName: 'London' };
    const back = async (name: string, on: string) => {
      const { id } = await t.kernel.execute(createSite, pm, { ...place, name, standard: 'S' }, 'test');
      await runAsOwner(
        testDb.url,
        `INSERT INTO site_step (id, client_id, site_id, step, done_on, actor_id) VALUES ($1, $2, $3, 'card_received', $4, $5)`,
        [randomUUID(), ids.client, id, on, pm.id],
      );
      return id;
    };
    const [thursday, friday] = [await back('r54-thu', '2026-12-03'), await back('r54-fri', '2026-12-04')];
    const r54 = async (id: string) =>
      (await t.kernel.read(readinessGaps, system, {})).find((r) => r.siteId === id)?.r54;
    expect(await r54(thursday)).toEqual({ received: '2026-12-03', missing: null });
    expect(await r54(friday)).toBeNull();

    const [template, request] = [randomUUID(), randomUUID()];
    await runAsOwner(
      testDb.url,
      `INSERT INTO form_template (id, client_id, name, version, created_by) VALUES ($1, $2, 'Site card', 1, $3)`,
      [template, ids.client, pm.id],
    );
    await runAsOwner(
      testDb.url,
      `INSERT INTO form_field (id, template_id, key, section, sort_order, label_en, label_zh, type, requirement, answered_by)
       VALUES ($1, $2, 'address', 'A', 1, 'Address', '地址', 'text', 'required', 'market')`,
      [randomUUID(), template],
    );
    await runAsOwner(
      testDb.url,
      `INSERT INTO form_request (id, client_id, site_id, template_id, created_by) VALUES ($1, $2, $3, $4, $5)`,
      [request, ids.client, thursday, template, pm.id],
    );
    expect(await r54(thursday)).toEqual({ received: '2026-12-03', missing: ['Address'] });
  });

  it('R56: the working day after the installation, until its visit is recorded; earlier installations are left', async () => {
    const place = { clientId: ids.client ?? '', countryCode: 'GB', cityCode: 'LON', cityName: 'London' };
    const { id } = await t.kernel.execute(createSite, pm, { ...place, name: 'r56', standard: 'S' }, 'test');
    await runAsOwner(
      testDb.url,
      `INSERT INTO site_step (id, client_id, site_id, step, done_on, actor_id) VALUES ($1, $2, $3, 'installed', '2027-01-08', $4)`,
      [randomUUID(), ids.client, id, pm.id],
    );
    const visit = (type: string) =>
      runAsOwner(
        testDb.url,
        `INSERT INTO visit (id, client_id, site_id, type, visit_date, attendees, summary, coverage_done, coverage_total, recorded_by)
         VALUES ($1, $2, $3, $4, '2027-01-08', '[{"name":"Crew lead","side":"third_party"}]', 'Done', 1, 1, $5)`,
        [randomUUID(), ids.client, id, type, pm.id],
      );
    const r56 = async (site: string) =>
      (await t.kernel.read(readinessGaps, system, {})).find((r) => r.siteId === site)?.r56;
    clock.set(new Date('2027-01-08T17:00:00Z'));
    expect(await r56(id)).toBeNull();
    clock.set(new Date('2027-01-11T09:00:00Z'));
    expect(await r56(id)).toBe('2027-01-08');
    expect(await r56(ids.installed ?? '')).toBeNull();
    await visit('site_survey');
    expect(await r56(id)).toBe('2027-01-08');
    await visit('installation');
    expect(await r56(id)).toBeNull();
    clock.set(new Date('2026-12-07T09:00:00Z'));
  });

  it('R7: flags the card 10 calendar days after card_requested, not at day 9, never without the request or once complete', async () => {
    const place = {
      clientId: ids.client ?? '',
      countryCode: 'GB',
      cityCode: 'LON',
      cityName: 'London',
      standard: 'S',
    };
    const cases: [string, [string, string][]][] = [
      ['day10', [['card_requested', '2026-11-27']]],
      ['day9', [['card_requested', '2026-11-28']]],
      [
        'complete',
        [
          ['card_requested', '2026-11-01'],
          ['card_received', '2026-11-02'],
          ['card_complete', '2026-11-20'],
        ],
      ],
    ];
    const r7: Record<string, boolean | undefined> = {};
    for (const [name, steps] of cases) {
      const { id } = await t.kernel.execute(createSite, pm, { ...place, name: `r7-${name}` }, 'test');
      ids[name] = id;
      for (const [step, on] of steps)
        await runAsOwner(
          testDb.url,
          `INSERT INTO site_step (id, client_id, site_id, step, done_on, actor_id) VALUES ($1, $2, $3, $4, $5, $6)`,
          [randomUUID(), ids.client, id, step, on, pm.id],
        );
    }
    const rows = await t.kernel.read(readinessGaps, system, {});
    for (const n of ['day10', 'day9', 'complete', 'unplanned'])
      r7[n] = rows.find((r) => r.siteId === ids[n])?.r7;
    expect(r7).toEqual({ day10: true, day9: false, complete: false, unplanned: false });
  });

  describe('R31 readiness evidence', () => {
    const field: Record<string, string> = {};
    let clientId = '';
    let ladderAnswer = '';
    let d2Request = '';
    const sql = (q: string, p: unknown[]) => runAsOwner(testDb.url, q, p);
    const r31Of = async (name: string) =>
      (await t.kernel.read(readinessGaps, system, {})).find((r) => r.siteId === ids[name])?.r31;

    beforeAll(async () => {
      clientId = ids.client ?? '';
      const template = randomUUID();
      await sql(
        `INSERT INTO form_template (id, client_id, name, version, created_by) VALUES ($1, $2, 'Market Input', 1, $3)`,
        [template, clientId, pm.id],
      );
      const fields: [string, string, string][] = [
        ['cables', 'checklist_item', 'd_minus_2'],
        ['ladder', 'checklist_item', 'd_minus_2'],
        ['parked', 'checklist_item', 'd_minus_2'],
        ['permits', 'checklist_item', 'd_minus_20'],
      ];
      for (const [i, [key, type, due]] of fields.entries()) {
        field[key] = randomUUID();
        await sql(
          `INSERT INTO form_field (id, template_id, key, section, sort_order, label_en, label_zh, type, requirement,
             answered_by, due_offset) VALUES ($1, $2, $3, 'C', $4, $3, $3, $5, 'required', 'market', $6)`,
          [field[key], template, key, i, type, due],
        );
      }
      for (const name of ['atD2', 'atD3']) {
        const request = randomUUID();
        await sql(
          `INSERT INTO form_request (id, client_id, site_id, template_id, created_by) VALUES ($1, $2, $3, $4, $5)`,
          [request, clientId, ids[name], template, pm.id],
        );
        if (name !== 'atD2') continue;
        d2Request = request;
        const cables = randomUUID();
        ladderAnswer = randomUUID();
        await sql(
          `INSERT INTO form_answer (id, client_id, request_id, field_id, value, answered_by, answered_via)
           VALUES ($1, $3, $4, $5, '{"answer":"yes"}', $7, 'staff'), ($2, $3, $4, $6, '{"answer":"yes"}', $7, 'staff')`,
          [cables, ladderAnswer, clientId, request, field.cables, field.ladder, pm.id],
        );
        await sql(
          `INSERT INTO stored_file (id, client_id, owner_type, owner_id, sop_folder, object_key, sha256, size_bytes,
             mime_type, original_name, uploaded_by, uploaded_via)
           VALUES ($1, $2, 'form_answer', $3, '05', $4, $5, 10, 'image/jpeg', 'cables.jpg', $6, 'web')`,
          [randomUUID(), clientId, cables, `test/${randomUUID()}`, 'a'.repeat(64), pm.id],
        );
        await sql(
          `INSERT INTO form_field_override (id, client_id, country_code, site_id, field_id, action, reason, created_by)
           VALUES ($1, $2, 'GB', $3, $4, 'disable', 'Not needed in this store', $5)`,
          [randomUUID(), clientId, ids[name], field.parked, pm.id],
        );
      }
    });

    it('hit at D−2: names the items without evidence (unanswered or "yes" only); skips D−20 and disabled items', async () => {
      expect(await r31Of('atD2')).toEqual(['ladder']);
    });

    it('a photo the market sent settles the item once a person confirmed it (MI-5, D-46 (2))', async () => {
      const file = randomUUID();
      await sql(
        `INSERT INTO stored_file (id, client_id, owner_type, owner_id, field_id, sop_folder, object_key, sha256,
           size_bytes, mime_type, original_name, uploaded_by, uploaded_via)
         VALUES ($1, $2, 'form_request', $3, $4, '02', $5, $6, 10, 'image/jpeg', 'ladder.jpg', $7, 'market_link')`,
        [file, clientId, d2Request, field.ladder, `test/${file}`, 'b'.repeat(64), randomUUID()],
      );
      expect(await r31Of('atD2')).toEqual(['ladder']);
      await sql('UPDATE stored_file SET confirmed_by = $2, confirmed_at = now() WHERE id = $1', [
        file,
        pm.id,
      ]);
      expect(await r31Of('atD2')).toEqual([]);
      await sql('UPDATE stored_file SET archived_at = now() WHERE id = $1', [file]);
    });

    it('R53: the check due now, 14 or 7 calendar days before, with every readiness item still open', async () => {
      const r53 = async () => {
        const rows = await t.kernel.read(readinessGaps, system, {});
        return (name: string) => rows.find((r) => r.siteId === ids[name])?.r53;
      };
      const now = await r53();
      // Unlike R31, an item due at D−20 counts, and so does one answered without "done".
      expect(now('atD3')?.days).toBe(7);
      expect(now('atD3')?.open).toEqual(['cables', 'ladder', 'parked', 'permits']);
      expect([now('confirmed'), now('installed'), now('unplanned'), now('atD20')]).toEqual([
        null,
        null,
        null,
        null,
      ]);
      clock.set(new Date('2026-11-26T09:00:00Z')); // 13 days before atD2, 14 before atD3
      const early = await r53();
      expect([early('atD2')?.days, early('atD3')?.days]).toEqual([14, 14]);
      clock.set(new Date('2026-12-07T09:00:00Z'));
    });

    it('no hit at D−3, or without a request', async () => {
      expect(await r31Of('atD3')).toEqual([]);
      expect(await r31Of('atD20')).toEqual([]);
    });

    it('clears once the item carries written evidence (a newer answer supersedes the old one)', async () => {
      await sql(`UPDATE form_answer SET superseded_at = now() WHERE id = $1`, [ladderAnswer]);
      await sql(
        `INSERT INTO form_answer (id, client_id, request_id, field_id, value, answered_by, answered_via)
         VALUES ($1, $2, $3, $4, '{"answer":"yes","evidence":"Ladder on site, confirmed by the store"}', $5, 'staff')`,
        [randomUUID(), clientId, d2Request, field.ladder, pm.id],
      );
      expect(await r31Of('atD2')).toEqual([]);
    });
  });

  it('only the system actor runs it', async () => {
    await expect(t.kernel.read(readinessGaps, pm, {})).rejects.toBeInstanceOf(Forbidden);
  });
});
