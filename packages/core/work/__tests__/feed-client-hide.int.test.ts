// work.feedItem.hide / unhide — D-57 (3), Vlad 1 Dec: the client sees the project feed, and staff can hide any item
// from it. Kinds that are internal by nature are never shown, so they cannot be hidden either. Anonymised data only.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { aClientActor, aStaffActor, countRows } from '@ocs/testing';
import { Conflict, Forbidden, NotFound, ValidationFailed } from '../../kernel/index.ts';
import { addComment } from '../commands/add-comment.ts';
import { createAction } from '../commands/create-action.ts';
import { hideFeedItem } from '../commands/hide-feed-item.ts';
import { unhideFeedItem } from '../commands/unhide-feed-item.ts';
import { projectFeed } from '../queries/project-feed.ts';
import { openWorkWorld, type WorkWorld } from './fixture.ts';

const pm = aStaffActor({ roles: ['pm'] });
let w: WorkWorld;
let client: ReturnType<typeof aClientActor>;
let shared: string;
const hide = (input: Record<string, unknown>, actor = pm) =>
  w.t.kernel.execute(hideFeedItem, actor, { siteId: w.siteId, kind: 'comment', ...input }, 'test');
const unhide = (input: Record<string, unknown>, actor = pm) =>
  w.t.kernel.execute(unhideFeedItem, actor, { siteId: w.siteId, kind: 'comment', ...input }, 'test');
const comments = async (actor: Parameters<typeof w.t.kernel.read>[1]) =>
  (await w.t.kernel.read(projectFeed, actor, { siteId: w.siteId })).items.filter((f) => f.kind === 'comment');

beforeAll(async () => {
  w = await openWorkWorld();
  client = aClientActor(w.clientId);
  w.t.grant(
    pm,
    addComment.permission,
    createAction.permission,
    hideFeedItem.permission,
    unhideFeedItem.permission,
    projectFeed.permission,
  );
  w.t.grant(client, projectFeed.permission, hideFeedItem.permission);
  await w.account(pm);
  ({ id: shared } = await w.t.kernel.execute(
    addComment,
    pm,
    { siteId: w.siteId, body: 'Cabling finished', visibility: 'client' },
    'test',
  ));
});

afterAll(async () => {
  await w.close();
});

describe('hiding feed items from the client (D-57 (3))', () => {
  it('hides an item: the client no longer sees it, staff see it marked hidden; unhiding shows it again', async () => {
    expect((await comments(client)).map((f) => f.text)).toEqual(['Cabling finished']);
    await hide({ itemId: shared, reason: 'Wording to be agreed' });
    expect(await comments(client)).toEqual([]);
    expect((await comments(pm)).map((f) => [f.text, f.hiddenFromClient])).toEqual([
      ['Cabling finished', true],
    ]);
    await expect(hide({ itemId: shared })).rejects.toBeInstanceOf(Conflict);
    await unhide({ itemId: shared });
    expect((await comments(client)).map((f) => [f.text, f.hiddenFromClient])).toEqual([
      ['Cabling finished', false],
    ]);
    await expect(unhide({ itemId: shared })).rejects.toBeInstanceOf(NotFound);
    expect(await countRows(w.testDb.url, 'feed_client_hide WHERE item_id = $1', [shared])).toBe(1);
    expect(await countRows(w.testDb.url, 'audit_event WHERE command = $1', [hideFeedItem.name])).toBe(1);
  });

  it('hides a client-visible action too', async () => {
    const { id } = await w.t.kernel.execute(
      createAction,
      pm,
      {
        siteId: w.siteId,
        title: 'Provide the floor plan',
        owner: { name: 'Person A' },
        due: '2099-11-09',
        source: { kind: 'mail', ref: 'Message 0001' },
        visibility: 'client',
      },
      'test',
    );
    await hide({ kind: 'action_created', itemId: id });
    const seen = await w.t.kernel.read(projectFeed, client, { siteId: w.siteId });
    expect(seen.items.filter((f) => f.kind === 'action_created')).toEqual([]);
  });

  it('refuses a kind that never reaches a client, an unknown item, a client and an AI agent', async () => {
    await expect(hide({ kind: 'supplier_invoice', itemId: randomUUID() })).rejects.toBeInstanceOf(
      ValidationFailed,
    );
    await expect(hide({ itemId: randomUUID() })).rejects.toBeInstanceOf(NotFound);
    await expect(hide({ itemId: shared }, client)).rejects.toBeInstanceOf(Forbidden);
    await expect(hide({ itemId: shared }, { ...pm, via: 'mcp:test-agent' })).rejects.toBeInstanceOf(
      Forbidden,
    );
  });
});
