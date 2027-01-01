// E12 AC2, PC AC1 (Vlad, 1 Jan 2027): a director or PM shows the site page of a store to its installer in the cabinet, or takes
// it back. What leaves is the copy the person looked at; an answer changed later reaches the installer once it is shown
// again. The answers are a market's free text, so a person lets them out, never an AI agent (CLAUDE.md §3 rules 4 and 5).
import { z } from 'zod';
import { Conflict, defineCommand, Forbidden, NotFound, type CommandContext } from '../../kernel/index.ts';
import { installersPermissions } from '../permissions.ts';
import { archiveStorePage, insertStorePage, shownStorePage, storeForPage } from '../repository.ts';
import { storePageContent } from '../store-page.ts';

const input = z.object({ siteId: z.uuid() });
const byAPerson = (ctx: CommandContext) => {
  if (ctx.actor.via !== undefined) throw new Forbidden('a person shows the page to the installer');
};

export const showStorePage = defineCommand({
  name: 'installers.storePage.show',
  permission: installersPermissions.showStorePage,
  input,
  describe: (i) => `Show the site page of store ${i.siteId} to its installer`,
  handle: async (ctx, { siteId }) => {
    byAPerson(ctx);
    const store = await storeForPage(ctx.tx, siteId);
    if (!store) throw new NotFound('site', siteId);
    const content = await storePageContent(ctx.tx, store);
    const before = await archiveStorePage(ctx.tx, siteId, ctx.now);
    const [id, clientId] = [ctx.newId(), store.clientId];
    await insertStorePage(ctx.tx, {
      ...{ id, clientId, siteId, content, createdBy: ctx.actor.id, createdAt: ctx.now },
    });
    return {
      result: { id },
      audit: {
        ...{ objectType: 'installer_page', objectId: id, clientId },
        before: before ? { id: before } : null,
        after: { siteId, answers: content.facts.filter((f) => f.answer !== null).length },
      },
    };
  },
});

export const withdrawStorePage = defineCommand({
  name: 'installers.storePage.withdraw',
  permission: installersPermissions.withdrawStorePage,
  input,
  describe: (i) => `Take the site page of store ${i.siteId} back from its installer`,
  handle: async (ctx, { siteId }) => {
    byAPerson(ctx);
    const shown = await shownStorePage(ctx.tx, siteId);
    if (!shown) throw new Conflict('The page is not shown to an installer');
    await archiveStorePage(ctx.tx, siteId, ctx.now);
    return {
      result: { id: shown.id },
      audit: {
        ...{ objectType: 'installer_page', objectId: shown.id, clientId: shown.clientId },
        ...{ before: { shown: true }, after: { shown: false } },
      },
    };
  },
});
