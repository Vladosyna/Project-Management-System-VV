// knowledge.article.archive — D-96: out of the wiki, never deleted; its title is free again, its links show as missing.
import { z } from 'zod';
import { defineCommand, Forbidden, NotFound } from '../../kernel/index.ts';
import { knowledgePermissions } from '../permissions.ts';
import { archiveArticleRow, lockArticle } from '../repository.ts';

export const archiveArticle = defineCommand({
  name: 'knowledge.article.archive',
  permission: knowledgePermissions.archiveArticle,
  input: z.object({ articleId: z.uuid(), reason: z.string().trim().min(3).max(500) }),
  describe: (i) => `Archive wiki article ${i.articleId}: ${i.reason}`,
  handle: async (ctx, i) => {
    if (ctx.actor.via !== undefined) throw new Forbidden(knowledgePermissions.archiveArticle);
    const known = await lockArticle(ctx.tx, i.articleId);
    if (!known) throw new NotFound('wiki_article', i.articleId);
    await archiveArticleRow(ctx.tx, known.id, ctx.now);
    return {
      result: { id: known.id },
      audit: {
        ...{ objectType: 'wiki_article', objectId: known.id, clientId: null },
        before: { version: known.version, title: known.title },
        after: { archivedAt: ctx.now, reason: i.reason },
      },
    };
  },
});
