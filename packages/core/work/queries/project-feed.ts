// work.feed.list — E5 AC4 (SOP-DEL-03): one feed per project/site, newest first, source on every item; one read,
// a union of the tables. Deny by default (CLAUDE.md §3 rule 8): RLS limits the rows; external actors get
// client-visible items only and no person's name, so no partner's real name can reach a client (rule 5).
import { z } from 'zod';
import { defineQuery } from '../../kernel/index.ts';
import { workPermissions } from '../permissions.ts';
import { CLIENT_FEED_PARTS, INTERNAL_FEED_PARTS, feedRows, type FeedPart } from '../repository.ts';

/** Each kind and the object type it links to. Extension point: cases (E6) add kinds here and a FeedPart. */
const LINK = {
  action_created: 'action',
  action_done: 'action',
  alert_raised: 'action',
  comment: 'comment',
  visit: 'visit',
  step: 'site_step',
  file_confirmed: 'stored_file',
  file_filed: 'stored_file',
  commercial: 'commercial_record',
  installer_job: 'installer_job',
} as const;
export type FeedKind = keyof typeof LINK;

/** E5 AC4 sources; `manual` (typed into OCS) is shown as `system`. */
export const FEED_SOURCES = ['mail', 'dingtalk', 'meeting', 'visit', 'alert', 'comment', 'system'] as const;
export type FeedSource = (typeof FEED_SOURCES)[number];

export interface FeedItem {
  readonly kind: FeedKind;
  readonly id: string;
  /** When it happened in OCS (ISO 8601, microseconds); the feed is ordered by it, newest first. */
  readonly at: string;
  /** Who did it. Null name for external viewers: a client sees no person's name (partners stay anonymous). */
  readonly actor: { readonly id: string | null; readonly name: string | null };
  readonly text: string;
  readonly source: { readonly kind: FeedSource; readonly ref: string | null };
  readonly visibility: 'internal' | 'client';
  /** Link target: the object the item is about. */
  readonly link: { readonly type: string; readonly id: string };
  readonly detail: Readonly<Record<string, string | number | boolean | null>>;
}

export interface FeedPage {
  readonly items: FeedItem[];
  /** Pass back as `cursor` for the next (older) page; null on the last page. */
  readonly nextCursor: string | null;
}

const encode = (at: string, key: string) => Buffer.from(`${at}|${key}`).toString('base64url');
const cursorSchema = z
  .string()
  .max(200)
  .transform((c, ctx) => {
    const [at, key] = Buffer.from(c, 'base64url').toString().split('|');
    if (!at || !key || Number.isNaN(Date.parse(at))) {
      ctx.addIssue({ code: 'custom', message: 'bad cursor' });
      return z.NEVER;
    }
    return { at, key };
  });

const source = (kind: string): FeedSource =>
  (FEED_SOURCES as readonly string[]).includes(kind) ? (kind as FeedSource) : 'system';

export const projectFeed = defineQuery({
  name: 'work.feed.list',
  permission: workPermissions.projectFeed,
  input: z.object({
    siteId: z.uuid(),
    /** Paging: the `nextCursor` of the previous page; omit for the newest page. */
    cursor: cursorSchema.optional(),
    limit: z.int().min(1).max(100).default(50),
  }),
  handle: async (ctx, i): Promise<FeedPage> => {
    const internal = ctx.actor.kind === 'staff' || ctx.actor.kind === 'system';
    const parts: FeedPart[] = internal
      ? [...CLIENT_FEED_PARTS, ...INTERNAL_FEED_PARTS]
      : [...CLIENT_FEED_PARTS];
    const rows = await feedRows(ctx.tx, {
      siteId: i.siteId,
      parts,
      clientOnly: !internal,
      after: i.cursor,
      limit: i.limit + 1,
    });
    const items = rows.slice(0, i.limit).map((r): FeedItem => ({
      kind: r.kind as FeedKind,
      id: r.id,
      at: r.at,
      actor: internal ? { id: r.actor_id, name: r.actor_name } : { id: null, name: null },
      text: r.text,
      source: { kind: source(r.src), ref: r.ref },
      visibility: r.visibility,
      link: { type: LINK[r.kind as FeedKind], id: r.id },
      detail: internal ? r.detail : { ...r.detail, ownerName: null },
    }));
    const last = items.at(-1);
    return {
      items,
      nextCursor: rows.length > i.limit && last ? encode(last.at, `${last.kind}:${last.id}`) : null,
    };
  },
});
