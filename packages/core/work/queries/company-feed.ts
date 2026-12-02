// work.companyFeed.read — D-57 (1), Vlad 1 Dec: the company view shows the latest updates of all its projects, the same
// feed as a project's, filterable by country; each item names its project. RLS limits the sites and rows; a client sees
// only client-visible items no person hid (D-57 (3)), and only for its own company.
import { z } from 'zod';
import { defineQuery } from '../../kernel/index.ts';
import { workPermissions } from '../permissions.ts';
import { sitesOfClient } from '../repository.ts';
import { cursorSchema, feedPage } from './project-feed.ts';

/** More stores than this in one view is a sign the filter is too wide for one page of updates. */
const MAX_SITES = 300;

export const companyFeed = defineQuery({
  name: 'work.companyFeed.read',
  permission: workPermissions.companyFeed,
  input: z.object({
    clientId: z.uuid(),
    countryCode: z
      .string()
      .regex(/^[A-Z]{2}$/)
      .optional(),
    cursor: cursorSchema.optional(),
    limit: z.int().min(1).max(100).default(50),
  }),
  handle: async (ctx, i) => {
    const sites = (await sitesOfClient(ctx.tx, i.clientId, i.countryCode)).slice(0, MAX_SITES);
    return feedPage(
      ctx,
      sites.map((s) => s.id),
      i.cursor,
      i.limit,
    );
  },
});
