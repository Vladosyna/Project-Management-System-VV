// knowledge.article.read — D-96: one article with where its links lead (null: not written yet), the articles that link to
// it, and every version. By id, or by title as a link names it; a title it had before still finds it.
import { z } from 'zod';
import { defineQuery, NotFound } from '../../kernel/index.ts';
import { linkResolver, linksOf } from '../links.ts';
import { knowledgePermissions } from '../permissions.ts';
import { everyArticle, everyTitle, versionsOf } from '../repository.ts';

export const article = defineQuery({
  name: 'knowledge.article.read',
  permission: knowledgePermissions.article,
  input: z
    .object({ articleId: z.uuid().optional(), title: z.string().trim().min(1).max(120).optional() })
    .refine((i) => (i.articleId === undefined) !== (i.title === undefined), {
      message: 'give articleId or title',
    }),
  handle: async (ctx, i) => {
    const all = await everyArticle(ctx.tx);
    const resolve = linkResolver(all, await everyTitle(ctx.tx));
    const id = i.articleId ?? resolve(i.title ?? '');
    const found = all.find((a) => a.id === id);
    if (!found) throw new NotFound('wiki_article', i.articleId ?? i.title ?? '');
    return {
      ...found,
      links: linksOf(found.body).map((title) => ({ title, articleId: resolve(title) })),
      linkedFrom: all
        .filter((a) => a.id !== id && linksOf(a.body).some((title) => resolve(title) === id))
        .map((a) => ({ id: a.id, title: a.title })),
      versions: await versionsOf(ctx.tx, found.id),
    };
  },
});
