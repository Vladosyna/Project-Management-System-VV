// notifications repository — the only place in this module that touches tables.
import {
  action,
  and,
  asc,
  authUser,
  eq,
  inArray,
  isNull,
  or,
  site,
  sql,
  staffDingtalk,
  type Tx,
} from '@ocs/db';

/** The user's kind, or undefined when unknown or archived. */
export async function activeUserKind(tx: Tx, userId: string) {
  return (
    await tx
      .select({ kind: authUser.kind })
      .from(authUser)
      .where(and(eq(authUser.id, userId), isNull(authUser.archivedAt)))
  )[0]?.kind;
}

export async function lockLink(tx: Tx, userId: string) {
  return (await tx.select().from(staffDingtalk).where(eq(staffDingtalk.userId, userId)).for('update'))[0];
}

/** Another staff member's live link to the same DingTalk account (one live link per account). */
export async function liveLinkOfDingtalkId(tx: Tx, dingtalkUserId: string, exceptUserId: string) {
  return (
    await tx
      .select({ userId: staffDingtalk.userId })
      .from(staffDingtalk)
      .where(
        and(
          eq(staffDingtalk.dingtalkUserId, dingtalkUserId),
          isNull(staffDingtalk.unlinkedAt),
          sql`${staffDingtalk.userId} <> ${exceptUserId}`,
        ),
      )
  )[0];
}

export async function upsertLink(tx: Tx, row: typeof staffDingtalk.$inferInsert, exists: boolean) {
  if (exists)
    await tx
      .update(staffDingtalk)
      .set({ ...row, unlinkedAt: null })
      .where(eq(staffDingtalk.userId, row.userId));
  else await tx.insert(staffDingtalk).values(row);
}

export async function endLink(tx: Tx, userId: string, at: Date) {
  await tx.update(staffDingtalk).set({ unlinkedAt: at }).where(eq(staffDingtalk.userId, userId));
}

/** Every active staff member with their live DingTalk link, if any (the admin screen). */
export async function staffWithLinks(tx: Tx) {
  return tx
    .select({
      userId: authUser.id,
      name: authUser.name,
      dingtalkUserId: staffDingtalk.dingtalkUserId,
      unionId: staffDingtalk.unionId,
      linkedAt: staffDingtalk.linkedAt,
      unlinkedAt: staffDingtalk.unlinkedAt,
    })
    .from(authUser)
    .leftJoin(staffDingtalk, eq(staffDingtalk.userId, authUser.id))
    .where(and(eq(authUser.kind, 'staff'), isNull(authUser.archivedAt)))
    .orderBy(asc(authUser.name));
}

/** DingTalk user ids of these OCS users with a live link (work notices go to staff only). */
export async function dingtalkIdsOf(tx: Tx, userIds: readonly string[]) {
  if (userIds.length === 0) return new Map<string, string>();
  const rows = await tx
    .select({ userId: staffDingtalk.userId, dingtalkUserId: staffDingtalk.dingtalkUserId })
    .from(staffDingtalk)
    .where(and(inArray(staffDingtalk.userId, [...userIds]), isNull(staffDingtalk.unlinkedAt)));
  return new Map(rows.map((r) => [r.userId, r.dingtalkUserId]));
}

/** Who hears of an action: its owner, and for the main PM's own ones in a store the PMs beside too (D-89). */
const reminded = and(
  isNull(staffDingtalk.unlinkedAt),
  or(
    eq(staffDingtalk.userId, action.ownerId),
    sql`(${action.ownerId} = ${site.pmId} AND ${staffDingtalk.userId} = ANY (${site.extraPmIds}))`,
  ),
);

/** E9 AC1: what a work notice about this action needs, if its owner is staff with a live DingTalk link. */
export async function actionNoticeOf(tx: Tx, actionId: string) {
  return tx
    .select({
      dingtalkUserId: staffDingtalk.dingtalkUserId,
      title: action.title,
      due: action.due,
      sourceKind: action.sourceKind,
      status: action.status,
      siteId: action.siteId,
      projectId: site.projectId,
    })
    .from(action)
    .leftJoin(site, eq(site.id, action.siteId))
    .innerJoin(staffDingtalk, reminded)
    .where(and(eq(action.id, actionId), isNull(action.archivedAt)))
    .orderBy(asc(staffDingtalk.dingtalkUserId));
}

/** E9 AC1: open actions due on this day whose owner is staff with a live DingTalk link, oldest first per owner. */
export async function dueOnWithLinks(tx: Tx, day: string) {
  return tx
    .select({
      dingtalkUserId: staffDingtalk.dingtalkUserId,
      actionId: action.id,
      title: action.title,
      projectId: site.projectId,
    })
    .from(action)
    .leftJoin(site, eq(site.id, action.siteId))
    .innerJoin(staffDingtalk, reminded)
    .where(
      and(
        eq(action.due, day),
        inArray(action.status, ['open', 'in_progress']),
        isNull(action.archivedAt),
        isNull(site.archivedAt),
        // D-69 (3): alerts of a store on hold or closed rest.
        sql`(${action.sourceKind} <> 'alert' OR ${site.id} IS NULL OR ${site.status} = 'open')`,
      ),
    )
    .orderBy(asc(staffDingtalk.dingtalkUserId), asc(action.createdAt));
}
