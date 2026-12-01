// work.companyFeed.read — D-57 (1), Vlad 1 Dec: the latest updates of all a company's projects, filterable by country,
// each naming its project; a client sees its own company's client-visible items only. Anonymised data only.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { aClientActor, aStaffActor, runAsOwner } from '@ocs/testing';
import { createClient, createSite } from '../../org/index.ts';
import { addComment } from '../commands/add-comment.ts';
import { companyFeed } from '../queries/company-feed.ts';
import { openWorkWorld, type WorkWorld } from './fixture.ts';

const pm = aStaffActor({ roles: ['pm', 'director'] });
let tick = Date.parse('2026-12-01T08:00:00Z');
const clock = () => new Date((tick += 60_000));
let w: WorkWorld;
let ptSite: string;
let otherClient: string;
const comment = (siteId: string, body: string, visibility: 'internal' | 'client' = 'internal') =>
  w.t.kernel.execute(addComment, pm, { siteId, body, visibility }, 'test');
const feed = (input: Record<string, unknown>, actor = pm) =>
  w.t.kernel.read(companyFeed, actor, { clientId: w.clientId, ...input });

beforeAll(async () => {
  w = await openWorkWorld({ clock });
  w.t.grant(
    pm,
    addComment.permission,
    companyFeed.permission,
    createSite.permission,
    createClient.permission,
  );
  await w.account(pm);
  const place = { countryCode: 'PT', cityCode: 'LIS', cityName: 'Lisbon', name: 'Site 101', standard: 'S' };
  ({ id: ptSite } = await w.t.kernel.execute(createSite, pm, { clientId: w.clientId, ...place }, 'test'));
  const b = await w.t.kernel.execute(createClient, pm, { shortCode: 'CLIENTB', name: 'Client B' }, 'test');
  otherClient = b.id;
  const bSite = await w.t.kernel.execute(
    createSite,
    pm,
    {
      clientId: b.id,
      countryCode: 'ES',
      cityCode: 'MAD',
      cityName: 'Madrid',
      name: 'Site 201',
      standard: 'S',
    },
    'test',
  );
  await comment(w.siteId, 'Madrid: cabling done', 'client');
  await comment(ptSite, 'Lisbon: survey booked');
  await comment(bSite.id, 'Client B: not ours');
});

afterAll(async () => {
  await w.close();
});

describe('company feed (D-57 (1))', () => {
  it("lists every project's updates newest first, each with its project, and only this company's", async () => {
    const page = await feed({});
    expect(page.items.map((f) => [f.text, f.project.projectId])).toEqual([
      ['Lisbon: survey booked', 'CLIENTA-PT-LIS-001'],
      ['Madrid: cabling done', 'CLIENTA-ES-MAD-001'],
    ]);
  });

  it('filters by country and pages without gaps', async () => {
    expect((await feed({ countryCode: 'ES' })).items.map((f) => f.text)).toEqual(['Madrid: cabling done']);
    const first = await feed({ limit: 1 });
    expect(first.items.map((f) => f.text)).toEqual(['Lisbon: survey booked']);
    const rest = await feed({ limit: 1, cursor: first.nextCursor });
    expect(rest.items.map((f) => f.text)).toEqual(['Madrid: cabling done']);
  });

  it("shows a client only its company's client-visible items on stores open to it; another company nothing", async () => {
    // A client sees the stores open to it (site visibility, RLS) — here the Madrid one.
    await runAsOwner(w.testDb.url, `UPDATE site SET visibility = 'client' WHERE id = $1`, [w.siteId]);
    const client = aClientActor(w.clientId);
    w.t.grant(client, companyFeed.permission);
    expect((await feed({}, client)).items.map((f) => f.text)).toEqual(['Madrid: cabling done']);
    const other = aClientActor(otherClient);
    w.t.grant(other, companyFeed.permission);
    expect((await feed({}, other)).items).toEqual([]);
  });
});
