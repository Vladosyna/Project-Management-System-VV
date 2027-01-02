// cases repository — the only place in this module that touches tables (RLS 0037: staff all; clients their own
// client-visible cases through the client projection only).
import {
  and,
  asc,
  auditEvent,
  authUser,
  CASE_STATUSES,
  CASE_TYPES,
  caseComment,
  caseDevice,
  caseMail,
  caseMailFile,
  client,
  desc,
  eq,
  gt,
  inArray,
  isNotNull,
  isNull,
  or,
  site,
  sql,
  supportCase,
  workItem,
  workItemEta,
  type Tx,
  WORK_ITEM_STATUSES,
  WORK_ITEM_TEAMS,
} from '@ocs/db';

export { CASE_TYPES, WORK_ITEM_TEAMS };
export type CaseRow = typeof supportCase.$inferSelect;
export const caseNumber = (n: number) => `CS-${String(n).padStart(4, '0')}`;

export async function activeClient(tx: Tx, id: string) {
  return (
    await tx
      .select({ id: client.id })
      .from(client)
      .where(and(eq(client.id, id), isNull(client.archivedAt)))
  )[0];
}
export async function activeSite(tx: Tx, id: string) {
  return (
    await tx
      .select({ id: site.id, clientId: site.clientId })
      .from(site)
      .where(and(eq(site.id, id), isNull(site.archivedAt)))
  )[0];
}
/** The accountable owner must be an active staff account (case-rules "Objects"). */
export async function isActiveStaff(tx: Tx, userId: string) {
  const rows = await tx
    .select({ kind: authUser.kind })
    .from(authUser)
    .where(and(eq(authUser.id, userId), isNull(authUser.archivedAt)));
  return rows[0]?.kind === 'staff';
}
export async function insertCase(
  tx: Tx,
  row: Omit<typeof supportCase.$inferInsert, 'number'>,
  devices: readonly (typeof caseDevice.$inferInsert)[],
) {
  const [made] = await tx.insert(supportCase).values(row).returning({ number: supportCase.number });
  await insertCaseDevices(tx, devices);
  return made?.number ?? 0;
}
export async function insertCaseDevices(tx: Tx, devices: readonly (typeof caseDevice.$inferInsert)[]) {
  if (devices.length > 0) await tx.insert(caseDevice).values([...devices]);
}
export async function caseById(tx: Tx, id: string) {
  return (
    await tx
      .select()
      .from(supportCase)
      .where(and(eq(supportCase.id, id), isNull(supportCase.archivedAt)))
  )[0];
}
export async function devicesOf(tx: Tx, caseId: string) {
  return tx
    .select({ sn: caseDevice.sn })
    .from(caseDevice)
    .where(and(eq(caseDevice.caseId, caseId), isNull(caseDevice.archivedAt)))
    .orderBy(asc(caseDevice.sn));
}
export async function workItemsOf(tx: Tx, caseId: string) {
  return tx
    .select()
    .from(workItem)
    .where(and(eq(workItem.caseId, caseId), isNull(workItem.archivedAt)))
    .orderBy(asc(workItem.number));
}

/** The case, locked while a work item is added (triage facts are read from it). */
export async function lockCase(tx: Tx, id: string) {
  return (
    await tx
      .select()
      .from(supportCase)
      .where(and(eq(supportCase.id, id), isNull(supportCase.archivedAt)))
      .for('update')
  )[0];
}
/** The store a case is about; undefined: it is about none, or there is no such case. */
export async function storeOfCase(tx: Tx, id: string): Promise<string | undefined> {
  const [c] = await tx.select({ siteId: supportCase.siteId }).from(supportCase).where(eq(supportCase.id, id));
  return c?.siteId ?? undefined;
}
export async function lockWorkItem(tx: Tx, id: string) {
  return (
    await tx
      .select()
      .from(workItem)
      .where(and(eq(workItem.id, id), isNull(workItem.archivedAt)))
      .for('update')
  )[0];
}
export async function insertWorkItem(
  tx: Tx,
  row: Omit<typeof workItem.$inferInsert, 'number'>,
  eta: typeof workItemEta.$inferInsert | null,
) {
  const [made] = await tx.insert(workItem).values(row).returning({ number: workItem.number });
  if (eta) await tx.insert(workItemEta).values(eta);
  return made?.number ?? 0;
}
export async function setEta(tx: Tx, id: string, history: typeof workItemEta.$inferInsert) {
  await tx.update(workItem).set({ eta: history.eta }).where(eq(workItem.id, id));
  await tx.insert(workItemEta).values(history);
}
export const workItemNumber = (team: string, n: number) => `${team}-${String(n).padStart(4, '0')}`;

export async function updateCase(tx: Tx, id: string, change: Partial<typeof supportCase.$inferInsert>) {
  await tx.update(supportCase).set(change).where(eq(supportCase.id, id));
}
export async function updateWorkItem(tx: Tx, id: string, change: Partial<typeof workItem.$inferInsert>) {
  await tx.update(workItem).set(change).where(eq(workItem.id, id));
}

export const TEAM_LABELS = ['delivery', 'platform', 'algorithms', 'firmware', 'testing'] as const;
export async function insertComment(tx: Tx, row: typeof caseComment.$inferInsert) {
  await tx.insert(caseComment).values(row);
}
export async function lockComment(tx: Tx, id: string) {
  return (
    await tx
      .select()
      .from(caseComment)
      .where(and(eq(caseComment.id, id), isNull(caseComment.archivedAt)))
      .for('update')
  )[0];
}
export async function publishComment(tx: Tx, id: string, by: string, at: Date) {
  await tx
    .update(caseComment)
    .set({ audience: 'client', publishedBy: by, publishedAt: at })
    .where(eq(caseComment.id, id));
}
/** The thread, oldest first. RLS limits a client to `client` comments of its own client-visible cases. */
export async function threadOf(tx: Tx, caseIds: readonly string[]) {
  if (caseIds.length === 0) return [];
  return tx
    .select()
    .from(caseComment)
    .where(and(inArray(caseComment.caseId, [...caseIds]), isNull(caseComment.archivedAt)))
    .orderBy(asc(caseComment.createdAt));
}

/** RLS: a client sees only its own client-visible cases. */
export async function visibleCases(tx: Tx) {
  return tx
    .select()
    .from(supportCase)
    .where(and(eq(supportCase.visibility, 'client'), isNull(supportCase.archivedAt)))
    .orderBy(asc(supportCase.number));
}

/** E6: every active case with its client code, newest first. */
export async function allCases(tx: Tx) {
  return tx
    .select({ c: supportCase, clientCode: client.shortCode })
    .from(supportCase)
    .innerJoin(client, eq(client.id, supportCase.clientId))
    .where(and(isNull(supportCase.archivedAt), isNull(client.archivedAt)))
    .orderBy(desc(supportCase.number));
}

/**
 * D-34 C8 (E13 AC3), for work.owner.transfer only (one transaction, one audit event there): a leaver's cases that are
 * not closed and their work items that are not done or rejected get the new owner. The lists come from the schema
 * enums, so a new status is moved too. Archived rows stay. Their ids.
 */
export async function moveOpenCaseOwnership(tx: Tx, from: string, to: string) {
  const cases = await tx
    .update(supportCase)
    .set({ ownerId: to })
    .where(
      and(
        eq(supportCase.ownerId, from),
        inArray(
          supportCase.status,
          CASE_STATUSES.filter((st) => st !== 'closed'),
        ),
        isNull(supportCase.archivedAt),
      ),
    )
    .returning({ id: supportCase.id });
  const workItems = await tx
    .update(workItem)
    .set({ ownerId: to })
    .where(
      and(
        eq(workItem.ownerId, from),
        inArray(
          workItem.status,
          WORK_ITEM_STATUSES.filter((st) => st !== 'done' && st !== 'rejected'),
        ),
        isNull(workItem.archivedAt),
      ),
    )
    .returning({ id: workItem.id });
  return { cases: cases.map((c) => c.id), workItems: workItems.map((w) => w.id) };
}

/** R33: the stores of the open cases and work items these people own, one row per item (null: a case without a store). */
export async function openCaseWorkOf(tx: Tx, ownerIds: readonly string[]) {
  if (ownerIds.length === 0) return [];
  const cases = await tx
    .select({ ownerId: supportCase.ownerId, siteId: supportCase.siteId })
    .from(supportCase)
    .where(
      and(
        inArray(supportCase.ownerId, [...ownerIds]),
        inArray(
          supportCase.status,
          CASE_STATUSES.filter((st) => st !== 'closed'),
        ),
        isNull(supportCase.archivedAt),
      ),
    );
  const items = await tx
    .select({ ownerId: workItem.ownerId, siteId: supportCase.siteId })
    .from(workItem)
    .innerJoin(supportCase, eq(supportCase.id, workItem.caseId))
    .where(
      and(
        inArray(workItem.ownerId, [...ownerIds]),
        inArray(
          workItem.status,
          WORK_ITEM_STATUSES.filter((st) => st !== 'done' && st !== 'rejected'),
        ),
        isNull(workItem.archivedAt),
      ),
    );
  return [
    ...cases.map((c) => ({ ...c, kind: 'case' as const })),
    ...items.map((i) => ({ ...i, kind: 'workItem' as const })),
  ];
}

/** The work items that still hold a case open: blocking, neither done nor rejected (case-rules, "One problem = one case"). */
export async function openBlockingItems(tx: Tx) {
  return tx
    .select({ caseId: workItem.caseId, team: workItem.team, eta: workItem.eta })
    .from(workItem)
    .where(
      and(
        isNull(workItem.archivedAt),
        eq(workItem.blocking, true),
        inArray(workItem.status, ['open', 'accepted', 'in_progress', 'in_review', 'needs_info']),
      ),
    )
    .orderBy(asc(workItem.team));
}

/** R17–R20: every case not closed, or closed since `closedSince`, with its work items, their ETAs and its updates. */
export async function casesForAlerts(tx: Tx, closedSince: Date) {
  const cases = await tx
    .select({ c: supportCase, countryCode: site.countryCode })
    .from(supportCase)
    .leftJoin(site, eq(site.id, supportCase.siteId))
    .where(
      and(
        isNull(supportCase.archivedAt),
        // D-106: a client in the archive raises no alerts.
        sql`NOT EXISTS (SELECT 1 FROM client gone WHERE gone.id = ${supportCase.clientId} AND gone.archived_at IS NOT NULL)`,
        or(isNull(supportCase.closedAt), gt(supportCase.closedAt, closedSince)),
      ),
    );
  const caseIds = cases.map((x) => x.c.id);
  if (caseIds.length === 0) return { cases, items: [], etas: [], accepted: [], updates: [], letters: [] };
  const items = await tx
    .select()
    .from(workItem)
    .where(and(inArray(workItem.caseId, caseIds), isNull(workItem.archivedAt)));
  const itemIds = items.map((w) => w.id);
  const etas =
    itemIds.length === 0
      ? []
      : await tx
          .select({ workItemId: workItemEta.workItemId, eta: workItemEta.eta })
          .from(workItemEta)
          .where(inArray(workItemEta.workItemId, itemIds))
          .orderBy(asc(workItemEta.setAt));
  // An item without an owner: when a team first took it, from the audit log.
  const unowned = items.filter((w) => w.ownerId === null && w.eta === null).map((w) => w.id);
  const accepted =
    unowned.length === 0
      ? []
      : await tx
          .select({ workItemId: auditEvent.objectId, at: auditEvent.at })
          .from(auditEvent)
          .where(
            and(
              eq(auditEvent.objectType, 'work_item'),
              eq(auditEvent.command, 'cases.workItemStatus.set'),
              inArray(auditEvent.objectId, unowned),
            ),
          )
          .orderBy(asc(auditEvent.at));
  const updates = await tx
    .select({ caseId: caseComment.caseId, at: caseComment.publishedAt })
    .from(caseComment)
    .where(
      and(
        inArray(caseComment.caseId, caseIds),
        eq(caseComment.authorKind, 'staff'),
        eq(caseComment.audience, 'client'),
        isNotNull(caseComment.publishedAt),
        isNull(caseComment.archivedAt),
      ),
    );
  const letters = await tx
    .select({
      caseId: caseMail.caseId,
      id: caseMail.id,
      threadId: caseMail.threadId,
      direction: caseMail.direction,
      sentAt: caseMail.sentAt,
    })
    .from(caseMail)
    .where(
      and(
        eq(caseMail.state, 'linked'),
        inArray(caseMail.caseId, caseIds),
        // An installer with an account (D-83) is not the client: its letter starts no reply clock.
        sql`NOT EXISTS (SELECT 1 FROM ${authUser} WHERE ${authUser.kind} = 'partner'
          AND lower(${authUser.email}) = lower(${caseMail.fromAddress}))`,
      ),
    );
  return { cases, items, etas, accepted, updates, letters };
}

/** case-rules "Metrics": what one week's figures are counted from. When an item was done and a case moved: the audit log. */
export async function figuresData(tx: Tx, week: { readonly from: Date; readonly to: Date }) {
  const inWeek = sql`${auditEvent.at} >= ${week.from} AND ${auditEvent.at} < ${week.to}`;
  const items = await tx
    .select({ id: workItem.id, team: workItem.team, createdAt: workItem.createdAt })
    .from(workItem)
    .where(and(isNull(workItem.archivedAt), sql`${workItem.createdAt} < ${week.to}`));
  const etas = await tx
    .select({ workItemId: workItemEta.workItemId, eta: workItemEta.eta, setAt: workItemEta.setAt })
    .from(workItemEta)
    .where(sql`${workItemEta.setAt} < ${week.to}`)
    .orderBy(asc(workItemEta.setAt));
  const log = await tx
    .select({
      id: auditEvent.objectId,
      at: auditEvent.at,
      command: auditEvent.command,
      before: auditEvent.before,
      after: auditEvent.after,
    })
    .from(auditEvent)
    .where(
      and(
        inWeek,
        inArray(auditEvent.command, ['cases.workItemStatus.set', 'cases.caseStatus.set', 'cases.case.open']),
      ),
    );
  const cases = await tx
    .select({ id: supportCase.id, createdAt: supportCase.createdAt })
    .from(supportCase)
    .where(and(isNull(supportCase.archivedAt), sql`${supportCase.createdAt} < ${week.to}`));
  const answers = await tx
    .select({ caseId: caseComment.caseId, at: caseComment.publishedAt })
    .from(caseComment)
    .where(
      and(
        eq(caseComment.authorKind, 'staff'),
        eq(caseComment.audience, 'client'),
        isNotNull(caseComment.publishedAt),
        isNull(caseComment.archivedAt),
      ),
    )
    .orderBy(asc(caseComment.publishedAt));
  const status = (v: unknown) => (v as { status?: string } | null)?.status ?? '';
  return {
    items,
    etas,
    cases,
    answers,
    done: log.filter((l) => l.command === 'cases.workItemStatus.set' && status(l.after) === 'done'),
    moves: log
      .filter((l) => l.command === 'cases.caseStatus.set')
      .map((l) => ({ from: status(l.before), to: status(l.after) })),
    /** The case as it was opened: facts added later do not count. */
    opened: log
      .filter((l) => l.command === 'cases.case.open')
      .map((l) => {
        const facts = l.after as CaseRow & { devices?: readonly string[] };
        return { id: l.id, facts, devices: facts.devices?.length ?? 0 };
      }),
  };
}

// Letters of the case mailbox (0085, E7); internal only by RLS.
export type LetterRow = typeof caseMail.$inferSelect;

export async function threadsOf(tx: Tx, messageIds: readonly string[]) {
  if (messageIds.length === 0) return [];
  return tx
    .select({ id: caseMail.id, messageId: caseMail.messageId, threadId: caseMail.threadId })
    .from(caseMail)
    .where(inArray(caseMail.messageId, [...messageIds]));
}
export async function caseByNumber(tx: Tx, number: number) {
  return (
    await tx
      .select({ id: supportCase.id, clientId: supportCase.clientId })
      .from(supportCase)
      .where(and(eq(supportCase.number, number), isNull(supportCase.archivedAt)))
  )[0];
}
/** The case the latest linked letter of this thread is in. */
export async function caseOfThread(tx: Tx, threadId: string) {
  return (
    await tx
      .select({ id: supportCase.id, clientId: supportCase.clientId })
      .from(caseMail)
      .innerJoin(supportCase, eq(supportCase.id, caseMail.caseId))
      .where(and(eq(caseMail.threadId, threadId), isNull(supportCase.archivedAt)))
      .orderBy(desc(caseMail.sentAt))
      .limit(1)
  )[0];
}
export async function insertLetter(tx: Tx, row: typeof caseMail.$inferInsert) {
  await tx.insert(caseMail).values(row);
}
export async function lockLetter(tx: Tx, id: string) {
  return (await tx.select().from(caseMail).where(eq(caseMail.id, id)).for('update'))[0];
}
export async function inboxOfThread(tx: Tx, threadId: string) {
  return tx
    .select({ id: caseMail.id })
    .from(caseMail)
    .where(and(eq(caseMail.threadId, threadId), eq(caseMail.state, 'inbox')))
    .for('update');
}
export async function decideLetters(
  tx: Tx,
  ids: readonly string[],
  to: Pick<LetterRow, 'state' | 'clientId' | 'caseId' | 'decidedBy' | 'decidedAt' | 'dismissReason'>,
) {
  await tx
    .update(caseMail)
    .set(to)
    .where(inArray(caseMail.id, [...ids]));
}
export async function inboxLetters(tx: Tx, limit: number) {
  return tx
    .select()
    .from(caseMail)
    .where(eq(caseMail.state, 'inbox'))
    .orderBy(asc(caseMail.receivedAt), asc(caseMail.sentAt))
    .limit(limit);
}
export async function lettersOfCase(tx: Tx, caseId: string) {
  return tx.select().from(caseMail).where(eq(caseMail.caseId, caseId)).orderBy(asc(caseMail.sentAt));
}

// D-95: the kept files of letters (0090). A file already kept stays as it is.
export async function insertLetterFiles(tx: Tx, rows: (typeof caseMailFile.$inferInsert)[]) {
  if (rows.length === 0) return [];
  return tx.insert(caseMailFile).values(rows).onConflictDoNothing().returning({ id: caseMailFile.id });
}
export async function filesOfLetters(tx: Tx, mailIds: readonly string[]) {
  if (mailIds.length === 0) return [];
  return tx
    .select()
    .from(caseMailFile)
    .where(inArray(caseMailFile.mailId, [...mailIds]))
    .orderBy(asc(caseMailFile.position));
}
export async function letterFile(tx: Tx, id: string) {
  return (
    await tx
      .select({ file: caseMailFile, names: caseMail.attachmentNames, state: caseMail.state })
      .from(caseMailFile)
      .innerJoin(caseMail, eq(caseMail.id, caseMailFile.mailId))
      .where(eq(caseMailFile.id, id))
  )[0];
}
