// knowledge.article.save — D-96: a new article, or a new version of one. The writer names the version they changed: a text
// somebody else changed meanwhile is never overwritten unseen. Going back to an earlier version is saving its text again.
// An AI agent proposes (work.proposal.create); a person accepts it, and this runs as that person.
import { z } from 'zod';
import { Conflict, defineCommand, Forbidden, NotFound } from '../../kernel/index.ts';
import { knowledgePermissions } from '../permissions.ts';
import { lockArticle, titleTaken, WIKI_SECTIONS, writeVersion } from '../repository.ts';

export const saveArticle = defineCommand({
  name: 'knowledge.article.save',
  permission: knowledgePermissions.saveArticle,
  input: z
    .object({
      /** Left out for a new article. */
      articleId: z.uuid().optional(),
      /** The version this change starts from (`version` of knowledge.article.read). */
      basedOn: z.int().positive().optional(),
      title: z
        .string()
        .trim()
        .min(2)
        .max(120)
        .regex(/^[^[\]|\n]+$/, 'no square brackets and no |: links are written with them'),
      section: z.enum(WIKI_SECTIONS),
      /** A device model, when the article is about one: its answers to "can we?" are shown in it. */
      deviceModel: z.string().trim().min(1).max(100).optional(),
      /** Markdown; [[Title]] links to another article. */
      body: z.string().trim().min(1).max(100_000),
      /** What changed, in a few words. */
      summary: z.string().trim().min(3).max(300).optional(),
    })
    .refine((i) => (i.articleId === undefined) === (i.basedOn === undefined), {
      path: ['basedOn'],
      message: 'name the version you changed; a new article has none',
    })
    .refine((i) => i.articleId === undefined || i.summary !== undefined, {
      path: ['summary'],
      message: 'say what changed',
    }),
  describe: (i) => `${i.articleId ? 'Change' : 'Write'} wiki article "${i.title}"`,
  handle: async (ctx, i) => {
    if (ctx.actor.via !== undefined)
      throw new Forbidden(`${knowledgePermissions.saveArticle} (propose it with work.proposal.create, D-96)`);
    const known = i.articleId === undefined ? undefined : await lockArticle(ctx.tx, i.articleId);
    if (i.articleId !== undefined && !known) throw new NotFound('wiki_article', i.articleId);
    if (known && known.version !== i.basedOn)
      throw new Conflict(
        `the article is at version ${String(known.version)} now; read it again before you change it`,
      );
    if (await titleTaken(ctx.tx, i.title, known?.id))
      throw new Conflict(`there is already an article "${i.title}"; change that one`);
    const text = {
      title: i.title,
      section: i.section,
      deviceModel: i.deviceModel ?? null,
      body: i.body,
    };
    if (known && Object.entries(text).every(([k, v]) => known[k as keyof typeof text] === v))
      throw new Conflict('nothing changed');
    const id = known?.id ?? ctx.newId();
    const version = (known?.version ?? 0) + 1;
    const summary = i.summary ?? null;
    await writeVersion(ctx.tx, {
      ...{ articleId: id, version, ...text, summary },
      ...{ savedBy: ctx.actor.id, savedAt: ctx.now },
    });
    ctx.emit('knowledge.article.saved', { articleId: id, version }, null);
    return {
      result: { id, version },
      // The texts are kept in the versions, not a second time in the audit.
      audit: {
        ...{ objectType: 'wiki_article', objectId: id, clientId: null },
        before: known ? { version: known.version, title: known.title, section: known.section } : null,
        after: { version, title: i.title, section: i.section, summary },
      },
    };
  },
});
