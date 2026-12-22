// work.search.run — top-bar search on the server (Vlad, 22 Dec): device SN / MAC and PO / invoice references, which
// the browser cannot search because it does not load them up front. Each source only for roles that may read it;
// row-level security limits the rows to the clients the person may see. Stores, cases and people are searched in
// the browser (apps/web/src/global-search.tsx).
import { z } from 'zod';
import { commercialPermissions, searchCommercial } from '../../commercial/index.ts';
import { devicesPermissions, searchDevices } from '../../devices/index.ts';
import { defineQuery, grantOf, type PermissionKey } from '../../kernel/index.ts';
import { workPermissions } from '../permissions.ts';

export interface SearchHit {
  readonly kind: string;
  readonly siteId: string;
  readonly label: string;
}

type Loader = (tx: Parameters<typeof searchDevices>[0], text: string) => Promise<SearchHit[]>;
const SOURCES: readonly (readonly [PermissionKey, Loader])[] = [
  [devicesPermissions.siteDevices, searchDevices],
  [commercialPermissions.siteCommercial, searchCommercial],
];

export const search = defineQuery({
  name: 'work.search.run',
  permission: workPermissions.search,
  input: z.object({ q: z.string().trim().min(3).max(100) }),
  handle: async (ctx, input) => {
    const out: SearchHit[] = [];
    for (const [key, load] of SOURCES) {
      const roles = grantOf(key)?.roles ?? [];
      if (ctx.actor.roles.some((r) => roles.includes(r))) out.push(...(await load(ctx.tx, input.q)));
    }
    return out;
  },
});
