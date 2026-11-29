// E11 AC3: the programme tracker CSV download is for internal staff only — an external (client) user gets 403, a PM
// gets the file, and the commercial columns appear only for an actor who may read commercial data. Anonymised data.
import { Hono } from 'hono';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import type { Actor } from '@ocs/contracts';
import { aClientActor, aStaffActor, createTestDatabase, type TestDatabase } from '@ocs/testing';
import { portfolio } from '@ocs/core/commercial';
import { openTestKernel, type TestKernel } from '@ocs/core/kernel';
import { programmeTracker } from '@ocs/core/lifecycle';
import { createClient, createSite } from '@ocs/core/org';
import { errorResponse } from '../errors.ts';
import { programmeTrackerFile } from '../reports.ts';

const pm = aStaffActor({ roles: ['pm'] });
const director = aStaffActor({ roles: ['director'] });
let client: Actor;
let testDb: TestDatabase;
let t: TestKernel;

const download = async (actor: Actor) => {
  const app = new Hono();
  app.onError((err, c) => errorResponse(err, c));
  app.get('/programme-tracker/export.csv', async (c) => {
    const file = await programmeTrackerFile(t, actor, {}, '2026-11-28');
    return c.body(file.body, 200, { 'Content-Disposition': `attachment; filename="${file.filename}"` });
  });
  return app.request('/programme-tracker/export.csv');
};

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  t = await openTestKernel(testDb.url);
  t.grant(pm, createClient.permission, createSite.permission, programmeTracker.permission);
  t.grant(director, programmeTracker.permission, portfolio.permission);
  const a = await t.kernel.execute(createClient, pm, { shortCode: 'CLIENTA', name: 'Client A' }, 'test');
  client = aClientActor(a.id);
  await t.kernel.execute(
    createSite,
    pm,
    {
      clientId: a.id,
      countryCode: 'ES',
      cityCode: 'MAD',
      cityName: 'Madrid',
      standard: 'S',
      name: 'Store 001',
    },
    'test',
  );
});

afterAll(async () => {
  await t.close();
  await testDb.drop();
});

describe('GET /programme-tracker/export.csv (E11 AC3)', () => {
  it('refuses an external user with 403', async () => {
    expect((await download(client)).status).toBe(403);
  });

  it('gives staff the CSV, without commercial columns for a role that may not read them', async () => {
    const res = await download(pm);
    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Disposition')).toBe(
      'attachment; filename="programme-tracker-2026-11-28.csv"',
    );
    const [head, line] = (await res.text()).split('\r\n');
    expect(head).toContain('"projectId","site"');
    expect(head).not.toContain('poCount');
    expect(line).toContain('"Store 001","ES","Madrid","S"');
  });

  it('adds the commercial columns for a role that may read them', async () => {
    const [head] = (await (await download(director)).text()).split('\r\n');
    expect(head).toMatch(/"poCount","poEur","dpia"$/);
  });
});
