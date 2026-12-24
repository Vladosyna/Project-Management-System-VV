// knowledge.articles.read — D-96: the contents of the wiki, by title; with words, the articles that have all of them in the
// title or the text (title first). `wanted`: titles that articles link to and nobody has written yet.
import { z } from 'zod';
import { defineQuery } from '../../kernel/index.ts';
import { linkResolver, linksOf } from '../links.ts';
import { knowledgePermissions } from '../permissions.ts';
import { everyArticle, everyTitle } from '../repository.ts';

/** The words around the first place found, so that a person sees why the article is in the list. */
function around(body: string, word: string): string | null {
  const at = body.toLowerCase().indexOf(word);
  if (at < 0) return null;
  const text = body.slice(Math.max(0, at - 60), at + 100).replace(/\s+/g, ' ');
  return `${at > 60 ? '…' : ''}${text.trim()}${at + 100 < body.length ? '…' : ''}`;
}

export const articles = defineQuery({
  name: 'knowledge.articles.read',
  permission: knowledgePermissions.articles,
  input: z.object({ search: z.string().trim().max(200).optional() }),
  handle: async (ctx, i) => {
    const all = await everyArticle(ctx.tx);
    const resolve = linkResolver(all, await everyTitle(ctx.tx));
    const words = (i.search ?? '').toLowerCase().split(/\s+/).filter(Boolean);
    const inTitle = (title: string) => words.every((w) => title.toLowerCase().includes(w));
    const found = all
      .filter((a) => words.every((w) => `${a.title}\n${a.body}`.toLowerCase().includes(w)))
      .map(({ body, ...a }) => ({ ...a, found: words[0] ? around(body, words[0]) : null }));
    const wanted = new Map<string, { title: string; from: string[] }>();
    for (const a of all)
      for (const title of linksOf(a.body)) {
        if (resolve(title) !== null) continue;
        const entry = wanted.get(title.toLowerCase()) ?? { title, from: [] };
        entry.from.push(a.title);
        wanted.set(title.toLowerCase(), entry);
      }
    return {
      articles: [...found.filter((a) => inTitle(a.title)), ...found.filter((a) => !inTitle(a.title))],
      wanted: [...wanted.values()].sort((a, b) => a.title.localeCompare(b.title)),
    };
  },
});
