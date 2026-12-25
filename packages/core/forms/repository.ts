// forms repository — the only place in this module that touches tables.
import {
  and,
  asc,
  auditEvent,
  client,
  eq,
  formAnswer,
  formAnswerProposal,
  formComment,
  formField,
  formFieldOverride,
  formRequest,
  formRevision,
  formTemplate,
  desc,
  gt,
  inArray,
  marketCode,
  marketContributor,
  marketLink,
  marketSession,
  marketStoreProposal,
  isNull,
  or,
  programme,
  site,
  type Tx,
  sql,
} from '@ocs/db';

export type { Tx };
export type RequestStatus = typeof formRequest.$inferSelect.status;

export async function templateNamed(tx: Tx, name: string, version: number) {
  return (
    await tx
      .select({ id: formTemplate.id })
      .from(formTemplate)
      .where(and(eq(formTemplate.name, name), eq(formTemplate.version, version)))
  )[0];
}
export async function insertTemplate(
  tx: Tx,
  row: typeof formTemplate.$inferInsert,
  fields: (typeof formField.$inferInsert)[],
) {
  await tx.insert(formTemplate).values(row);
  await tx.insert(formField).values(fields);
}

/** D-32 scope: the active client, and whether the programme (if any) is an active one of that client. */
export async function scopeOf(tx: Tx, clientId: string, programmeId: string | undefined) {
  const owner = (
    await tx
      .select({ id: client.id })
      .from(client)
      .where(and(eq(client.id, clientId), isNull(client.archivedAt)))
  )[0];
  if (!owner || !programmeId) return { client: Boolean(owner), programmeOfClient: !programmeId };
  const prog = (
    await tx
      .select({ id: programme.id })
      .from(programme)
      .where(
        and(eq(programme.id, programmeId), eq(programme.clientId, clientId), isNull(programme.archivedAt)),
      )
  )[0];
  return { client: true, programmeOfClient: Boolean(prog) };
}
export async function activeTemplate(tx: Tx, id: string) {
  return (
    await tx
      .select()
      .from(formTemplate)
      .where(and(eq(formTemplate.id, id), isNull(formTemplate.archivedAt)))
  )[0];
}
export async function activeStore(tx: Tx, id: string) {
  return (
    await tx
      .select({
        id: site.id,
        clientId: site.clientId,
        programmeId: site.programmeId,
        countryCode: site.countryCode,
      })
      .from(site)
      .where(and(eq(site.id, id), isNull(site.archivedAt)))
  )[0];
}
/** One active request per store and template name, whatever the version (review of #210): R31 reads all of them. */
export async function activeRequest(tx: Tx, siteId: string, templateName: string) {
  return (
    await tx
      .select({ id: formRequest.id })
      .from(formRequest)
      .innerJoin(formTemplate, eq(formTemplate.id, formRequest.templateId))
      .where(
        and(
          eq(formRequest.siteId, siteId),
          eq(formTemplate.name, templateName),
          isNull(formRequest.archivedAt),
        ),
      )
      .for('update', { of: formRequest })
  )[0];
}
/** False when the same store and template got an active request at the same moment (index form_request_active). */
export async function insertRequest(tx: Tx, row: typeof formRequest.$inferInsert) {
  return (
    (await tx.insert(formRequest).values(row).onConflictDoNothing().returning({ id: formRequest.id }))
      .length > 0
  );
}

/** MI-1b: an active request, locked for the answers being saved. */
/** The store a form was opened for. */
export async function storeOfRequest(tx: Tx, id: string): Promise<string | undefined> {
  const where = and(eq(formRequest.id, id), isNull(formRequest.archivedAt));
  return (await tx.select({ siteId: formRequest.siteId }).from(formRequest).where(where))[0]?.siteId;
}
export async function lockRequest(tx: Tx, id: string) {
  return (
    await tx
      .select()
      .from(formRequest)
      .where(and(eq(formRequest.id, id), isNull(formRequest.archivedAt)))
      .for('update')
  )[0];
}
/** The template's fields in order, with the items added for this store, its market or its client (D-72). */
export async function fieldsOfTemplate(tx: Tx, templateId: string, siteId: string) {
  const rows = await tx
    .select({ field: formField })
    .from(formField)
    .innerJoin(site, eq(site.id, siteId))
    .where(
      and(
        eq(formField.templateId, templateId),
        or(isNull(formField.clientId), eq(formField.clientId, site.clientId)),
        or(isNull(formField.countryCode), eq(formField.countryCode, site.countryCode)),
        or(isNull(formField.siteId), eq(formField.siteId, site.id)),
      ),
    )
    .orderBy(asc(formField.sortOrder), asc(formField.createdAt));
  return rows.map((r) => r.field);
}
export async function insertField(tx: Tx, row: typeof formField.$inferInsert): Promise<void> {
  await tx.insert(formField).values(row);
}
/** The current answer per field of a request (not superseded). */
export async function currentAnswersOf(tx: Tx, requestId: string) {
  return tx
    .select()
    .from(formAnswer)
    .where(and(eq(formAnswer.requestId, requestId), isNull(formAnswer.supersededAt)));
}
export async function supersedeAnswers(tx: Tx, ids: readonly string[], at: Date): Promise<void> {
  if (ids.length > 0)
    await tx
      .update(formAnswer)
      .set({ supersededAt: at })
      .where(inArray(formAnswer.id, [...ids]));
}
export async function insertAnswers(tx: Tx, rows: (typeof formAnswer.$inferInsert)[]): Promise<void> {
  if (rows.length > 0) await tx.insert(formAnswer).values(rows);
}
export async function setRequestStatus(
  tx: Tx,
  id: string,
  status: RequestStatus,
  currentRevision?: number,
): Promise<void> {
  await tx
    .update(formRequest)
    .set({ status, ...(currentRevision === undefined ? {} : { currentRevision }) })
    .where(eq(formRequest.id, id));
}
/** MI-1: an active request with its template's name and version, for the form view (no lock). */
export async function requestWithTemplate(tx: Tx, id: string) {
  return (
    await tx
      .select({
        id: formRequest.id,
        siteId: formRequest.siteId,
        clientId: formRequest.clientId,
        countryCode: site.countryCode,
        projectId: site.projectId,
        siteName: site.name,
        cityName: site.cityName,
        templateId: formRequest.templateId,
        status: formRequest.status,
        dueOn: formRequest.dueOn,
        currentRevision: formRequest.currentRevision,
        templateName: formTemplate.name,
        templateVersion: formTemplate.version,
      })
      .from(formRequest)
      .innerJoin(formTemplate, eq(formTemplate.id, formRequest.templateId))
      .innerJoin(site, eq(site.id, formRequest.siteId))
      .where(and(eq(formRequest.id, id), isNull(formRequest.archivedAt)))
  )[0];
}

/** MI-2: every active template, newest version first per name (for the templates a store can open). */
export async function activeTemplates(tx: Tx) {
  return tx
    .select({
      id: formTemplate.id,
      name: formTemplate.name,
      version: formTemplate.version,
      clientId: formTemplate.clientId,
      programmeId: formTemplate.programmeId,
      countryCode: formTemplate.countryCode,
    })
    .from(formTemplate)
    .where(isNull(formTemplate.archivedAt))
    .orderBy(asc(formTemplate.name), desc(formTemplate.version));
}
/** MI-2: a store's active requests with their template's name and version. */
export async function activeRequestsOfSite(tx: Tx, siteId: string) {
  return tx
    .select({
      id: formRequest.id,
      templateName: formTemplate.name,
      version: formTemplate.version,
      status: formRequest.status,
      dueOn: formRequest.dueOn,
    })
    .from(formRequest)
    .innerJoin(formTemplate, eq(formTemplate.id, formRequest.templateId))
    .where(and(eq(formRequest.siteId, siteId), isNull(formRequest.archivedAt)))
    .orderBy(asc(formTemplate.name));
}
/** D-56 (2): an AI agent's proposed answers, stored apart from the current answers. */
export async function insertProposals(
  tx: Tx,
  rows: (typeof formAnswerProposal.$inferInsert)[],
): Promise<void> {
  if (rows.length > 0) await tx.insert(formAnswerProposal).values(rows);
}
/** D-56 (2), MI-3: a request's open (undecided) proposals with their field, in the form's field order. */
export async function openProposalsOf(tx: Tx, requestId: string) {
  return tx
    .select({ proposal: formAnswerProposal, field: formField })
    .from(formAnswerProposal)
    .innerJoin(formField, eq(formField.id, formAnswerProposal.fieldId))
    .where(and(eq(formAnswerProposal.requestId, requestId), isNull(formAnswerProposal.decision)))
    .orderBy(asc(formField.sortOrder), asc(formAnswerProposal.proposedAt));
}
/** D-56 (2): a proposal, locked for its decision. */
export async function lockProposal(tx: Tx, id: string) {
  return (await tx.select().from(formAnswerProposal).where(eq(formAnswerProposal.id, id)).for('update'))[0];
}
/** D-56 (2): records the decision; the proposed value is never changed (0039 grants update on these columns only). */
export async function decideProposalRow(
  tx: Tx,
  id: string,
  set: Pick<
    typeof formAnswerProposal.$inferInsert,
    'decision' | 'decidedBy' | 'decidedAt' | 'rejectReason' | 'answerId'
  >,
): Promise<void> {
  await tx.update(formAnswerProposal).set(set).where(eq(formAnswerProposal.id, id));
}

/** What an answer changed: the question, the value given and the one it replaced (null: there was none). */
export interface AnswerChange {
  readonly labelZh: string;
  readonly type: string;
  readonly before: unknown;
  readonly after: unknown;
}
export async function pendingFormAnswers(
  tx: Tx,
  ids?: readonly string[],
): Promise<
  {
    kind: string;
    id: string;
    clientId: string;
    siteId: string | null;
    label: string;
    change?: AnswerChange;
  }[]
> {
  const rows = await tx
    .select({
      id: formAnswerProposal.id,
      clientId: formAnswerProposal.clientId,
      siteId: formRequest.siteId,
      // The Proposals page opens the request's own review block with it (decided field by field).
      label: ids ? formField.labelEn : sql<string>`${formAnswerProposal.requestId}`,
      change: {
        labelZh: formField.labelZh,
        type: formField.type,
        before: formAnswer.value,
        after: formAnswerProposal.value,
      },
    })
    .from(formAnswerProposal)
    .innerJoin(formRequest, eq(formRequest.id, formAnswerProposal.requestId))
    .innerJoin(formField, eq(formField.id, formAnswerProposal.fieldId))
    // Accepting a value ends the answer before it at that very moment.
    .leftJoin(
      formAnswer,
      and(
        eq(formAnswerProposal.decision, 'accepted'),
        eq(formAnswer.requestId, formAnswerProposal.requestId),
        eq(formAnswer.fieldId, formAnswerProposal.fieldId),
        eq(formAnswer.supersededAt, formAnswerProposal.decidedAt),
      ),
    )
    .where(ids ? inArray(formAnswerProposal.id, [...ids]) : isNull(formAnswerProposal.decidedAt));
  // One that still waits is shown with its form.
  return rows.map(({ change, ...r }) => ({ kind: 'formAnswer', ...r, ...(ids ? { change } : {}) }));
}

/** D-37 decision 4: the active settings of these fields for a store, its market and its client, newest first. */
export async function overridesFor(
  tx: Tx,
  store: { id: string; clientId: string; countryCode: string },
  fieldIds: readonly string[],
) {
  if (fieldIds.length === 0) return [];
  return tx
    .select()
    .from(formFieldOverride)
    .where(
      and(
        inArray(formFieldOverride.fieldId, [...fieldIds]),
        eq(formFieldOverride.clientId, store.clientId),
        or(isNull(formFieldOverride.countryCode), eq(formFieldOverride.countryCode, store.countryCode)),
        or(isNull(formFieldOverride.siteId), eq(formFieldOverride.siteId, store.id)),
        isNull(formFieldOverride.archivedAt),
      ),
    )
    .orderBy(desc(formFieldOverride.createdAt));
}
export async function archiveOverride(tx: Tx, id: string, at: Date): Promise<void> {
  await tx.update(formFieldOverride).set({ archivedAt: at }).where(eq(formFieldOverride.id, id));
}
export async function insertOverride(tx: Tx, row: typeof formFieldOverride.$inferInsert): Promise<void> {
  await tx.insert(formFieldOverride).values(row);
}

/** MI-5: whether the client has a store in the country. */
export async function hasActiveStoreIn(tx: Tx, clientId: string, countryCode: string): Promise<boolean> {
  const rows = await tx
    .select({ id: site.id })
    .from(site)
    .where(and(eq(site.clientId, clientId), eq(site.countryCode, countryCode), isNull(site.archivedAt)))
    .limit(1);
  return rows.length > 0;
}
/** MI-5: the market's link that is not revoked (it may have expired), locked. */
export async function activeMarketLink(tx: Tx, clientId: string, countryCode: string) {
  return (
    await tx
      .select({ id: marketLink.id, expiresAt: marketLink.expiresAt })
      .from(marketLink)
      .where(
        and(
          eq(marketLink.clientId, clientId),
          eq(marketLink.countryCode, countryCode),
          isNull(marketLink.revokedAt),
        ),
      )
      .for('update')
  )[0];
}
export async function lockMarketLink(tx: Tx, id: string) {
  return (await tx.select().from(marketLink).where(eq(marketLink.id, id)).for('update'))[0];
}
/** False when the market got a link at the same moment (index market_link_active). */
export async function insertMarketLink(tx: Tx, row: typeof marketLink.$inferInsert): Promise<boolean> {
  const rows = await tx.insert(marketLink).values(row).onConflictDoNothing().returning({ id: marketLink.id });
  return rows.length > 0;
}
export async function revokeMarketLinkRow(tx: Tx, id: string, by: string, at: Date): Promise<void> {
  await tx.update(marketLink).set({ revokedBy: by, revokedAt: at }).where(eq(marketLink.id, id));
}
export async function marketLinksOf(tx: Tx, clientId: string) {
  return tx
    .select()
    .from(marketLink)
    .where(eq(marketLink.clientId, clientId))
    .orderBy(desc(marketLink.createdAt));
}

/** MI-5: the link behind a token while it is open, locked so that sign-ins on it take turns. */
export async function lockOpenMarketLink(tx: Tx, tokenHash: string, now: Date) {
  const [link] = await tx.select().from(marketLink).where(eq(marketLink.tokenHash, tokenHash)).for('update');
  return link && !link.revokedAt && link.expiresAt > now ? link : undefined;
}
/**
 * The person with this e-mail on the link, added when new. Until the e-mail is confirmed the name is the last one given:
 * someone else may have typed this address before. A confirmed person keeps their name.
 */
export async function marketContributorFor(tx: Tx, row: typeof marketContributor.$inferInsert) {
  await tx
    .insert(marketContributor)
    .values(row)
    .onConflictDoUpdate({
      target: [marketContributor.linkId, marketContributor.email],
      set: { name: row.name },
      setWhere: isNull(marketContributor.verifiedAt),
    });
  const [person] = await tx
    .select({ id: marketContributor.id })
    .from(marketContributor)
    .where(and(eq(marketContributor.linkId, row.linkId), eq(marketContributor.email, row.email)));
  if (!person) throw new Error('market_contributor missing after insert');
  return person;
}
const codesOfLink = (tx: Tx) =>
  tx
    .select({ code: marketCode })
    .from(marketCode)
    .innerJoin(marketContributor, eq(marketContributor.id, marketCode.contributorId))
    .$dynamic();
export async function recentMarketCodes(tx: Tx, linkId: string, since: Date) {
  const rows = await codesOfLink(tx).where(
    and(eq(marketContributor.linkId, linkId), gt(marketCode.createdAt, since)),
  );
  return rows.map((r) => r.code);
}
export async function latestMarketCode(tx: Tx, linkId: string, email: string) {
  const rows = await codesOfLink(tx)
    .where(and(eq(marketContributor.linkId, linkId), eq(marketContributor.email, email)))
    .orderBy(desc(marketCode.createdAt), desc(marketCode.id))
    .limit(1);
  return rows[0]?.code;
}
export async function insertMarketCode(tx: Tx, row: typeof marketCode.$inferInsert): Promise<void> {
  await tx.insert(marketCode).values(row);
}
export async function countMarketCodeAttempt(tx: Tx, id: string, attempts: number): Promise<void> {
  await tx.update(marketCode).set({ attempts }).where(eq(marketCode.id, id));
}
/** Uses the code up and confirms the person's e-mail (the first time only). */
export async function markMarketCodeUsed(tx: Tx, id: string, contributorId: string, at: Date): Promise<void> {
  await tx.update(marketCode).set({ usedAt: at }).where(eq(marketCode.id, id));
  await tx
    .update(marketContributor)
    .set({ verifiedAt: at })
    .where(and(eq(marketContributor.id, contributorId), isNull(marketContributor.verifiedAt)));
}
export async function insertMarketSession(tx: Tx, row: typeof marketSession.$inferInsert): Promise<void> {
  await tx.insert(marketSession).values(row);
}
/** The contributor of a session that is open, on a link that is open. */
export async function marketSessionPerson(tx: Tx, tokenHash: string, now: Date): Promise<string | undefined> {
  const [row] = await tx
    .select({ id: marketContributor.id })
    .from(marketSession)
    .innerJoin(marketContributor, eq(marketContributor.id, marketSession.contributorId))
    .innerJoin(marketLink, eq(marketLink.id, marketContributor.linkId))
    .where(
      and(
        eq(marketSession.tokenHash, tokenHash),
        gt(marketSession.expiresAt, now),
        isNull(marketLink.revokedAt),
        gt(marketLink.expiresAt, now),
      ),
    );
  return row?.id;
}

// MI-5: read as the market. Row-level security limits every row to its link (0058); the functions leave out what is not
// for it: the site table and the settings' reasons stay closed.
export async function marketSites(tx: Tx) {
  const { rows } = await tx.execute<{ id: string; projectId: string; name: string; city: string }>(
    sql`SELECT id, project_id AS "projectId", name, city_name AS city FROM app.market_sites() ORDER BY project_id`,
  );
  return rows;
}
/** The switches in force for the scope, newest first. */
export async function marketSettings(tx: Tx) {
  const { rows } = await tx.execute<{
    fieldId: string;
    siteId: string | null;
    countryCode: string | null;
    action: 'disable' | 'enable' | 'change';
    requirement: string | null;
  }>(sql`SELECT field_id AS "fieldId", site_id AS "siteId", country_code AS "countryCode", action, requirement
         FROM app.market_settings() ORDER BY created_at DESC`);
  return rows;
}
export async function marketRequests(tx: Tx) {
  return tx
    .select({
      id: formRequest.id,
      siteId: formRequest.siteId,
      templateId: formRequest.templateId,
      name: formTemplate.name,
      status: formRequest.status,
      dueOn: formRequest.dueOn,
    })
    .from(formRequest)
    .innerJoin(formTemplate, eq(formTemplate.id, formRequest.templateId))
    .orderBy(asc(formRequest.createdAt));
}
/** The market's questions of a template for one store, in order. */
export async function marketFields(tx: Tx, templateId: string, siteId: string) {
  return tx
    .select()
    .from(formField)
    .where(
      and(
        eq(formField.templateId, templateId),
        isNull(formField.archivedAt),
        or(isNull(formField.siteId), eq(formField.siteId, siteId)),
      ),
    )
    .orderBy(asc(formField.sortOrder), asc(formField.createdAt));
}

export async function fieldKeyOf(tx: Tx, id: string) {
  return (await tx.select({ key: formField.key }).from(formField).where(eq(formField.id, id)))[0]?.key ?? '';
}

// MI-5, MI-6: submission, revisions and comments.
export async function answersWithKeys(tx: Tx, requestId: string) {
  return tx
    .select({ fieldId: formAnswer.fieldId, key: formField.key, value: formAnswer.value })
    .from(formAnswer)
    .innerJoin(formField, eq(formField.id, formAnswer.fieldId))
    .where(and(eq(formAnswer.requestId, requestId), isNull(formAnswer.supersededAt)))
    .orderBy(asc(formField.sortOrder));
}
export async function insertRevision(tx: Tx, row: typeof formRevision.$inferInsert) {
  await tx.insert(formRevision).values(row);
}
export async function insertComments(tx: Tx, rows: (typeof formComment.$inferInsert)[]) {
  await tx.insert(formComment).values(rows);
}
/** Oldest first. The market gets only those under its own questions (0062). */
export async function commentsOf(tx: Tx, requestId: string) {
  return tx
    .select()
    .from(formComment)
    .where(and(eq(formComment.requestId, requestId), isNull(formComment.archivedAt)))
    .orderBy(asc(formComment.createdAt));
}
/** Newest first (staff only). */
export async function revisionsOf(tx: Tx, requestId: string) {
  return tx
    .select()
    .from(formRevision)
    .where(eq(formRevision.requestId, requestId))
    .orderBy(desc(formRevision.revision));
}
export async function clientShortCode(tx: Tx, id: string) {
  return (
    await tx
      .select({ code: client.shortCode })
      .from(client)
      .where(and(eq(client.id, id), isNull(client.archivedAt)))
  )[0]?.code;
}
/** Every active form of a client's market with its latest submission, if any; by store (staff only). */
export async function latestSubmissions(tx: Tx, clientId: string, countryCode: string) {
  return tx
    .select({
      requestId: formRequest.id,
      siteId: formRequest.siteId,
      projectId: site.projectId,
      store: site.name,
      city: site.cityName,
      templateId: formTemplate.id,
      templateName: formTemplate.name,
      templateVersion: formTemplate.version,
      revision: formRevision.revision,
      submittedAt: formRevision.submittedAt,
      answers: formRevision.answers,
    })
    .from(formRequest)
    .innerJoin(site, eq(site.id, formRequest.siteId))
    .innerJoin(formTemplate, eq(formTemplate.id, formRequest.templateId))
    .leftJoin(
      formRevision,
      and(eq(formRevision.requestId, formRequest.id), eq(formRevision.revision, formRequest.currentRevision)),
    )
    .where(
      and(
        eq(site.clientId, clientId),
        eq(site.countryCode, countryCode),
        isNull(site.archivedAt),
        isNull(formRequest.archivedAt),
      ),
    )
    .orderBy(asc(formTemplate.name), asc(formTemplate.version), asc(site.projectId));
}
/** The names of the market's people behind these ids (staff only). */
export async function contributorNames(tx: Tx, ids: readonly string[]) {
  if (ids.length === 0) return new Map<string, string>();
  const rows = await tx
    .select({ id: marketContributor.id, name: marketContributor.name })
    .from(marketContributor)
    .where(inArray(marketContributor.id, [...ids]));
  return new Map(rows.map((r) => [r.id, r.name]));
}
/** Submitted forms, and those changed after it, that wait for a review: for the Decisions page. */
export async function formsToReview(
  tx: Tx,
  ids?: readonly string[],
): Promise<{ kind: string; id: string; clientId: string; siteId: string | null; label: string }[]> {
  const rows = await tx
    .select({
      id: formRequest.id,
      clientId: formRequest.clientId,
      siteId: formRequest.siteId,
      label: formTemplate.name,
    })
    .from(formRequest)
    .innerJoin(formTemplate, eq(formTemplate.id, formRequest.templateId))
    .where(
      ids
        ? inArray(formRequest.id, [...ids])
        : and(
            isNull(formRequest.archivedAt),
            inArray(formRequest.status, ['submitted', 'changed_review_needed']),
          ),
    );
  return rows.map((r) => ({ kind: 'formReview', ...r }));
}

// MI-5: stores the market proposes.
/** The market's client and country, from its link; none when the link is closed. */
export async function marketScope(tx: Tx) {
  const { rows } = await tx.execute<{ clientId: string; countryCode: string }>(
    sql`SELECT client_id AS "clientId", country_code AS "countryCode" FROM app.market_scope()`,
  );
  return rows[0];
}
export async function insertStoreProposal(tx: Tx, row: typeof marketStoreProposal.$inferInsert) {
  await tx.insert(marketStoreProposal).values(row);
}
/** For the market's page: no name of staff. */
export async function marketStoreProposals(tx: Tx) {
  return tx
    .select({
      id: marketStoreProposal.id,
      name: marketStoreProposal.name,
      city: marketStoreProposal.cityName,
      status: marketStoreProposal.status,
      reason: marketStoreProposal.rejectReason,
    })
    .from(marketStoreProposal)
    .orderBy(asc(marketStoreProposal.createdAt));
}
export async function openStoreProposals(tx: Tx, ids?: readonly string[]) {
  return tx
    .select({
      id: marketStoreProposal.id,
      clientId: marketStoreProposal.clientId,
      countryCode: marketStoreProposal.countryCode,
      name: marketStoreProposal.name,
      cityName: marketStoreProposal.cityName,
      address: marketStoreProposal.address,
      openingOn: marketStoreProposal.openingOn,
      note: marketStoreProposal.note,
      proposedBy: marketContributor.name,
    })
    .from(marketStoreProposal)
    .innerJoin(marketContributor, eq(marketContributor.id, marketStoreProposal.proposedBy))
    .where(ids ? inArray(marketStoreProposal.id, [...ids]) : eq(marketStoreProposal.status, 'open'))
    .orderBy(asc(marketStoreProposal.createdAt));
}
/** The forms open at the active stores of a client's market: of each name the newest version in use there. */
export async function formsOfMarket(tx: Tx, clientId: string, countryCode: string) {
  return tx
    .selectDistinctOn([formTemplate.name], {
      id: formTemplate.id,
      name: formTemplate.name,
      clientId: formTemplate.clientId,
      programmeId: formTemplate.programmeId,
      countryCode: formTemplate.countryCode,
    })
    .from(formRequest)
    .innerJoin(site, eq(site.id, formRequest.siteId))
    .innerJoin(formTemplate, eq(formTemplate.id, formRequest.templateId))
    .where(
      and(
        eq(site.clientId, clientId),
        eq(site.countryCode, countryCode),
        isNull(site.archivedAt),
        isNull(formRequest.archivedAt),
        isNull(formTemplate.archivedAt),
      ),
    )
    .orderBy(asc(formTemplate.name), desc(formTemplate.version));
}
export async function pendingStoreProposals(tx: Tx, ids?: readonly string[]) {
  return (await openStoreProposals(tx, ids)).map((p) => ({
    kind: 'marketStore',
    id: p.id,
    clientId: p.clientId,
    siteId: null,
    label: `${p.name}, ${p.cityName}`,
  }));
}
export async function lockStoreProposal(tx: Tx, id: string) {
  return (await tx.select().from(marketStoreProposal).where(eq(marketStoreProposal.id, id)).for('update'))[0];
}
export async function decideStoreProposal(
  tx: Tx,
  id: string,
  decision: Pick<
    typeof marketStoreProposal.$inferInsert,
    'status' | 'decidedBy' | 'decidedAt' | 'rejectReason' | 'siteId'
  >,
) {
  await tx.update(marketStoreProposal).set(decision).where(eq(marketStoreProposal.id, id));
}
export async function activeStoresIn(tx: Tx, clientId: string, countryCode: string) {
  return tx
    .select({ projectId: site.projectId, name: site.name, city: site.cityName })
    .from(site)
    .where(and(eq(site.clientId, clientId), eq(site.countryCode, countryCode), isNull(site.archivedAt)));
}

// R43: what changed after a form was accepted.
/** Active forms submitted at least once. */
export async function submittedRequests(tx: Tx, id?: string) {
  return tx
    .select()
    .from(formRequest)
    .where(
      and(
        isNull(formRequest.archivedAt),
        gt(formRequest.currentRevision, 0),
        id === undefined ? undefined : eq(formRequest.id, id),
      ),
    );
}
/** Every answer these forms ever had, with its question. */
export async function answerHistory(tx: Tx, requestIds: readonly string[]) {
  if (requestIds.length === 0) return [];
  return tx
    .select({
      requestId: formAnswer.requestId,
      key: formField.key,
      labelEn: formField.labelEn,
      type: formField.type,
      dueOffset: formField.dueOffset,
      value: formAnswer.value,
      answeredAt: formAnswer.answeredAt,
      supersededAt: formAnswer.supersededAt,
    })
    .from(formAnswer)
    .innerJoin(formField, eq(formField.id, formAnswer.fieldId))
    .where(inArray(formAnswer.requestId, [...requestIds]))
    .orderBy(asc(formField.sortOrder));
}
export async function firstSubmissions(tx: Tx, requestIds: readonly string[]) {
  if (requestIds.length === 0) return new Map<string, Date>();
  const rows = await tx
    .select({ id: formRevision.requestId, at: formRevision.submittedAt })
    .from(formRevision)
    .where(and(inArray(formRevision.requestId, [...requestIds]), eq(formRevision.revision, 1)));
  return new Map(rows.map((r) => [r.id, r.at]));
}
export async function markReviewed(tx: Tx, id: string, at: Date): Promise<void> {
  await tx.update(formRequest).set({ status: 'reviewed', reviewedAt: at }).where(eq(formRequest.id, id));
}

/** Every open form, with its store's market. */
export async function openForms(tx: Tx) {
  return tx
    .select({
      id: formRequest.id,
      siteId: formRequest.siteId,
      clientId: formRequest.clientId,
      countryCode: site.countryCode,
      templateId: formRequest.templateId,
      status: formRequest.status,
      revision: formRequest.currentRevision,
      createdAt: formRequest.createdAt,
    })
    .from(formRequest)
    .innerJoin(site, eq(site.id, formRequest.siteId))
    .where(and(isNull(formRequest.archivedAt), isNull(site.archivedAt), eq(site.status, 'open')));
}
/** The links a market can use now. */
export async function openMarketLinks(tx: Tx, now: Date) {
  return tx
    .select({
      clientId: marketLink.clientId,
      countryCode: marketLink.countryCode,
      createdAt: marketLink.createdAt,
    })
    .from(marketLink)
    .where(and(isNull(marketLink.revokedAt), gt(marketLink.expiresAt, now)));
}
/** When each of these forms was last returned to the market (forms.request.review). */
export async function returnedAt(tx: Tx, requestIds: readonly string[]) {
  if (requestIds.length === 0) return new Map<string, Date>();
  const rows = await tx
    .select({ id: auditEvent.objectId, at: auditEvent.at })
    .from(auditEvent)
    .where(
      and(
        eq(auditEvent.objectType, 'form_request'),
        inArray(auditEvent.objectId, [...requestIds]),
        eq(auditEvent.command, 'forms.request.review'),
        sql`${auditEvent.after}->>'status' = 'returned'`,
      ),
    )
    .orderBy(asc(auditEvent.at));
  return new Map(rows.map((r) => [r.id, r.at])); // the last one wins
}
