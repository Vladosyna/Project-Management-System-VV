// D-96: writing the internal wiki — a version per save, nothing overwritten unseen, one article per title. Invented texts.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import type { z } from 'zod';
import { aStaffActor, countRows, createTestDatabase, type TestDatabase } from '@ocs/testing';
import {
  Conflict,
  Forbidden,
  NotFound,
  openTestKernel,
  ValidationFailed,
  type Command,
  type TestKernel,
} from '../../kernel/index.ts';
import { addPicture } from '../commands/add-picture.ts';
import { archiveArticle } from '../commands/archive-article.ts';
import { saveArticle } from '../commands/save-article.ts';
import { picture } from '../queries/picture.ts';

const pm = aStaffActor({ roles: ['pm'] });
const other = aStaffActor({ roles: ['finance'] });
let testDb: TestDatabase;
let t: TestKernel;
const run = <S extends z.ZodType, R>(cmd: Command<S, R>, input: unknown, actor: typeof pm = pm) =>
  t.kernel.execute(cmd, actor, input, 'test');
const text = (title: string, body = 'Some words.') => ({ title, body, section: 'devices' });
const versions = (id: string) => countRows(testDb.url, 'wiki_article_version WHERE article_id = $1', [id]);

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  t = await openTestKernel(testDb.url);
  t.grant(pm, saveArticle.permission, archiveArticle.permission, addPicture.permission, picture.permission);
});
afterAll(async () => {
  await t.close();
  await testDb.drop();
});

it('every save is a version that says what changed; a text changed meanwhile is not overwritten', async () => {
  const { id } = await run(saveArticle, text('Mounting', 'First'));
  const next = { articleId: id, ...text('Mounting', 'Second'), basedOn: 1 };
  await expect(run(saveArticle, next)).rejects.toBeInstanceOf(ValidationFailed);
  expect(await run(saveArticle, { ...next, summary: 'Better words' })).toEqual({ id, version: 2 });
  await expect(run(saveArticle, { ...next, summary: 'On the old text' })).rejects.toBeInstanceOf(Conflict);
  const same = { ...next, basedOn: 2, summary: 'Nothing new' };
  await expect(run(saveArticle, same)).rejects.toBeInstanceOf(Conflict);
  await run(saveArticle, { ...next, body: 'First', basedOn: 2, summary: 'Back to version 1' });
  expect(await versions(id)).toBe(3);
});

it('one article per title; an archived one frees its title and keeps its versions', async () => {
  const { id } = await run(saveArticle, text('Beams'));
  await expect(run(saveArticle, text('BEAMS'))).rejects.toBeInstanceOf(Conflict);
  await expect(run(saveArticle, text('Beams [new]'))).rejects.toBeInstanceOf(ValidationFailed);
  await run(archiveArticle, { articleId: id, reason: 'Written anew' });
  await run(saveArticle, text('Beams'));
  const late = { articleId: id, basedOn: 1, summary: 'Too late', ...text('Beams 2') };
  await expect(run(saveArticle, late)).rejects.toBeInstanceOf(NotFound);
  expect(await versions(id)).toBe(1);
});

it('refuses staff without the right, and an AI agent: it proposes', async () => {
  const agent = { ...pm, via: 'mcp:test-agent' };
  for (const who of [other, agent])
    await expect(run(saveArticle, text('Not mine'), who)).rejects.toBeInstanceOf(Forbidden);
  const { id } = await run(saveArticle, text('Cables'));
  await expect(run(archiveArticle, { articleId: id, reason: 'No use' }, agent)).rejects.toBeInstanceOf(
    Forbidden,
  );
});

it('a picture is added by a person who writes articles, never by an agent, and found by its id', async () => {
  const input = {
    ...{ objectKey: `wiki/${randomUUID()}`, sha256: 'a'.repeat(64), sizeBytes: 3 },
    ...{ mimeType: 'image/png' as const, name: 'beam.png' },
  };
  const { id } = await run(addPicture, input);
  expect(await t.kernel.read(picture, pm, { fileId: id })).toMatchObject({ objectKey: input.objectKey });
  await expect(t.kernel.read(picture, pm, { fileId: randomUUID() })).rejects.toBeInstanceOf(NotFound);
  for (const who of [other, { ...pm, via: 'mcp:test-agent' }])
    await expect(run(addPicture, input, who)).rejects.toBeInstanceOf(Forbidden);
  await expect(run(addPicture, { ...input, objectKey: 'sites/x' })).rejects.toBeInstanceOf(ValidationFailed);
});
