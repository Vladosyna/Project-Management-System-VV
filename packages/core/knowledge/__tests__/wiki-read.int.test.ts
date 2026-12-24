// D-96: the internal wiki — reading: links by title, versions, search; an AI agent proposes and a person accepts. Invented texts only.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, inject, it } from 'vitest';
import type { z } from 'zod';
import { aClientActor, aStaffActor, countRows, createTestDatabase, type TestDatabase } from '@ocs/testing';
import {
  Conflict,
  Forbidden,
  NotFound,
  openTestKernel,
  type Command,
  type TestKernel,
} from '../../kernel/index.ts';
import { createAiProposal, decideAiProposal } from '../../work/index.ts';
import { archiveArticle } from '../commands/archive-article.ts';
import { saveArticle } from '../commands/save-article.ts';
import { linksOf } from '../links.ts';
import { article } from '../queries/article.ts';
import { articles } from '../queries/articles.ts';

const pm = aStaffActor({ roles: ['pm'] });
const reader = aStaffActor({ roles: ['finance'] });
const agent = { ...pm, via: 'mcp:test-agent' };
let testDb: TestDatabase;
let t: TestKernel;
let n = 0;
const run = <S extends z.ZodType, R>(cmd: Command<S, R>, input: unknown, actor: typeof pm = pm) =>
  t.kernel.execute(cmd, actor, input, 'test');
const text = (title: string, body = 'Some words.') => ({ title, body, section: 'devices' });
const read = (input: z.input<typeof article.input>) => t.kernel.read(article, reader, input);
const list = (search?: string) => t.kernel.read(articles, reader, { search });
let title = '';

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  t = await openTestKernel(testDb.url);
  t.grant(pm, saveArticle.permission, archiveArticle.permission, createAiProposal.permission);
  t.grant(pm, decideAiProposal.permission);
  t.grant(reader, articles.permission, article.permission);
});
afterAll(async () => {
  await t.close();
  await testDb.drop();
});
beforeEach(() => {
  title = `Article ${String(++n)}`;
});

describe('the wiki — D-96', () => {
  it('an article comes with every version, newest first', async () => {
    const { id } = await run(saveArticle, text(title, 'First'));
    await run(saveArticle, { articleId: id, basedOn: 1, summary: 'Better words', ...text(title, 'Second') });
    const now = await read({ articleId: id });
    expect(now).toMatchObject({ version: 2, body: 'Second', section: 'devices' });
    expect(now.versions.map((v) => [v.version, v.body, v.summary])).toEqual([
      [2, 'Second', 'Better words'],
      [1, 'First', null],
    ]);
  });

  it('links lead to articles by title, also after a new name; what nobody wrote yet is wanted', async () => {
    const { id } = await run(saveArticle, text(title));
    const from = `${title} guide`;
    await run(saveArticle, text(from, `See [[${title.toUpperCase()}]] and [[Missing ${title}|this]].`));
    const renamed = { articleId: id, basedOn: 1, summary: 'Another name', ...text(`${title} new`) };
    await run(saveArticle, renamed);
    expect((await read({ title: from })).links).toEqual([
      { title: title.toUpperCase(), articleId: id },
      { title: `Missing ${title}`, articleId: null },
    ]);
    expect(await read({ title })).toMatchObject({ id, title: `${title} new`, linkedFrom: [{ title: from }] });
    expect((await list()).wanted).toContainEqual({ title: `Missing ${title}`, from: [from] });
    await run(archiveArticle, { articleId: id, reason: 'Not needed' });
    await expect(read({ articleId: id })).rejects.toBeInstanceOf(NotFound);
    expect((await read({ title: from })).links[0]?.articleId).toBeNull();
    expect(await countRows(testDb.url, 'wiki_article_version WHERE article_id = $1', [id])).toBe(2);
  });

  it('two articles never share a title; search finds words of the title first, then of the text', async () => {
    await run(saveArticle, text(title, 'Mounting on a beam'));
    await run(saveArticle, text(`${title} beam`, 'Other words'));
    await expect(run(saveArticle, text(title.toUpperCase()))).rejects.toBeInstanceOf(Conflict);
    const found = (await list(`beam ${title}`)).articles;
    expect(found.map((a) => a.title)).toEqual([`${title} beam`, title]);
    expect(found[1]?.found).toContain('on a beam');
  });

  it('staff without the right and outsiders write nothing; an agent only proposes, a person accepts', async () => {
    await expect(run(saveArticle, text(title), reader)).rejects.toBeInstanceOf(Forbidden);
    await expect(run(saveArticle, text(title), agent)).rejects.toBeInstanceOf(Forbidden);
    await expect(t.kernel.read(articles, aClientActor(randomUUID()), {})).rejects.toBeInstanceOf(Forbidden);
    const propose = {
      ...{ targetCommand: 'knowledge.article.save', input: text(title) },
      source: { kind: 'chat', ref: 'chat-0001' },
    };
    const { proposalId } = await run(createAiProposal, propose, agent);
    await expect(read({ title })).rejects.toBeInstanceOf(NotFound);
    await run(decideAiProposal, { proposalId, decision: 'accept' });
    expect(await read({ title })).toMatchObject({ version: 1 });
  });

  it('reads the links of a text once each, whatever the case', () => {
    expect(linksOf('[[One]] [[one|again]] [[ Two ]] [[]] [[a\nb]] [x](y)')).toEqual(['One', 'Two']);
  });
});
