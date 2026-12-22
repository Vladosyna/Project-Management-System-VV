// work.feed.list — E5 AC4 (SOP-DEL-03): one feed per project/site, newest first, source on every item; one read,
// a union of the tables. Deny by default (CLAUDE.md §3 rule 8): RLS limits the rows; external actors get
// client-visible items only and no person's name, so no partner's real name can reach a client (rule 5).
import { z } from 'zod';
import { defineQuery } from '../../kernel/index.ts';
import { workPermissions } from '../permissions.ts';
import {
  CLIENT_FEED_PARTS,
  CLIENT_ONLY_FEED_PARTS,
  INTERNAL_FEED_PARTS,
  INSTALLATION_FEED_PARTS,
  feedRows,
  type FeedPart,
  type Tx,
} from '../repository.ts';

/** Each kind and the object type it links to. Extension point: cases (E6) add kinds here and a FeedPart. */
const LINK = {
  action_created: 'action',
  action_done: 'action',
  alert_raised: 'action',
  alert_cleared: 'action',
  comment: 'comment',
  visit: 'visit',
  step: 'site_step',
  file_confirmed: 'stored_file',
  file_filed: 'stored_file',
  commercial: 'commercial_record',
  installer_job: 'installer_job',
  case_opened: 'support_case',
  case_closed: 'support_case',
  ticket_linked: 'platform_ticket_link',
  shipment: 'shipment',
  shipment_delivered: 'shipment',
  device_moved: 'device_movement',
  installation_point: 'installation_point',
  device_linked: 'device',
  supplier_invoice: 'supplier_invoice',
  note_added: 'project_note',
  note_edited: 'project_note',
} as const;
export type FeedKind = keyof typeof LINK;

export const FEED_SOURCES = [
  'manual',
  'mail',
  'dingtalk',
  'meeting',
  'visit',
  'alert',
  'comment',
  'system',
] as const;
export type FeedSource = (typeof FEED_SOURCES)[number];

export interface FeedItem {
  readonly kind: FeedKind;
  readonly id: string;
  readonly at: string;
  /** Who did it. Null name for external viewers: a client sees no person's name (partners stay anonymous). */
  readonly actor: { readonly id: string | null; readonly name: string | null };
  readonly text: string;
  readonly source: { readonly kind: FeedSource; readonly ref: string | null };
  readonly visibility: 'internal' | 'client';
  readonly link: { readonly type: string; readonly id: string };
  readonly detail: Readonly<Record<string, string | number | boolean | null>>;
  /** D-57 (3): staff see that a person hid it from the client; always false for a client (it is left out). */
  readonly hiddenFromClient: boolean;
  /** The project the item belongs to (the company feed lists several, D-57 (1)). */
  readonly project: { readonly siteId: string; readonly projectId: string | null };
}

/** D-57 (3): the kinds a client can see, so a person can hide them; the rest are internal by nature. */
export const CLIENT_KINDS = [
  'action_created',
  'action_done',
  'alert_raised',
  'alert_cleared',
  'comment',
  'visit',
  'step',
  'note_added',
] as const;

export interface FeedPage {
  readonly items: FeedItem[];
  readonly nextCursor: string | null;
}

const encode = (at: string, key: string) => Buffer.from(`${at}|${key}`).toString('base64url');
const decode = (c: string) => {
  const [at = '', key = ''] = Buffer.from(c, 'base64url').toString().split('|');
  return { at, key };
};
export const cursorSchema = z
  .string()
  .max(200)
  .transform(decode)
  .pipe(z.object({ at: z.iso.datetime(), key: z.string().min(3) }));

const source = (kind: string): FeedSource =>
  (FEED_SOURCES as readonly string[]).includes(kind) ? (kind as FeedSource) : 'system';

/** One page of the feed of these sites, as this actor may see it (shared by the project and the company feed). */
export async function feedPage(
  ctx: { tx: Tx; actor: { kind: string; roles: readonly string[] } },
  siteIds: readonly string[],
  cursor: { at: string; key: string } | undefined,
  limit: number,
): Promise<FeedPage> {
  const internal = ctx.actor.kind === 'staff' || ctx.actor.kind === 'system';
  const installation = ctx.actor.roles.some((role) => role === 'director' || role === 'pm' || role === 'rnd');
  const parts: FeedPart[] = internal
    ? [...CLIENT_FEED_PARTS, ...INTERNAL_FEED_PARTS, ...(installation ? INSTALLATION_FEED_PARTS : [])]
    : [...CLIENT_FEED_PARTS, ...CLIENT_ONLY_FEED_PARTS];
  const rows = await feedRows(ctx.tx, {
    siteIds,
    parts,
    clientOnly: !internal,
    after: cursor,
    limit: limit + 1,
  });
  const items = rows.slice(0, limit).map((r): FeedItem => ({
    kind: r.kind as FeedKind,
    id: r.id,
    at: r.at,
    actor: internal ? { id: r.actor_id, name: r.actor_name } : { id: null, name: null },
    text: r.text,
    source: { kind: source(r.src), ref: r.ref },
    visibility: r.visibility,
    link: { type: LINK[r.kind as FeedKind], id: r.id },
    detail: internal ? r.detail : { ...r.detail, ownerName: null },
    hiddenFromClient: internal && r.hidden,
    project: { siteId: r.site_id, projectId: r.project_id },
  }));
  const last = items.at(-1);
  return {
    items,
    nextCursor:
      rows.length > limit && last ? encode(last.at, `${last.kind}:${last.id}:${last.project.siteId}`) : null,
  };
}

export const projectFeed = defineQuery({
  name: 'work.feed.list',
  permission: workPermissions.projectFeed,
  input: z.object({
    siteId: z.uuid(),
    /** Paging: the `nextCursor` of the previous page; omit for the newest page. */
    cursor: cursorSchema.optional(),
    limit: z.int().min(1).max(100).default(50),
  }),
  handle: (ctx, i): Promise<FeedPage> => feedPage(ctx, [i.siteId], i.cursor, i.limit),
});
