// intake repository — the only place in this module that touches tables.
import {
  and,
  authUser,
  desc,
  conditionalStart,
  eq,
  handoverCard,
  handoverItem,
  handoverOff,
  intakeCondition,
  intakeDecision,
  intakeDispute,
  inArray,
  isNotNull,
  isNull,
  restrictedNote,
  site,
  userRole,
  sql,
  type Tx,
} from '@ocs/db';

/** The active project, locked until the transaction ends. */
export async function lockActiveSite(tx: Tx, id: string) {
  return (
    await tx
      .select({
        id: site.id,
        clientId: site.clientId,
        countryCode: site.countryCode,
        salesOwnerId: site.salesOwnerId,
      })
      .from(site)
      .where(and(eq(site.id, id), isNull(site.archivedAt)))
      .for('update')
  )[0];
}

/** The project's card in play: the draft or the submitted one (one at most, migration 0008). */
export async function openCard(tx: Tx, siteId: string) {
  return (
    await tx
      .select()
      .from(handoverCard)
      .where(
        and(
          eq(handoverCard.siteId, siteId),
          isNull(handoverCard.archivedAt),
          inArray(handoverCard.status, ['draft', 'submitted']),
        ),
      )
  )[0];
}

/** Every card version of the project, for the next version number and §3 "folder already accepted". */
export async function cardHistory(tx: Tx, siteId: string) {
  return tx
    .select({ version: handoverCard.version, status: handoverCard.status })
    .from(handoverCard)
    .where(eq(handoverCard.siteId, siteId));
}

export async function insertCard(tx: Tx, row: typeof handoverCard.$inferInsert) {
  await tx.insert(handoverCard).values(row);
}

export async function updateCard(tx: Tx, id: string, set: Partial<typeof handoverCard.$inferInsert>) {
  await tx.update(handoverCard).set(set).where(eq(handoverCard.id, id));
}

export async function activeItems(tx: Tx, cardId: string) {
  return tx
    .select()
    .from(handoverItem)
    .where(and(eq(handoverItem.cardId, cardId), isNull(handoverItem.archivedAt)));
}

/**
 * The card's items become exactly `items`: each is written in place (one row per code, migration 0008), and
 * items left out are archived, never deleted.
 */
export async function replaceItems(
  tx: Tx,
  card: { id: string; clientId: string },
  items: readonly (typeof handoverItem.$inferInsert)[],
  now: Date,
) {
  if (items.length > 0) {
    await tx
      .insert(handoverItem)
      .values([...items])
      .onConflictDoUpdate({
        target: [handoverItem.cardId, handoverItem.code],
        set: {
          status: sql`excluded.status`,
          value: sql`excluded.value`,
          fileRef: sql`excluded.file_ref`,
          naReason: sql`excluded.na_reason`,
          archivedAt: null,
        },
      });
  }
  const keep = items.map((i) => i.code);
  await tx
    .update(handoverItem)
    .set({ archivedAt: now })
    .where(
      and(
        eq(handoverItem.cardId, card.id),
        isNull(handoverItem.archivedAt),
        keep.length > 0
          ? sql`${handoverItem.code} NOT IN (${sql.join(
              keep.map((k) => sql`${k}`),
              sql`, `,
            )})`
          : undefined,
      ),
    );
}

/** SOP-DEL-01 §9: the active Conditional Start of a card version, if any. */
export async function activeConditionalStart(tx: Tx, cardId: string) {
  return (
    await tx
      .select({ id: conditionalStart.id })
      .from(conditionalStart)
      .where(and(eq(conditionalStart.cardId, cardId), isNull(conditionalStart.archivedAt)))
  )[0];
}

export async function insertConditionalStart(tx: Tx, row: typeof conditionalStart.$inferInsert) {
  await tx.insert(conditionalStart).values(row);
}

/** SOP-DEL-01 §8: the decision on one card version and its conditions. */
export async function insertDecision(
  tx: Tx,
  row: typeof intakeDecision.$inferInsert,
  conditions: readonly (typeof intakeCondition.$inferInsert)[],
) {
  await tx.insert(intakeDecision).values(row);
  if (conditions.length > 0) await tx.insert(intakeCondition).values([...conditions]);
}

/** SOP-DEL-01 §12 Intake Register: every submitted card version with its project and decision. */
export async function submissions(tx: Tx) {
  return tx
    .select({
      siteId: site.id,
      projectId: site.projectId,
      countryCode: site.countryCode,
      version: handoverCard.version,
      submittedAt: handoverCard.submittedAt,
      decision: intakeDecision.decision,
      decidedAt: intakeDecision.decidedAt,
      disputeOutcome: intakeDispute.outcome,
      disputeDecidedAt: intakeDispute.decidedAt,
    })
    .from(handoverCard)
    .innerJoin(site, eq(site.id, handoverCard.siteId))
    .leftJoin(intakeDecision, eq(intakeDecision.cardId, handoverCard.id))
    .leftJoin(
      intakeDispute,
      and(eq(intakeDispute.decisionId, intakeDecision.id), isNull(intakeDispute.archivedAt)),
    )
    .where(and(isNotNull(handoverCard.submittedAt), isNull(handoverCard.archivedAt), isNull(site.archivedAt)))
    .orderBy(site.projectId, handoverCard.version);
}

/** E2 AC3: open conditions whose deadline has passed, locked, with what the alert needs. */
export async function lockOverdueConditions(tx: Tx, today: string) {
  return tx
    .select({
      id: intakeCondition.id,
      itemCode: intakeCondition.itemCode,
      deadline: intakeCondition.deadline,
      siteId: site.id,
      projectId: site.projectId,
      content: handoverCard.content,
    })
    .from(intakeCondition)
    .innerJoin(intakeDecision, eq(intakeDecision.id, intakeCondition.decisionId))
    .innerJoin(handoverCard, eq(handoverCard.id, intakeDecision.cardId))
    .innerJoin(site, eq(site.id, handoverCard.siteId))
    .where(
      and(
        // D-71: a market without the handover gets no intake alerts.
        sql`NOT EXISTS (SELECT 1 FROM ${handoverOff} o WHERE o.client_id = ${site.clientId}
          AND (o.country_code IS NULL OR o.country_code = ${site.countryCode}) AND o.archived_at IS NULL)`,
        eq(intakeCondition.status, 'open'),
        isNull(intakeCondition.archivedAt),
        sql`${intakeCondition.deadline} < ${today}`,
      ),
    )
    .for('update', { of: intakeCondition });
}

export async function expireConditions(tx: Tx, ids: readonly string[]) {
  if (ids.length > 0) {
    await tx
      .update(intakeCondition)
      .set({ status: 'expired' })
      .where(inArray(intakeCondition.id, [...ids]));
  }
}

/** Holders of the Delivery Director role (SOP-DEL-01 §4). */
export async function directorIds(tx: Tx) {
  const rows = await tx
    .select({ userId: userRole.userId })
    .from(userRole)
    .where(and(eq(userRole.role, 'director'), isNull(userRole.revokedAt)));
  return [...new Set(rows.map((r) => r.userId))].sort();
}

/** The project's latest card version (any status), for the card screen. */
export async function latestCard(tx: Tx, siteId: string) {
  return (
    await tx
      .select()
      .from(handoverCard)
      .where(and(eq(handoverCard.siteId, siteId), isNull(handoverCard.archivedAt)))
      .orderBy(desc(handoverCard.version))
      .limit(1)
  )[0];
}

export async function decisionOf(tx: Tx, cardId: string) {
  const [decision] = await tx.select().from(intakeDecision).where(eq(intakeDecision.cardId, cardId));
  if (!decision) return null;
  const conditions = await tx
    .select({
      itemCode: intakeCondition.itemCode,
      text: intakeCondition.text,
      deadline: intakeCondition.deadline,
      status: intakeCondition.status,
    })
    .from(intakeCondition)
    .where(and(eq(intakeCondition.decisionId, decision.id), isNull(intakeCondition.archivedAt)))
    .orderBy(intakeCondition.itemCode);
  return { ...decision, conditions };
}

export async function conditionalStartOf(tx: Tx, cardId: string) {
  return (
    await tx
      .select({
        missingItems: conditionalStart.missingItems,
        deadline: conditionalStart.deadline,
        writtenRef: conditionalStart.writtenRef,
      })
      .from(conditionalStart)
      .where(and(eq(conditionalStart.cardId, cardId), isNull(conditionalStart.archivedAt)))
  )[0];
}

/** SOP-DEL-01 §9: the dispute on a decision, if any. */
export async function disputeOf(tx: Tx, decisionId: string) {
  return (
    await tx
      .select()
      .from(intakeDispute)
      .where(and(eq(intakeDispute.decisionId, decisionId), isNull(intakeDispute.archivedAt)))
  )[0];
}

export async function insertDispute(tx: Tx, row: typeof intakeDispute.$inferInsert) {
  await tx.insert(intakeDispute).values(row);
}

export async function recordDisputeOutcome(
  tx: Tx,
  id: string,
  set: Partial<typeof intakeDispute.$inferInsert>,
) {
  await tx.update(intakeDispute).set(set).where(eq(intakeDispute.id, id));
}

/** The project's latest dispute, on any card version (Sales may already be redrafting while it is open). */
export async function latestDisputeOnSite(tx: Tx, siteId: string) {
  return (
    await tx
      .select({ dispute: intakeDispute })
      .from(intakeDispute)
      .innerJoin(intakeDecision, eq(intakeDecision.id, intakeDispute.decisionId))
      .innerJoin(handoverCard, eq(handoverCard.id, intakeDecision.cardId))
      .where(and(eq(handoverCard.siteId, siteId), isNull(intakeDispute.archivedAt)))
      .orderBy(desc(intakeDispute.raisedAt))
      .limit(1)
  )[0]?.dispute;
}

/** D-35: the card version a decision belongs to. */
export async function cardOfDecision(tx: Tx, decisionId: string) {
  return (
    await tx
      .select({ card: handoverCard })
      .from(intakeDecision)
      .innerJoin(handoverCard, eq(handoverCard.id, intakeDecision.cardId))
      .where(eq(intakeDecision.id, decisionId))
  )[0]?.card;
}

/** D-35: archive the newer card versions Sales started after an overturned return. */
export async function archiveCardsAfter(tx: Tx, siteId: string, version: number, at: Date) {
  return tx
    .update(handoverCard)
    .set({ archivedAt: at })
    .where(
      and(
        eq(handoverCard.siteId, siteId),
        sql`${handoverCard.version} > ${version}`,
        isNull(handoverCard.archivedAt),
      ),
    )
    .returning({ id: handoverCard.id, version: handoverCard.version });
}

/** "Work does not start while the dispute is open" (§9): an undecided dispute on any card of the project. */
export async function openDisputeOnSite(tx: Tx, siteId: string) {
  const rows = await tx
    .select({ id: intakeDispute.id })
    .from(intakeDispute)
    .innerJoin(intakeDecision, eq(intakeDecision.id, intakeDispute.decisionId))
    .innerJoin(handoverCard, eq(handoverCard.id, intakeDecision.cardId))
    .where(
      and(eq(handoverCard.siteId, siteId), isNull(intakeDispute.outcome), isNull(intakeDispute.archivedAt)),
    )
    .limit(1);
  return rows.length > 0;
}

/** D-71: every active row that switches the handover off for this client, one country each; null = all countries (D-105). */
export async function handoverOffRows(tx: Tx, clientId: string) {
  return tx
    .select()
    .from(handoverOff)
    .where(and(eq(handoverOff.clientId, clientId), isNull(handoverOff.archivedAt)));
}
/** The row that says the handover is off for this market, the whole client first; undefined = the handover is needed. */
export async function handoverOffFor(tx: Tx, clientId: string, countryCode: string) {
  const rows = await handoverOffRows(tx, clientId);
  return rows.find((r) => r.countryCode === null) ?? rows.find((r) => r.countryCode === countryCode);
}

/** D-74: for other modules, whether this project's market has the handover off. */
export const isHandoverOff = async (tx: Tx, project: { clientId: string; countryCode: string }) =>
  (await handoverOffFor(tx, project.clientId, project.countryCode)) !== undefined;

/** D-71: a project's market and whether its handover is off. */
export async function handoverOffAt(tx: Tx, siteId: string) {
  const market = (
    await tx
      .select({ clientId: site.clientId, countryCode: site.countryCode })
      .from(site)
      .where(and(eq(site.id, siteId), isNull(site.archivedAt)))
  )[0];
  return market && { ...market, off: await handoverOffFor(tx, market.clientId, market.countryCode) };
}

/** `countryCode` null: in any country. */
export async function hasStoreIn(tx: Tx, clientId: string, countryCode: string | null): Promise<boolean> {
  const market = and(
    eq(site.clientId, clientId),
    countryCode === null ? undefined : eq(site.countryCode, countryCode),
  );
  const rows = await tx
    .select({ id: site.id })
    .from(site)
    .where(and(market, isNull(site.archivedAt)))
    .limit(1);
  return rows.length > 0;
}

export async function insertHandoverOff(tx: Tx, row: typeof handoverOff.$inferInsert): Promise<boolean> {
  const done = await tx
    .insert(handoverOff)
    .values(row)
    .onConflictDoNothing()
    .returning({ id: handoverOff.id });
  return done.length > 0;
}

export async function archiveHandoverOff(tx: Tx, id: string, at: Date): Promise<void> {
  await tx.update(handoverOff).set({ archivedAt: at }).where(eq(handoverOff.id, id));
}

/** D-28: PostgreSQL knows who reads a project's restricted notes (0010). */
export async function mayReadRestricted(tx: Tx, siteId: string): Promise<boolean> {
  const rows = await tx
    .select({ may: sql<boolean>`app.may_read_restricted(${site.id})` })
    .from(site)
    .where(and(eq(site.id, siteId), isNull(site.archivedAt)));
  return rows[0]?.may === true;
}
export async function insertRestrictedNote(tx: Tx, row: typeof restrictedNote.$inferInsert) {
  await tx.insert(restrictedNote).values(row);
}
export async function lockRestrictedNote(tx: Tx, id: string) {
  return (
    await tx
      .select({ id: restrictedNote.id, clientId: restrictedNote.clientId })
      .from(restrictedNote)
      .where(and(eq(restrictedNote.id, id), isNull(restrictedNote.archivedAt)))
      .for('update')
  )[0];
}
export async function archiveRestrictedNote(tx: Tx, id: string, at: Date) {
  await tx.update(restrictedNote).set({ archivedAt: at }).where(eq(restrictedNote.id, id));
}
export async function restrictedNotesOf(tx: Tx, siteId: string) {
  return tx
    .select({
      id: restrictedNote.id,
      itemCode: restrictedNote.itemCode,
      body: restrictedNote.body,
      authorId: restrictedNote.authorId,
      author: authUser.name,
      createdAt: restrictedNote.createdAt,
    })
    .from(restrictedNote)
    .leftJoin(authUser, eq(authUser.id, restrictedNote.authorId))
    .where(and(eq(restrictedNote.siteId, siteId), isNull(restrictedNote.archivedAt)))
    .orderBy(desc(restrictedNote.createdAt));
}
/** D-28: the Sales owner reads the restricted notes, so who that is stands on the project, not only on the card. */
export async function setSalesOwner(tx: Tx, siteId: string, userId: string) {
  await tx.update(site).set({ salesOwnerId: userId }).where(eq(site.id, siteId));
}
export async function isActiveStaff(tx: Tx, userId: string) {
  const rows = await tx
    .select({ kind: authUser.kind })
    .from(authUser)
    .where(and(eq(authUser.id, userId), isNull(authUser.archivedAt)));
  return rows[0]?.kind === 'staff';
}
