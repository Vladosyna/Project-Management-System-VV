// notifications repository — the only place in this module that touches tables.
import { and, asc, authUser, eq, inArray, isNull, sql, staffDingtalk, type Tx } from '@ocs/db';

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
