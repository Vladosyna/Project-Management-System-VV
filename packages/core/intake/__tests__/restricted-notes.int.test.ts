// intake.restrictedNote.* — E2 AC7, D-28: the Sales owner, the PM, the director and the sponsor write and read a project's
// restricted notes; nobody else, and the text never reaches the audit. The Sales owner comes from the Handover Card: a
// salesperson names only themselves and only when nobody is named. Anonymised data only.
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { aStaffActor, countRows, createTestDatabase, runAsOwner, type TestDatabase } from '@ocs/testing';
import { Forbidden, NotFound, openTestKernel, RuleViolation, type TestKernel } from '../../kernel/index.ts';
import { createClient, createSite } from '../../org/index.ts';
import { addRestrictedNote, archiveRestrictedNote } from '../commands/add-restricted-note.ts';
import { saveHandoverCard } from '../commands/save-handover-card.ts';
import { restrictedNotes } from '../queries/restricted-notes.ts';

const director = aStaffActor({ roles: ['director'] });
const pm = aStaffActor({ roles: ['pm'] });
const otherPm = aStaffActor({ roles: ['pm'] });
const seller = aStaffActor({ roles: ['sales'] });
const otherSeller = aStaffActor({ roles: ['sales'] });
const admin = aStaffActor({ roles: ['admin'] });
let testDb: TestDatabase;
let t: TestKernel;
let siteId: string;
const TEXT = 'Promised a second visit at no cost';
const add = (actor: typeof pm) =>
  t.kernel.execute(addRestrictedNote, actor, { siteId, itemCode: 'F1', body: TEXT }, 'test');
const read = (actor: typeof pm) => t.kernel.read(restrictedNotes, actor, { siteId });
const nameOwner = (actor: typeof pm, salesOwnerId: string) =>
  t.kernel.execute(
    saveHandoverCard,
    actor,
    {
      siteId,
      content: { identification: { projectType: 'new', salesOwnerId } },
      items: [],
      installsOrConfigures: true,
      newClientOrPlace: true,
    },
    'test',
  );

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  t = await openTestKernel(testDb.url);
  t.grant(admin, createClient.permission, createSite.permission);
  const { id: clientId } = await t.kernel.execute(
    createClient,
    admin,
    { shortCode: 'CLIENTA', name: 'Client A' },
    'test',
  );
  const place = { countryCode: 'ES', cityCode: 'MAD', cityName: 'Madrid', name: 'Site 001', standard: 'S' };
  ({ id: siteId } = await t.kernel.execute(createSite, admin, { clientId, ...place }, 'test'));
  await runAsOwner(testDb.url, 'UPDATE site SET pm_id = $2 WHERE id = $1', [siteId, pm.id]);
  for (const a of [seller, otherSeller])
    await runAsOwner(
      testDb.url,
      `INSERT INTO auth."user" (id, name, email, kind) VALUES ($1, 'Person', $2, 'staff')`,
      [a.id, `${a.id}@example.com`],
    );
  for (const a of [director, pm, otherPm, seller, otherSeller])
    t.grant(
      a,
      addRestrictedNote.permission,
      archiveRestrictedNote.permission,
      restrictedNotes.permission,
      saveHandoverCard.permission,
    );
});

afterAll(async () => {
  await t.close();
  await testDb.drop();
});

describe('restricted notes — E2 AC7, D-28', () => {
  it('the PM writes, the director reads; another PM is refused and learns nothing', async () => {
    const { id } = await add(pm);
    expect(await read(director)).toMatchObject([{ id, itemCode: 'F1', body: TEXT, authorId: pm.id }]);
    await expect(read(otherPm)).rejects.toBeInstanceOf(Forbidden);
    await expect(add(otherPm)).rejects.toBeInstanceOf(Forbidden);
    await expect(
      t.kernel.execute(archiveRestrictedNote, otherPm, { noteId: id }, 'test'),
    ).rejects.toBeInstanceOf(NotFound);
    expect(await countRows(testDb.url, `audit_event WHERE after::text LIKE $1`, [`%${TEXT}%`])).toBe(0);
    expect(await countRows(testDb.url, `audit_event WHERE command = $1`, [addRestrictedNote.name])).toBe(1);
  });

  it('a salesperson becomes the Sales owner through the card, once; only a director changes it', async () => {
    await expect(read(seller)).rejects.toBeInstanceOf(Forbidden);
    await expect(nameOwner(seller, otherSeller.id)).rejects.toBeInstanceOf(RuleViolation);
    await nameOwner(seller, seller.id);
    expect(await read(seller)).toHaveLength(1);
    await expect(nameOwner(otherSeller, otherSeller.id)).rejects.toBeInstanceOf(RuleViolation);
    await nameOwner(director, otherSeller.id);
    await expect(read(seller)).rejects.toBeInstanceOf(Forbidden);
    expect(await read(otherSeller)).toHaveLength(1);
  });

  it('an archived note leaves the list and stays in the database', async () => {
    const { id } = await add(director);
    await t.kernel.execute(archiveRestrictedNote, pm, { noteId: id }, 'test');
    expect((await read(pm)).map((n) => n.id)).not.toContain(id);
    expect(await countRows(testDb.url, 'restricted_note WHERE id = $1', [id])).toBe(1);
  });
});
