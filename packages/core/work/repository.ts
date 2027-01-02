// work repository — the only place in this module that touches tables.
import {
  action,
  aiProposal,
  and,
  asc,
  auditEvent,
  authUser,
  comment,
  client,
  decisionRequest,
  desc,
  eq,
  feedClientHide,
  inArray,
  notInArray,
  isNull,
  or,
  projectNote,
  projectNoteVersion,
  site,
  sql,
  staffLeaver,
  userRole,
  visit,
  type Tx,
} from '@ocs/db';

export type ActionRow = typeof action.$inferSelect;
export type CommentRow = typeof comment.$inferSelect;

/** The project an action links to: active, visible to the actor (RLS). Read only — sites belong to org. */
export async function findActiveSite(
  tx: Tx,
  id: string,
): Promise<{ id: string; clientId: string } | undefined> {
  return (
    await tx
      .select({ id: site.id, clientId: site.clientId })
      .from(site)
      .where(and(eq(site.id, id), isNull(site.archivedAt)))
  )[0];
}

/** D-69 (2): this action becomes the store's next step; returns the one chosen before. Serialised per store. */
export async function chooseNextStep(tx: Tx, siteId: string, id: string): Promise<string | null> {
  await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`next-step:${siteId}`}))`);
  const before = await tx
    .update(action)
    .set({ isNextStep: false })
    .where(
      and(
        eq(action.siteId, siteId),
        eq(action.isNextStep, true),
        inArray(action.status, ['open', 'in_progress']),
        isNull(action.archivedAt),
      ),
    )
    .returning({ id: action.id });
  await tx.update(action).set({ isNextStep: true }).where(eq(action.id, id));
  return before[0]?.id ?? null;
}

export async function insertAction(tx: Tx, row: typeof action.$inferInsert): Promise<void> {
  await tx.insert(action).values(row);
}

/** D-69 (4): an action of this store, open or done, with the same title, owner and date (and visibility, if given). */
export async function sameAction(
  tx: Tx,
  a: {
    siteId: string;
    title: string;
    owner: { userId: string } | { name: string };
    due: string;
    visibility?: 'internal' | 'client';
  },
): Promise<string | undefined> {
  const [row] = await tx
    .select({ id: action.id })
    .from(action)
    .where(
      and(
        eq(action.siteId, a.siteId),
        isNull(action.archivedAt),
        sql`lower(${action.title}) = lower(${a.title})`,
        eq(action.due, a.due),
        'userId' in a.owner ? eq(action.ownerId, a.owner.userId) : eq(action.ownerName, a.owner.name),
        a.visibility ? eq(action.visibility, a.visibility) : undefined,
      ),
    )
    .limit(1);
  return row?.id;
}

/** The active action, locked until the transaction ends. */
export async function lockActiveAction(tx: Tx, id: string): Promise<ActionRow | undefined> {
  return (
    await tx
      .select()
      .from(action)
      .where(and(eq(action.id, id), isNull(action.archivedAt)))
      .for('update')
  )[0];
}

export async function markActionDone(tx: Tx, id: string, at: Date): Promise<void> {
  await tx.update(action).set({ status: 'done', doneAt: at }).where(eq(action.id, id));
}

/** Open and in-progress actions the actor may see, earliest due first, with Project ID and owner name. */
export async function listOpenActions(
  tx: Tx,
  filter: { siteId?: string | undefined; ownerId?: string | undefined; mineOf?: string | undefined },
) {
  return tx
    .select({ action, projectId: site.projectId, ownerUserName: authUser.name })
    .from(action)
    .leftJoin(site, eq(site.id, action.siteId))
    .leftJoin(authUser, eq(authUser.id, action.ownerId))
    .where(
      and(
        inArray(action.status, ['open', 'in_progress']),
        isNull(action.archivedAt),
        // D-106: a store in the archive has no work.
        isNull(site.archivedAt),
        // D-69 (3): alerts of a store on hold or closed rest; tasks people gave each other stay.
        sql`(${action.sourceKind} <> 'alert' OR ${site.id} IS NULL OR ${site.status} = 'open')`,
        filter.siteId ? eq(action.siteId, filter.siteId) : undefined,
        filter.ownerId ? eq(action.ownerId, filter.ownerId) : undefined,
        // D-89: what the main PM of a store has to do there is also on the list of the PMs beside.
        filter.mineOf
          ? or(
              eq(action.ownerId, filter.mineOf),
              sql`(${action.ownerId} = ${site.pmId} AND ${filter.mineOf}::uuid = ANY (${site.extraPmIds}))`,
            )
          : undefined,
      ),
    )
    .orderBy(asc(action.due), asc(action.createdAt));
}

/** Which of these users are active staff — the only people a mention may notify (E5 AC2). */
export async function activeStaffAmong(tx: Tx, ids: readonly string[]): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  const rows = await tx
    .select({ id: authUser.id })
    .from(authUser)
    .where(and(inArray(authUser.id, [...ids]), eq(authUser.kind, 'staff'), isNull(authUser.archivedAt)));
  return new Set(rows.map((r) => r.id));
}

export async function insertComment(tx: Tx, row: typeof comment.$inferInsert): Promise<void> {
  await tx.insert(comment).values(row);
}

export async function findActiveComment(tx: Tx, id: string): Promise<CommentRow | undefined> {
  return (
    await tx
      .select()
      .from(comment)
      .where(and(eq(comment.id, id), isNull(comment.archivedAt)))
  )[0];
}

export async function insertVisit(tx: Tx, row: typeof visit.$inferInsert): Promise<void> {
  await tx.insert(visit).values(row);
}

export async function insertActions(tx: Tx, rows: (typeof action.$inferInsert)[]): Promise<void> {
  if (rows.length > 0) await tx.insert(action).values(rows);
}

/** One feed source: a SELECT of (kind, id, at, actor_id, text, src, ref, visibility, detail) for one site. */
export type FeedPart = (siteId: string) => ReturnType<typeof sql>;

/** Sources a client may see when marked client-visible (RLS filters the rows again). */
export const CLIENT_FEED_PARTS: readonly FeedPart[] = [
  (s) => sql`SELECT CASE WHEN source_kind = 'alert' THEN 'alert_raised' ELSE 'action_created' END, id,
    created_at, created_by, title, source_kind, source_ref, visibility,
    jsonb_build_object('status', status, 'due', due, 'ownerName', owner_name)
    FROM action WHERE site_id = ${s} AND archived_at IS NULL`,
  (s) => sql`SELECT 'action_done', id, done_at, NULL::uuid, title, source_kind, source_ref, visibility,
    jsonb_build_object('due', due, 'ownerName', owner_name)
    FROM action WHERE site_id = ${s} AND archived_at IS NULL AND status = 'done' AND done_at IS NOT NULL`,
  // Vlad 29 Nov (0036): a withdrawn alert shows as cleared, at the time it was cancelled.
  (s) => sql`SELECT 'alert_cleared', id, cancelled_at, NULL::uuid, title, source_kind, source_ref, visibility,
    jsonb_build_object('ownerName', owner_name)
    FROM action WHERE site_id = ${s} AND archived_at IS NULL AND source_kind = 'alert'
      AND status = 'cancelled' AND cancelled_at IS NOT NULL`,
  (s) => sql`SELECT 'comment', id, created_at, author_id, body, source_kind, source_ref, visibility,
    jsonb_build_object('mentions', cardinality(mentions))
    FROM comment WHERE site_id = ${s} AND archived_at IS NULL`,
  (s) => sql`SELECT 'visit', id, recorded_at, recorded_by, summary, 'visit', minutes_ref, visibility,
    jsonb_build_object('type', type, 'visitDate', visit_date, 'escalate', escalate,
      'coverage', coverage_done || ' of ' || coverage_total)
    FROM visit WHERE site_id = ${s} AND archived_at IS NULL`,
  (s) => sql`SELECT 'step', id, created_at, actor_id, step, 'system', NULL, visibility,
    jsonb_build_object('doneOn', done_on)
    FROM site_step WHERE site_id = ${s} AND archived_at IS NULL`,
];

/** Internal-only sources (no client-visible rows; installer jobs never carry the partner's name). */
export const INTERNAL_FEED_PARTS: readonly FeedPart[] = [
  (s) => sql`SELECT 'file_confirmed', id, confirmed_at, confirmed_by, original_name,
    CASE uploaded_via WHEN 'mail' THEN 'mail' WHEN 'dingtalk_audit' THEN 'dingtalk' ELSE 'system' END,
    source_ref, 'internal', jsonb_build_object('sopFolder', sop_folder)
    FROM stored_file WHERE site_id = ${s} AND archived_at IS NULL AND confirmed_at IS NOT NULL`,
  (s) => sql`SELECT 'file_filed', f.id, u.uploaded_at, u.requested_by, f.original_name, 'dingtalk',
    u.folder_path, 'internal', jsonb_build_object('sopFolder', f.sop_folder)
    FROM dingtalk_upload u JOIN stored_file f ON f.id = u.file_id
    WHERE f.site_id = ${s} AND f.archived_at IS NULL AND u.status = 'uploaded'`,
  (
    s,
  ) => sql`SELECT 'commercial', id, created_at, proposed_by, coalesce(reference, kind), 'system', source_ref,
    'internal', jsonb_build_object('type', kind, 'status', status, 'recordDate', record_date)
    FROM commercial_record WHERE archived_at IS NULL AND (site_id = ${s} OR id IN (
      SELECT record_id FROM commercial_record_site_link WHERE site_id = ${s} AND archived_at IS NULL))`,
  (s) => sql`SELECT 'installer_job', id, created_at, created_by, scope, 'system', NULL, 'internal',
    jsonb_build_object('status', status, 'sensorCount', sensor_count, 'scheduledOn', scheduled_on)
    FROM installer_job WHERE site_id = ${s} AND archived_at IS NULL`,
  // Vlad 1 Dec: cases, shipments, device movements, devices on the platform and installer invoices (all internal;
  // a case reaches a client only when a person publishes it, D-53).
  (
    s,
  ) => sql`SELECT 'case_opened', id, created_at, created_by, 'Case ' || number || ': ' || title, source_kind,
    source_ref, 'internal', jsonb_build_object('priority', priority, 'status', status, 'type', type)
    FROM support_case WHERE site_id = ${s} AND archived_at IS NULL`,
  (
    s,
  ) => sql`SELECT 'case_closed', id, closed_at, NULL::uuid, 'Case ' || number || ': ' || title, 'system', NULL,
    'internal', jsonb_build_object('rootCause', root_cause, 'fixType', fix_type)
    FROM support_case WHERE site_id = ${s} AND archived_at IS NULL AND status = 'closed' AND closed_at IS NOT NULL`,
  (s) => sql`SELECT 'shipment', sh.id, sh.created_at, sh.proposed_by, sh.carrier || ' ' || sh.awb,
    CASE sh.status_source WHEN 'mail' THEN 'mail' ELSE 'system' END, sh.source_ref, 'internal',
    jsonb_build_object('status', sh.status, 'eta', sh.eta, 'devices', count(i.id))
    FROM shipment sh JOIN shipment_item i ON i.shipment_id = sh.id AND i.archived_at IS NULL
    WHERE i.site_id = ${s} AND sh.archived_at IS NULL GROUP BY sh.id`,
  (
    s,
  ) => sql`SELECT 'shipment_delivered', sh.id, sh.status_at, NULL::uuid, sh.carrier || ' ' || sh.awb, 'system',
    NULL, 'internal', jsonb_build_object('deliveredOn', sh.delivered_on)
    FROM shipment sh WHERE sh.archived_at IS NULL AND sh.status = 'delivered' AND sh.status_at IS NOT NULL
      AND sh.id IN (SELECT shipment_id FROM shipment_item WHERE site_id = ${s} AND archived_at IS NULL)`,
  (s) => sql`SELECT 'device_moved', id, recorded_at, recorded_by, sn, 'system', NULL, 'internal',
    jsonb_build_object('purpose', purpose, 'via', recorded_via)
    FROM device_movement WHERE site_id = ${s}`,
  (s) => sql`SELECT 'device_linked', id, registered_at, NULL::uuid, sn, 'system', NULL, 'internal',
    jsonb_build_object('model', model, 'platformStatus', platform_status)
    FROM device WHERE site_id = ${s} AND archived_at IS NULL AND registered_at IS NOT NULL`,
  (
    s,
  ) => sql`SELECT 'supplier_invoice', id, created_at, proposed_by, reference, 'system', source_ref, 'internal',
    jsonb_build_object('status', status, 'eurAmount', eur_amount::text)
    FROM supplier_invoice WHERE site_id = ${s} AND archived_at IS NULL`,
  // D-65 (2): a ticket of the platform's ticket centre from the moment it is linked here, or to the whole country: number,
  // title and status only, never its description. Internal.
  (
    s,
  ) => sql`SELECT 'ticket_linked', l.id, l.created_at, l.created_by, 'Ticket ' || k.external_id || ': ' || k.title,
    'system', NULL, 'internal', jsonb_build_object('status', k.status, 'ticketId', k.id)
    FROM platform_ticket_link l JOIN platform_ticket k ON k.id = l.ticket_id JOIN site st ON st.id = ${s}
    WHERE l.archived_at IS NULL AND k.archived_at IS NULL AND (l.site_id = st.id
      OR (l.site_id IS NULL AND l.client_id = st.client_id AND l.country_code = st.country_code))`,
  // D-57 (2): every save of a project note, in time order (staff see the history).
  (s) => sql`SELECT CASE WHEN v.edited_at = n.created_at THEN 'note_added' ELSE 'note_edited' END, v.id,
    v.edited_at, v.edited_by, v.body, 'manual', NULL, 'internal',
    jsonb_build_object('noteId', n.id, 'visibility', v.visibility)
    FROM project_note_version v JOIN project_note n ON n.id = v.note_id WHERE n.site_id = ${s}`,
];

export const INSTALLATION_FEED_PARTS: readonly FeedPart[] = [
  (s) => sql`SELECT 'installation_point', a.id, a.at, a.actor_id, '#' || (a.after->>'pointNo'), 'manual',
    NULL, 'internal', jsonb_build_object('pointId', a.object_id, 'command', a.command)
    FROM audit_event a JOIN site_installation_point p ON p.id::text = a.object_id
    WHERE a.object_type = 'installation_point' AND p.site_id = ${s} AND p.client_id = a.client_id`,
];

/** Client-only sources: what staff see through the history, a client sees as the note's current text (D-57). */
export const CLIENT_ONLY_FEED_PARTS: readonly FeedPart[] = [
  (s) => sql`SELECT 'note_added', id, updated_at, NULL::uuid, body, 'manual', NULL, visibility,
    jsonb_build_object('noteId', id) FROM project_note WHERE site_id = ${s} AND archived_at IS NULL`,
];

export type FeedRow = Record<'kind' | 'id' | 'at' | 'text' | 'src', string> &
  Record<'actor_id' | 'actor_name' | 'ref', string | null> & {
    visibility: 'internal' | 'client';
    detail: Record<string, string | number | boolean | null>;
    hidden: boolean;
    site_id: string;
    project_id: string | null;
  };

/**
 * The feed of one or more sites (a project, or a company's projects — D-57 (1)), newest first: the union of `parts` per
 * site, strictly older than the cursor (at, kind:id:site), at most `limit` rows, each with its site and Project ID.
 * `clientOnly` keeps client-visible rows that no person hid (D-57 (3)) — RLS already limits the rows; this is the second
 * wall.
 */
export async function feedRows(
  tx: Tx,
  q: {
    siteIds: readonly string[];
    parts: readonly FeedPart[];
    clientOnly: boolean;
    after: { at: string; key: string } | undefined;
    limit: number;
  },
): Promise<FeedRow[]> {
  if (q.siteIds.length === 0) return [];
  const union = sql.join(
    q.siteIds.flatMap((s) => q.parts.map((p) => sql`SELECT ${s}::uuid, x.* FROM (${p(s)}) AS x`)),
    sql` UNION ALL `,
  );
  const key = sql`p.kind || ':' || p.id || ':' || p.site_id`;
  const cursor = q.after ? sql`AND (p.at, ${key}) < (${q.after.at}::timestamptz, ${q.after.key})` : sql``;
  const res = await tx.execute(sql`
    SELECT p.kind, p.id, to_char(p.at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS at, p.actor_id,
      u.name AS actor_name, p.text, p.src, p.ref, p.visibility, p.detail, h.id IS NOT NULL AS hidden,
      p.site_id, st.project_id
    FROM (${union}) AS p (site_id, kind, id, at, actor_id, text, src, ref, visibility, detail)
    LEFT JOIN site st ON st.id = p.site_id
    LEFT JOIN auth."user" u ON u.id = p.actor_id
    -- D-57 (3): an item a person hid from the client.
    LEFT JOIN feed_client_hide h ON h.item_kind = p.kind AND h.item_id = p.id AND h.lifted_at IS NULL
    WHERE st.archived_at IS NULL AND (${!q.clientOnly} OR (p.visibility = 'client' AND h.id IS NULL)) ${cursor}
    ORDER BY p.at DESC, ${key} DESC
    LIMIT ${q.limit}`);
  return res.rows as unknown as FeedRow[];
}

/** D-106: the clients in the archive; what waits for a decision there is not shown. */
export async function archivedClientIds(tx: Tx): Promise<ReadonlySet<string>> {
  const rows = await tx
    .select({ id: client.id })
    .from(client)
    .where(sql`${client.archivedAt} IS NOT NULL`);
  return new Set(rows.map((r) => r.id));
}

/** Active staff accounts by name — who may be @mentioned or own an action (E5 AC2). */
export async function listActiveStaff(tx: Tx): Promise<{ id: string; name: string }[]> {
  return tx
    .select({ id: authUser.id, name: authUser.name })
    .from(authUser)
    .where(and(eq(authUser.kind, 'staff'), isNull(authUser.archivedAt)))
    .orderBy(asc(authUser.name));
}

/** The project's PM, who owns the alerts raised on it (R15). */
export async function findSitePm(tx: Tx, id: string) {
  return (
    await tx
      .select({
        id: site.id,
        clientId: site.clientId,
        pmId: site.pmId,
        countryCode: site.countryCode,
        status: site.status,
      })
      .from(site)
      .where(and(eq(site.id, id), isNull(site.archivedAt)))
  )[0];
}

/**
 * The action already raised for this alert, if any (open or done). A withdrawn one does not count: when the same problem
 * comes back, it is raised again. Serialised per alert ref for the rest of the
 * transaction, so two runs of the alert job cannot both create it.
 */
export async function lockAlertAction(tx: Tx, alertRef: string) {
  await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${alertRef}))`);
  return (
    await tx
      .select({ id: action.id, title: action.title, status: action.status })
      .from(action)
      .where(
        and(
          eq(action.sourceKind, 'alert'),
          eq(action.sourceRef, alertRef),
          isNull(action.archivedAt),
          sql`${action.status} <> 'cancelled'`,
        ),
      )
  )[0];
}

/** The facts of an open alert changed (R44: another item is short): its action says the new ones. */
export async function retitleAction(tx: Tx, id: string, title: string) {
  await tx.update(action).set({ title }).where(eq(action.id, id));
}

/**
 * Withdraws the open or in-progress alert actions with these refs, or whose ref starts with `prefix` except `keep`;
 * returns what was withdrawn (never deleted).
 */
export async function cancelOpenAlertActions(
  tx: Tx,
  refs: string[],
  superseded: { prefix: string; keep: string | string[] | null } | undefined,
  at: Date,
) {
  if (refs.length === 0 && !superseded) return [];
  const byRef = refs.length > 0 ? inArray(action.sourceRef, refs) : undefined;
  const keep = [superseded?.keep ?? []].flat();
  const byPrefix = superseded
    ? and(
        sql`starts_with(${action.sourceRef}, ${superseded.prefix})`,
        keep.length === 0 ? undefined : notInArray(action.sourceRef, keep),
      )
    : undefined;
  return tx
    .update(action)
    .set({ status: 'cancelled', cancelledAt: at })
    .where(
      and(
        eq(action.sourceKind, 'alert'),
        or(byRef, byPrefix),
        inArray(action.status, ['open', 'in_progress']),
        isNull(action.archivedAt),
      ),
    )
    .returning({ id: action.id, ref: action.sourceRef, siteId: action.siteId, clientId: action.clientId });
}

/** D-34 C8: the active leaver flag of a person, locked; undefined when not flagged (or withdrawn). */
export async function lockActiveLeaver(tx: Tx, userId: string) {
  return (
    await tx
      .select()
      .from(staffLeaver)
      .where(and(eq(staffLeaver.userId, userId), isNull(staffLeaver.withdrawnAt)))
      .for('update')
  )[0];
}
export async function insertLeaver(tx: Tx, row: typeof staffLeaver.$inferInsert): Promise<void> {
  // One row per person: a withdrawn flag is set again with the new details.
  await tx
    .insert(staffLeaver)
    .values(row)
    .onConflictDoUpdate({ target: staffLeaver.userId, set: { ...row, withdrawnAt: null } });
}
export async function setLeaverWithdrawn(tx: Tx, userId: string, at: Date): Promise<void> {
  await tx.update(staffLeaver).set({ withdrawnAt: at }).where(eq(staffLeaver.userId, userId));
}
export async function activeLeavers(tx: Tx) {
  return tx
    .select({
      userId: staffLeaver.userId,
      name: authUser.name,
      leftOn: staffLeaver.leftOn,
      successorId: staffLeaver.successorId,
      handoverNote: staffLeaver.handoverNote,
    })
    .from(staffLeaver)
    .innerJoin(authUser, eq(authUser.id, staffLeaver.userId))
    .where(isNull(staffLeaver.withdrawnAt))
    .orderBy(asc(staffLeaver.leftOn), asc(authUser.name));
}
export async function sitesOfPms(tx: Tx, pmIds: readonly string[]) {
  if (pmIds.length === 0) return [];
  return tx
    .select({ pmId: site.pmId })
    .from(site)
    .where(and(inArray(site.pmId, [...pmIds]), isNull(site.archivedAt)));
}
/** R33: the people flagged as leaving, their open actions per store, and who gets the alert (the directors). */
export async function leaverWork(tx: Tx) {
  const leavers = await tx
    .select({ id: staffLeaver.userId, name: authUser.name })
    .from(staffLeaver)
    .innerJoin(authUser, eq(authUser.id, staffLeaver.userId))
    .where(isNull(staffLeaver.withdrawnAt));
  const open = and(inArray(action.status, ['open', 'in_progress']), isNull(action.archivedAt));
  const actions =
    leavers.length === 0
      ? []
      : await tx
          .select({ ownerId: action.ownerId, siteId: action.siteId })
          .from(action)
          .where(
            and(
              inArray(
                action.ownerId,
                leavers.map((l) => l.id),
              ),
              open,
            ),
          );
  const raised = await tx
    .select({ ref: action.sourceRef })
    .from(action)
    .where(and(eq(action.sourceKind, 'alert'), sql`${action.sourceRef} LIKE 'R33:%'`, open));
  const directors = await tx
    .selectDistinct({ id: userRole.userId })
    .from(userRole)
    .where(and(eq(userRole.role, 'director'), isNull(userRole.revokedAt)))
    .orderBy(asc(userRole.userId));
  return {
    leavers,
    actions,
    raised: raised.flatMap((r) => r.ref ?? []),
    directors: directors.map((d) => d.id),
  };
}
/** D-34 C8: the leaver's open actions (open or in progress, not archived) go to the new owner; their ids. */
export async function moveOpenActions(tx: Tx, from: string, to: string): Promise<string[]> {
  const moved = await tx
    .update(action)
    .set({ ownerId: to })
    .where(
      and(
        eq(action.ownerId, from),
        inArray(action.status, ['open', 'in_progress']),
        isNull(action.archivedAt),
      ),
    )
    .returning({ id: action.id });
  return moved.map((m) => m.id);
}
/** D-34 C8: the active sites where the leaver is the PM get the new PM; their ids. */
export async function moveSitePm(tx: Tx, from: string, to: string): Promise<string[]> {
  const moved = await tx
    .update(site)
    .set({ pmId: to, extraPmIds: without(to) })
    .where(and(eq(site.pmId, from), isNull(site.archivedAt)))
    .returning({ id: site.id });
  return moved.map((m) => m.id);
}
/** D-89: where the leaver is a PM beside the main one, the new owner takes the place unless they have one; site ids. */
export async function moveExtraPm(tx: Tx, from: string, to: string): Promise<string[]> {
  const beside = and(sql`${from}::uuid = ANY (${site.extraPmIds})`, isNull(site.archivedAt));
  const rows = await tx.select({ id: site.id, pmId: site.pmId }).from(site).where(beside).for('update');
  const ids = rows.map((r) => r.id);
  const gets = rows.filter((r) => r.pmId !== to).map((r) => r.id);
  await setExtraPm(tx, ids, from, false);
  await setExtraPm(tx, gets, to, true);
  return ids;
}

/** The PMs beside the main one, less this person: nobody is both (0089). */
const without = (userId: string) => sql<string[]>`array_remove(${site.extraPmIds}, ${userId}::uuid)`;

/** Vlad (22 Dec): an active site with its PM, locked for a change of PM. */
export async function lockSitePm(tx: Tx, id: string) {
  return (
    await tx
      .select({ id: site.id, clientId: site.clientId, pmId: site.pmId })
      .from(site)
      .where(and(eq(site.id, id), isNull(site.archivedAt)))
      .for('update')
  )[0];
}
export async function setSitePm(tx: Tx, id: string, pmId: string | null): Promise<void> {
  await tx
    .update(site)
    .set({ pmId, ...(pmId ? { extraPmIds: without(pmId) } : {}) })
    .where(eq(site.id, id));
}

/** Vlad (22 Dec): the active sites among these with their PM, locked in id order (no deadlock between two runs). */
export async function lockSitePms(tx: Tx, ids: readonly string[]) {
  return tx
    .select({
      id: site.id,
      clientId: site.clientId,
      pmId: site.pmId,
      extraPmIds: site.extraPmIds,
      engineerId: site.engineerId,
    })
    .from(site)
    .where(and(inArray(site.id, [...ids]), isNull(site.archivedAt)))
    .orderBy(asc(site.id))
    .for('update');
}
export async function setSitePms(tx: Tx, ids: readonly string[], pmId: string): Promise<void> {
  await tx
    .update(site)
    .set({ pmId, extraPmIds: without(pmId) })
    .where(inArray(site.id, [...ids]));
}
/** D-98: the engineer of these stores; null takes the engineer off. */
export async function setSiteEngineer(tx: Tx, ids: readonly string[], engineerId: string | null) {
  if (ids.length > 0)
    await tx
      .update(site)
      .set({ engineerId })
      .where(inArray(site.id, [...ids]));
}
/** D-34 C8, D-98: the stores a leaver is the engineer of go to the new owner; their ids. */
export async function moveSiteEngineer(tx: Tx, from: string, to: string): Promise<string[]> {
  const moved = await tx
    .update(site)
    .set({ engineerId: to })
    .where(and(eq(site.engineerId, from), isNull(site.archivedAt)))
    .returning({ id: site.id });
  return moved.map((m) => m.id);
}
/** D-89: a PM beside the main one, on or off these stores. */
export async function setExtraPm(tx: Tx, ids: readonly string[], userId: string, on: boolean): Promise<void> {
  if (ids.length === 0) return;
  await tx
    .update(site)
    .set({ extraPmIds: on ? sql`array_append(${without(userId)}, ${userId}::uuid)` : without(userId) })
    .where(inArray(site.id, [...ids]));
}

/** D-57 (2): an active note, locked for an edit or archive. */
export async function lockActiveNote(tx: Tx, id: string) {
  return (
    await tx
      .select()
      .from(projectNote)
      .where(and(eq(projectNote.id, id), isNull(projectNote.archivedAt)))
      .for('update')
  )[0];
}
export async function insertNote(tx: Tx, row: typeof projectNote.$inferInsert): Promise<void> {
  await tx.insert(projectNote).values(row);
}
export async function updateNote(
  tx: Tx,
  id: string,
  set: Partial<
    Pick<typeof projectNote.$inferInsert, 'body' | 'visibility' | 'updatedBy' | 'updatedAt' | 'archivedAt'>
  >,
): Promise<void> {
  await tx.update(projectNote).set(set).where(eq(projectNote.id, id));
}
export async function insertNoteVersion(tx: Tx, row: typeof projectNoteVersion.$inferInsert): Promise<void> {
  await tx.insert(projectNoteVersion).values(row);
}
/** D-57 (2): a store's active notes, last updated first (RLS: a client sees only its notes marked for it). */
export async function notesOf(tx: Tx, siteId: string) {
  return tx
    .select()
    .from(projectNote)
    .where(and(eq(projectNote.siteId, siteId), isNull(projectNote.archivedAt)))
    .orderBy(desc(projectNote.updatedAt));
}
/** Every save of these notes, newest first (RLS: staff only; a client gets none). */
export async function versionsOf(tx: Tx, noteIds: readonly string[]) {
  if (noteIds.length === 0) return [];
  return tx
    .select()
    .from(projectNoteVersion)
    .where(inArray(projectNoteVersion.noteId, [...noteIds]))
    .orderBy(desc(projectNoteVersion.editedAt));
}

/** D-57 (3): whether this item is in the site's feed as the client would see it (client-visible, before any hide). */
export async function clientFeedItemExists(
  tx: Tx,
  siteId: string,
  parts: readonly FeedPart[],
  kind: string,
  id: string,
): Promise<boolean> {
  const union = sql.join(
    parts.map((p) => p(siteId)),
    sql` UNION ALL `,
  );
  const res = await tx.execute(sql`
    SELECT 1 FROM (${union}) AS p (kind, id, at, actor_id, text, src, ref, visibility, detail)
    WHERE p.kind = ${kind} AND p.id = ${id} AND p.visibility = 'client' LIMIT 1`);
  return res.rows.length > 0;
}
/** D-57 (3): the active hide of an item, locked for a lift. */
export async function lockActiveHide(tx: Tx, kind: string, id: string) {
  return (
    await tx
      .select()
      .from(feedClientHide)
      .where(
        and(
          eq(feedClientHide.itemKind, kind),
          eq(feedClientHide.itemId, id),
          isNull(feedClientHide.liftedAt),
        ),
      )
      .for('update')
  )[0];
}
export async function insertHide(tx: Tx, row: typeof feedClientHide.$inferInsert): Promise<void> {
  await tx.insert(feedClientHide).values(row);
}
export async function liftHide(tx: Tx, id: string, by: string, at: Date): Promise<void> {
  await tx.update(feedClientHide).set({ liftedBy: by, liftedAt: at }).where(eq(feedClientHide.id, id));
}

/** D-57 (1): a client's active sites (RLS limits them), optionally in one country. */
export async function sitesOfClient(tx: Tx, clientId: string, countryCode?: string) {
  return tx
    .select({ id: site.id })
    .from(site)
    .where(
      and(
        eq(site.clientId, clientId),
        isNull(site.archivedAt),
        countryCode ? eq(site.countryCode, countryCode) : undefined,
      ),
    );
}
export type { Tx };

// D-58: the AI proposal queue.
export async function siteClient(tx: Tx, siteId: string): Promise<string | undefined> {
  return (await tx.select({ clientId: site.clientId }).from(site).where(eq(site.id, siteId)))[0]?.clientId;
}

export async function findOpenProposalByKey(tx: Tx, dedupeKey: string) {
  return (
    await tx.select({ id: aiProposal.id }).from(aiProposal).where(eq(aiProposal.dedupeKey, dedupeKey))
  )[0];
}

export async function insertProposal(tx: Tx, row: typeof aiProposal.$inferInsert): Promise<void> {
  await tx.insert(aiProposal).values(row);
}

export async function lockProposal(tx: Tx, id: string) {
  return (await tx.select().from(aiProposal).where(eq(aiProposal.id, id)).for('update'))[0];
}

export async function markProposal(
  tx: Tx,
  id: string,
  d: {
    status: 'accepted' | 'edited' | 'rejected';
    decidedBy: string;
    decidedAt: Date;
    rejectReason?: string;
    resultId?: string;
  },
): Promise<void> {
  await tx.update(aiProposal).set(d).where(eq(aiProposal.id, id));
}

/** Open proposals, or with `decidedSince` the ones decided from that moment on; the latest first. */
export async function listProposals(tx: Tx, f: { siteId?: string | undefined; decidedSince?: Date }) {
  const { decidedSince } = f;
  return tx
    .select({
      id: aiProposal.id,
      clientId: aiProposal.clientId,
      siteId: aiProposal.siteId,
      projectId: site.projectId,
      targetCommand: aiProposal.targetCommand,
      input: aiProposal.input,
      source: { kind: aiProposal.sourceKind, ref: aiProposal.sourceRef, label: aiProposal.sourceLabel },
      agent: aiProposal.agent,
      proposedAt: aiProposal.proposedAt,
      status: aiProposal.status,
      decidedBy: aiProposal.decidedBy,
      decidedAt: aiProposal.decidedAt,
      rejectReason: aiProposal.rejectReason,
    })
    .from(aiProposal)
    .leftJoin(site, eq(site.id, aiProposal.siteId))
    .where(
      and(
        decidedSince
          ? sql`${aiProposal.decidedAt} >= ${decidedSince.toISOString()}::timestamptz`
          : eq(aiProposal.status, 'open'),
        isNull(site.archivedAt),
        f.siteId ? eq(aiProposal.siteId, f.siteId) : undefined,
      ),
    )
    .orderBy(desc(decidedSince ? aiProposal.decidedAt : aiProposal.proposedAt));
}

/** People's decisions by these commands from a moment on, the latest first: the audit log keeps who, when and what. */
export async function decisionsSince(tx: Tx, commands: readonly string[], since: Date) {
  return tx
    .select({
      command: auditEvent.command,
      recordId: auditEvent.objectId,
      by: auditEvent.actorId,
      at: auditEvent.at,
      after: sql<Record<string, unknown> | null>`${auditEvent.after}`,
    })
    .from(auditEvent)
    .where(
      and(
        inArray(auditEvent.command, [...commands]),
        sql`${auditEvent.at} >= ${since.toISOString()}::timestamptz`,
      ),
    )
    .orderBy(desc(auditEvent.at));
}

/** I12 (D-58): decision requests with their client and store, open ones first by due date, then the latest decided. */
export async function decisionRequests(tx: Tx, deciderId?: string) {
  return tx
    .select({ d: decisionRequest, clientCode: client.shortCode, projectId: site.projectId })
    .from(decisionRequest)
    .leftJoin(client, eq(client.id, decisionRequest.clientId))
    .leftJoin(site, eq(site.id, decisionRequest.siteId))
    .where(
      and(
        isNull(client.archivedAt),
        isNull(site.archivedAt),
        deciderId ? eq(decisionRequest.deciderId, deciderId) : undefined,
      ),
    )
    .orderBy(
      sql`${decisionRequest.status} <> 'open'`,
      desc(decisionRequest.closedAt),
      asc(decisionRequest.due),
      asc(decisionRequest.createdAt),
    )
    .limit(500);
}
export async function insertDecisionRequest(tx: Tx, row: typeof decisionRequest.$inferInsert): Promise<void> {
  await tx.insert(decisionRequest).values(row);
}
export async function lockDecisionRequest(tx: Tx, id: string) {
  return (await tx.select().from(decisionRequest).where(eq(decisionRequest.id, id)).for('update'))[0];
}
export async function closeDecisionRequest(
  tx: Tx,
  id: string,
  change: Partial<typeof decisionRequest.$inferInsert>,
): Promise<void> {
  await tx.update(decisionRequest).set(change).where(eq(decisionRequest.id, id));
}
export async function activeClientId(tx: Tx, id: string): Promise<string | undefined> {
  return (
    await tx
      .select({ id: client.id })
      .from(client)
      .where(and(eq(client.id, id), isNull(client.archivedAt)))
  )[0]?.id;
}
