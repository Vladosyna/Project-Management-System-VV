// Project notes — D-57 (2), Vlad 1 Dec: a separate block of current information on a project, kept with every edit;
// each save also shows in the feed in time order. Internal unless a person marks a note for the client (D-57 (3)).
// Anonymised data only.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { aClientActor, aStaffActor, countRows } from '@ocs/testing';
import { Forbidden, NotFound, ValidationFailed } from '../../kernel/index.ts';
import { archiveNote } from '../commands/archive-note.ts';
import { saveNote } from '../commands/save-note.ts';
import { projectFeed } from '../queries/project-feed.ts';
import { projectNotes } from '../queries/project-notes.ts';
import { openWorkWorld, type WorkWorld } from './fixture.ts';

const pm = aStaffActor({ roles: ['pm'] });
const rnd = aStaffActor({ roles: ['rnd'] });
let tick = Date.parse('2026-12-01T08:00:00Z');
const clock = () => new Date((tick += 60_000));
let w: WorkWorld;
const save = (input: Record<string, unknown>, actor = pm) =>
  w.t.kernel.execute(saveNote, actor, { siteId: w.siteId, ...input }, 'test');
const notes = (actor = pm) => w.t.kernel.read(projectNotes, actor, { siteId: w.siteId });

beforeAll(async () => {
  w = await openWorkWorld({ clock });
  w.t.grant(pm, saveNote.permission, archiveNote.permission, projectNotes.permission, projectFeed.permission);
  w.t.grant(rnd, projectNotes.permission);
  await w.account(pm);
});

afterAll(async () => {
  await w.close();
});

describe('project notes (D-57 (2))', () => {
  it('refuses a role without the right, an AI agent, an empty note and an unknown store or note', async () => {
    await expect(save({ body: 'x' }, rnd)).rejects.toBeInstanceOf(Forbidden);
    await expect(save({ body: 'x' }, { ...pm, via: 'mcp:test-agent' })).rejects.toBeInstanceOf(Forbidden);
    await expect(save({ body: '  ' })).rejects.toBeInstanceOf(ValidationFailed);
    await expect(save({ body: 'x', siteId: randomUUID() })).rejects.toBeInstanceOf(NotFound);
    await expect(save({ body: 'x', noteId: randomUUID() })).rejects.toBeInstanceOf(NotFound);
  });

  it('adds a note, keeps every edit, and lists current notes newest first with their history', async () => {
    const { id } = await save({ body: 'Landlord: ceiling access only after 20:00' });
    await save({ body: 'Store opens 10:00', visibility: 'client' });
    await save({ noteId: id, body: 'Landlord: ceiling access after 20:00, keys at security' });
    const list = await notes();
    expect(list.map((n) => n.body)).toEqual([
      'Landlord: ceiling access after 20:00, keys at security',
      'Store opens 10:00',
    ]);
    expect(list[0]?.history.map((h) => h.body)).toEqual([
      'Landlord: ceiling access after 20:00, keys at security',
      'Landlord: ceiling access only after 20:00',
    ]);
    expect(await countRows(w.testDb.url, 'audit_event WHERE command = $1', [saveNote.name])).toBe(3);
  });

  it('shows each save in the feed in time order; a client sees only notes marked for it, without history', async () => {
    const feed = await w.t.kernel.read(projectFeed, pm, { siteId: w.siteId });
    expect(feed.items.filter((f) => f.kind.startsWith('note')).map((f) => [f.kind, f.text])).toEqual([
      ['note_edited', 'Landlord: ceiling access after 20:00, keys at security'],
      ['note_added', 'Store opens 10:00'],
      ['note_added', 'Landlord: ceiling access only after 20:00'],
    ]);
    const client = aClientActor(w.clientId);
    w.t.grant(client, projectFeed.permission, projectNotes.permission);
    const seen = await w.t.kernel.read(projectFeed, client, { siteId: w.siteId });
    expect(seen.items.filter((f) => f.kind.startsWith('note')).map((f) => f.text)).toEqual([
      'Store opens 10:00',
    ]);
    const clientNotes = await notes(client);
    expect(clientNotes.map((n) => [n.body, n.history.length])).toEqual([['Store opens 10:00', 0]]);
  });

  it('archives a note: gone from the block and the client feed, history kept', async () => {
    const [shared] = (await notes()).filter((n) => n.visibility === 'client');
    if (!shared) throw new Error('fixture');
    await w.t.kernel.execute(archiveNote, pm, { noteId: shared.id }, 'test');
    expect((await notes()).map((n) => n.body)).not.toContain('Store opens 10:00');
    await expect(w.t.kernel.execute(archiveNote, pm, { noteId: shared.id }, 'test')).rejects.toBeInstanceOf(
      NotFound,
    );
    expect(await countRows(w.testDb.url, 'project_note_version WHERE note_id = $1', [shared.id])).toBe(1);
  });
});
