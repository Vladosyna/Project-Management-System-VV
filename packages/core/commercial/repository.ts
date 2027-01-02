// commercial repository — the only place in this module that touches tables.
import {
  and,
  asc,
  commercialRecord,
  commercialRecordSite,
  countryCompliance,
  eq,
  inArray,
  installerDocument,
  installerDocumentLine,
  installerDocumentSite,
  installerJob,
  isNull,
  poException,
  priceProposal,
  staffLeaver,
  supplierInvoice,
  quoteApproval,
  site,
  shipment,
  shipmentItem,
  siteStep,
  sql,
  userRole,
  type Tx,
  client,
  warrantyTerm,
} from '@ocs/db';

export type CommercialRow = typeof commercialRecord.$inferSelect;

/** The active site the record belongs to (RLS: staff only). */
export async function findActiveSite(tx: Tx, id: string) {
  return (
    await tx
      .select({ id: site.id, clientId: site.clientId })
      .from(site)
      .where(and(eq(site.id, id), isNull(site.archivedAt)))
  )[0];
}

export async function insertRecord(tx: Tx, row: typeof commercialRecord.$inferInsert) {
  await tx.insert(commercialRecord).values(row);
}

export async function lockActiveRecord(tx: Tx, id: string): Promise<CommercialRow | undefined> {
  return (
    await tx
      .select()
      .from(commercialRecord)
      .where(and(eq(commercialRecord.id, id), isNull(commercialRecord.archivedAt)))
      .for('update')
  )[0];
}

export async function updateRecord(tx: Tx, id: string, set: Partial<typeof commercialRecord.$inferInsert>) {
  await tx.update(commercialRecord).set(set).where(eq(commercialRecord.id, id));
}

export async function activeRecordsOfSite(tx: Tx, siteId: string): Promise<CommercialRow[]> {
  return tx
    .select()
    .from(commercialRecord)
    .where(and(eq(commercialRecord.siteId, siteId), isNull(commercialRecord.archivedAt)))
    .orderBy(asc(commercialRecord.kind), asc(commercialRecord.recordDate));
}

/** P3 (D-44 (3)): the active stores each record is linked to, with their Project IDs. */
export async function linkedStoresOf(tx: Tx, recordIds: readonly string[]) {
  if (recordIds.length === 0) return [];
  return tx
    .select({
      recordId: commercialRecordSite.recordId,
      siteId: site.id,
      projectId: site.projectId,
      name: site.name,
    })
    .from(commercialRecordSite)
    .innerJoin(site, eq(site.id, commercialRecordSite.siteId))
    .where(
      and(inArray(commercialRecordSite.recordId, [...recordIds]), isNull(commercialRecordSite.archivedAt)),
    )
    .orderBy(asc(site.projectId));
}
/** P3: active records entered on another store and linked to this one, with that store's Project ID. */
export async function recordsLinkedTo(tx: Tx, siteId: string) {
  return tx
    .select({ record: commercialRecord, fromProjectId: site.projectId, fromName: site.name })
    .from(commercialRecordSite)
    .innerJoin(commercialRecord, eq(commercialRecord.id, commercialRecordSite.recordId))
    .innerJoin(site, eq(site.id, commercialRecord.siteId))
    .where(
      and(
        eq(commercialRecordSite.siteId, siteId),
        isNull(commercialRecordSite.archivedAt),
        isNull(commercialRecord.archivedAt),
      ),
    )
    .orderBy(asc(commercialRecord.kind), asc(commercialRecord.recordDate));
}

/**
 * R5/R13/R14/R24/R25/R26/R27/R40: active sites with their owner and country, whether installation is recorded, when
 * acceptance was recorded, their confirmed records (PO, DPIA, invoice, price list, with the EUR amount), the further
 * stores a batch record covers (D-44) and the EUR amount of each CEO-approved installer quote on an active job that is
 * not cancelled; R25: the sites with an active, confirmed installer invoice.
 */
export async function commercialGaps(tx: Tx, acceptedStep: string) {
  const sites = await tx
    .select({
      id: site.id,
      projectId: site.projectId,
      pmId: site.pmId,
      clientId: site.clientId,
      countryCode: site.countryCode,
      complianceScope: client.complianceScope,
    })
    .from(site)
    .innerJoin(client, eq(client.id, site.clientId))
    .where(isNull(site.archivedAt));
  const installed = await tx
    .select({ siteId: siteStep.siteId })
    .from(siteStep)
    .where(and(eq(siteStep.step, 'installed'), isNull(siteStep.archivedAt)));
  const accepted = await tx
    .select({ siteId: siteStep.siteId, doneOn: siteStep.doneOn })
    .from(siteStep)
    .where(and(eq(siteStep.step, acceptedStep), isNull(siteStep.archivedAt)));
  const records = await tx
    .select({
      id: commercialRecord.id,
      siteId: commercialRecord.siteId,
      kind: commercialRecord.kind,
      status: commercialRecord.status,
      part: commercialRecord.part,
      eurAmount: commercialRecord.eurAmount,
      amount: commercialRecord.amount,
      currency: commercialRecord.currency,
    })
    .from(commercialRecord)
    .where(and(isNull(commercialRecord.archivedAt), sql`${commercialRecord.confirmedAt} IS NOT NULL`));
  /** D-45 (3)(4): approved, confirmed, active DPIA / LPA per client and country. */
  const countryApproved = await tx
    .select({
      clientId: countryCompliance.clientId,
      countryCode: countryCompliance.countryCode,
      kind: countryCompliance.kind,
    })
    .from(countryCompliance)
    .where(
      and(
        isNull(countryCompliance.archivedAt),
        eq(countryCompliance.status, 'approved'),
        sql`${countryCompliance.confirmedAt} IS NOT NULL`,
      ),
    );
  const approvedCosts = await tx
    .select({ siteId: installerJob.siteId, eurAmount: priceProposal.eurAmount })
    .from(quoteApproval)
    .innerJoin(priceProposal, eq(priceProposal.id, quoteApproval.proposalId))
    .innerJoin(installerJob, eq(installerJob.id, quoteApproval.jobId))
    .where(
      and(
        isNull(quoteApproval.archivedAt),
        isNull(installerJob.archivedAt),
        sql`${installerJob.status} <> 'cancelled'`,
      ),
    );
  const invoiced = await tx
    .select({ siteId: supplierInvoice.siteId })
    .from(supplierInvoice)
    .where(and(isNull(supplierInvoice.archivedAt), sql`${supplierInvoice.confirmedAt} IS NOT NULL`));
  /** D-44: further stores a record (a batch PO) covers, besides the store it was entered on. */
  const links = await tx
    .select({ recordId: commercialRecordSite.recordId, siteId: commercialRecordSite.siteId })
    .from(commercialRecordSite)
    .where(isNull(commercialRecordSite.archivedAt));
  const letters = await tx
    .select({
      siteId: poException.siteId,
      poDue: poException.poDue,
      approved: sql<boolean>`${poException.approvedAt} IS NOT NULL`,
    })
    .from(poException)
    .where(isNull(poException.archivedAt));
  return {
    sites,
    /** I3 (R14, R46): the letter of commitment of a store, approved or not. */
    letters: new Map(letters.map((l) => [l.siteId, l])),
    installed: new Set(installed.map((r) => r.siteId)),
    acceptedOn: new Map(accepted.map((r) => [r.siteId, r.doneOn])),
    records,
    links,
    approvedCosts,
    invoiced: new Set(invoiced.map((r) => r.siteId)),
    countryApproved: new Set(countryApproved.map((c) => `${c.clientId}:${c.countryCode}:${c.kind}`)),
  };
}

/** R27, D-66 (5): the confirmed, active installer quotes over several stores, with their stores and lines. */
export async function installerQuoteDocuments(tx: Tx) {
  const docs = await tx
    .select({ id: installerDocument.id, fxRate: installerDocument.fxRate })
    .from(installerDocument)
    .where(
      and(
        eq(installerDocument.kind, 'quote'),
        isNull(installerDocument.archivedAt),
        sql`${installerDocument.confirmedAt} IS NOT NULL`,
      ),
    );
  const ids = docs.map((d) => d.id);
  if (ids.length === 0) return [];
  const sites = await tx
    .select({ documentId: installerDocumentSite.documentId, siteId: installerDocumentSite.siteId })
    .from(installerDocumentSite)
    .where(inArray(installerDocumentSite.documentId, ids));
  const lines = await tx
    .select({
      documentId: installerDocumentLine.documentId,
      siteId: installerDocumentLine.siteId,
      amount: installerDocumentLine.amount,
    })
    .from(installerDocumentLine)
    .where(inArray(installerDocumentLine.documentId, ids));
  return docs.map((d) => ({
    fxRate: d.fxRate,
    siteIds: sites.filter((s) => s.documentId === d.id).map((s) => s.siteId),
    lines: lines.filter((l) => l.documentId === d.id),
  }));
}

/** R26: a site without an owner goes to the Delivery Directors. */
export async function directorIds(tx: Tx) {
  const rows = await tx
    .select({ userId: userRole.userId })
    .from(userRole)
    .where(and(eq(userRole.role, 'director'), isNull(userRole.revokedAt)));
  return [...new Set(rows.map((r) => r.userId))].sort();
}

/** Every active site the actor may see (RLS) with its active commercial records, for the overview. */
export async function sitesWithRecords(tx: Tx) {
  const sites = await tx
    .select({
      id: site.id,
      projectId: site.projectId,
      clientId: site.clientId,
      countryCode: site.countryCode,
      complianceScope: client.complianceScope,
    })
    .from(site)
    .innerJoin(client, eq(client.id, site.clientId))
    .where(isNull(site.archivedAt))
    .orderBy(asc(site.projectId));
  const records = await tx.select().from(commercialRecord).where(isNull(commercialRecord.archivedAt));
  /** D-45 (3): confirmed, active country DPIA / LPA records; they cover every store of a per-country client. */
  const countries = await tx
    .select({
      clientId: countryCompliance.clientId,
      countryCode: countryCompliance.countryCode,
      kind: countryCompliance.kind,
      status: countryCompliance.status,
      recordDate: countryCompliance.recordDate,
    })
    .from(countryCompliance)
    .where(and(isNull(countryCompliance.archivedAt), sql`${countryCompliance.confirmedAt} IS NOT NULL`));
  /** D-44 (3): further stores a batch PO or invoice covers, besides the store it was entered on. */
  const links = await tx
    .select({ recordId: commercialRecordSite.recordId, siteId: commercialRecordSite.siteId })
    .from(commercialRecordSite)
    .where(isNull(commercialRecordSite.archivedAt));
  return { sites, records, countries, links };
}

export type CountryRow = typeof countryCompliance.$inferSelect;

/** D-45: an active client (RLS: staff only). */
export async function findActiveClient(tx: Tx, id: string) {
  return (
    await tx
      .select({ id: client.id })
      .from(client)
      .where(and(eq(client.id, id), isNull(client.archivedAt)))
  )[0];
}

/** D-45: the active DPIA or LPA of a client's country, locked for replacement or confirmation. */
export async function lockActiveCountry(
  tx: Tx,
  key: { clientId: string; countryCode: string; kind: 'dpia' | 'lpa' } | { id: string },
): Promise<CountryRow | undefined> {
  const where =
    'id' in key
      ? eq(countryCompliance.id, key.id)
      : and(
          eq(countryCompliance.clientId, key.clientId),
          eq(countryCompliance.countryCode, key.countryCode),
          eq(countryCompliance.kind, key.kind),
        );
  return (
    await tx
      .select()
      .from(countryCompliance)
      .where(and(where, isNull(countryCompliance.archivedAt)))
      .for('update')
  )[0];
}

/** The record a proposal took the place of: archived in the same moment the proposal was made. */
export async function replacedCountry(tx: Tx, row: CountryRow): Promise<string | undefined> {
  const [before] = await tx
    .select({ id: countryCompliance.id })
    .from(countryCompliance)
    .where(
      and(
        eq(countryCompliance.clientId, row.clientId),
        eq(countryCompliance.countryCode, row.countryCode),
        eq(countryCompliance.kind, row.kind),
        eq(countryCompliance.archivedAt, row.createdAt),
        sql`${countryCompliance.confirmedAt} IS NOT NULL`,
      ),
    )
    .limit(1);
  return before?.id;
}

export async function insertCountry(tx: Tx, row: typeof countryCompliance.$inferInsert) {
  await tx.insert(countryCompliance).values(row);
}

export async function updateCountry(tx: Tx, id: string, set: Partial<typeof countryCompliance.$inferInsert>) {
  await tx.update(countryCompliance).set(set).where(eq(countryCompliance.id, id));
}

/** E11 AC1: the client's records created, confirmed or archived in [from, to), with their project. */
export async function recordsChangedBetween(tx: Tx, clientId: string, from: Date, to: Date) {
  const inWeek = (
    col:
      | typeof commercialRecord.createdAt
      | typeof commercialRecord.confirmedAt
      | typeof commercialRecord.archivedAt,
  ) => sql`(${col} >= ${from} AND ${col} < ${to})`;
  return tx
    .select({ record: commercialRecord, projectId: site.projectId })
    .from(commercialRecord)
    .innerJoin(site, eq(site.id, commercialRecord.siteId))
    .where(
      and(
        eq(commercialRecord.clientId, clientId),
        sql`(${inWeek(commercialRecord.createdAt)} OR ${inWeek(commercialRecord.confirmedAt)} OR ${inWeek(commercialRecord.archivedAt)})`,
      ),
    );
}

/** P3 (D-44): active stores with their client and country. */
export async function storesOf(tx: Tx, ids: readonly string[]) {
  if (ids.length === 0) return [];
  return tx
    .select({ id: site.id, clientId: site.clientId, countryCode: site.countryCode })
    .from(site)
    .where(and(inArray(site.id, [...ids]), isNull(site.archivedAt)));
}
/** P3: the stores a record is linked to now. */
export async function activeLinksOf(tx: Tx, recordId: string) {
  return tx
    .select({ siteId: commercialRecordSite.siteId })
    .from(commercialRecordSite)
    .where(and(eq(commercialRecordSite.recordId, recordId), isNull(commercialRecordSite.archivedAt)));
}
export async function insertLinks(tx: Tx, rows: (typeof commercialRecordSite.$inferInsert)[]) {
  await tx.insert(commercialRecordSite).values(rows);
}
/** P3: archive one active link; how many were archived (0 or 1). */
export async function archiveLink(tx: Tx, recordId: string, siteId: string, at: Date) {
  const done = await tx
    .update(commercialRecordSite)
    .set({ archivedAt: at })
    .where(
      and(
        eq(commercialRecordSite.recordId, recordId),
        eq(commercialRecordSite.siteId, siteId),
        isNull(commercialRecordSite.archivedAt),
      ),
    )
    .returning({ siteId: commercialRecordSite.siteId });
  return done.length;
}
/** P4 (D-45 (3)): a client's DPIA/LPA scope and its active country records, by country and kind. */
export async function countryRecordsOf(tx: Tx, clientId: string) {
  const owner = (
    await tx
      .select({ scope: client.complianceScope })
      .from(client)
      .where(and(eq(client.id, clientId), isNull(client.archivedAt)))
  )[0];
  const records = await tx
    .select()
    .from(countryCompliance)
    .where(and(eq(countryCompliance.clientId, clientId), isNull(countryCompliance.archivedAt)))
    .orderBy(asc(countryCompliance.countryCode), asc(countryCompliance.kind));
  return { scope: owner?.scope ?? null, records };
}
/** R26 (D-34 C8): people flagged as leaving (not withdrawn); a site whose PM is one has no owner. */
export async function activeLeaverIds(tx: Tx): Promise<Set<string>> {
  const rows = await tx
    .select({ id: staffLeaver.userId })
    .from(staffLeaver)
    .where(isNull(staffLeaver.withdrawnAt));
  return new Set(rows.map((r) => r.id));
}

export async function pendingCommercial(tx: Tx, ids?: readonly string[]) {
  const r = commercialRecord;
  const rows = await tx
    .select({
      id: r.id,
      clientId: r.clientId,
      siteId: r.siteId,
      label: sql<string>`concat_ws(' ', ${r.kind}, CASE WHEN ${r.kind} = 'dpia' THEN ${r.status} END, ${r.reference}, ${r.recordDate}, ${r.amount}, ${r.currency})`,
      sourceRef: r.sourceRef,
      what: r.kind,
      status: r.status,
      reference: r.reference,
      on: r.recordDate,
      amount: r.amount,
      currency: r.currency,
      eur: r.eurAmount,
      linked: sql<string[]>`array(
        SELECT l.site_id::text FROM ${commercialRecordSite} l
        WHERE l.record_id = commercial_record.id AND l.archived_at IS NULL)`,
    })
    .from(r)
    .where(ids ? inArray(r.id, [...ids]) : and(isNull(r.confirmedAt), isNull(r.archivedAt)));
  return rows.map(({ what, status, reference, on, amount, currency, eur, linked, ...row }) => ({
    ...{ kind: 'commercial', ...row },
    details: {
      ...{ what, status, reference, on, who: null, countryCode: null },
      money: amount !== null && currency !== null ? { amount, currency, eur } : null,
      siteIds: [...new Set([row.siteId, ...linked])],
    },
  }));
}

export async function pendingCountryCompliance(tx: Tx, ids?: readonly string[]) {
  const c = countryCompliance;
  const rows = await tx
    .select({
      id: c.id,
      clientId: c.clientId,
      siteId: sql<string | null>`null`,
      label: sql<string>`concat_ws(' ', ${c.countryCode}, ${c.kind}, ${c.status}, ${c.reference})`,
      sourceRef: c.sourceRef,
      what: c.kind,
      status: c.status,
      reference: c.reference,
      on: c.recordDate,
      countryCode: c.countryCode,
    })
    .from(c)
    .where(ids ? inArray(c.id, [...ids]) : and(isNull(c.confirmedAt), isNull(c.archivedAt)));
  return rows.map(({ what, status, reference, on, countryCode, ...row }) => ({
    ...{ kind: 'countryCompliance', ...row },
    details: { what, status, reference, on, who: null, countryCode, money: null, siteIds: [] },
  }));
}

/** Top-bar search (Vlad, 22 Dec): active PO / invoice references that contain the text, any case; RLS limits rows. */
export async function searchCommercial(tx: Tx, text: string) {
  const like = `%${text.replace(/[\\%_]/g, '\\$&')}%`;
  const rows = await tx
    .select({
      siteId: commercialRecord.siteId,
      kind: commercialRecord.kind,
      reference: commercialRecord.reference,
    })
    .from(commercialRecord)
    .where(and(isNull(commercialRecord.archivedAt), sql`${commercialRecord.reference} ilike ${like}`))
    .limit(10);
  return rows.map((r) => ({ kind: 'commercial', siteId: r.siteId, label: `${r.kind} ${r.reference ?? ''}` }));
}

/** D-68: the client already has an active quotation record with this number. */
export async function quoteNumberTaken(tx: Tx, clientId: string, reference: string): Promise<boolean> {
  const rows = await tx
    .select({ id: commercialRecord.id })
    .from(commercialRecord)
    .where(
      and(
        eq(commercialRecord.clientId, clientId),
        eq(commercialRecord.kind, 'client_quote'),
        eq(commercialRecord.reference, reference),
        isNull(commercialRecord.archivedAt),
      ),
    );
  return rows.length > 0;
}

/** I3: the store's letter of commitment in force or waiting, locked. */
export async function activePoException(tx: Tx, siteId: string) {
  const active = and(eq(poException.siteId, siteId), isNull(poException.archivedAt));
  return (await tx.select().from(poException).where(active).for('update'))[0];
}
export async function insertPoException(tx: Tx, row: typeof poException.$inferInsert) {
  await tx.insert(poException).values(row);
}
export async function updatePoException(tx: Tx, id: string, set: Partial<typeof poException.$inferInsert>) {
  await tx.update(poException).set(set).where(eq(poException.id, id));
}
/** I3: read-only, for the store page. */
export async function poExceptionOf(tx: Tx, siteId: string) {
  return (
    await tx
      .select({
        letterRef: poException.letterRef,
        poDue: poException.poDue,
        approvedAt: poException.approvedAt,
      })
      .from(poException)
      .where(and(eq(poException.siteId, siteId), isNull(poException.archivedAt)))
  )[0];
}
/** I3: letters of commitment that wait for the sponsor (Decisions page). */
export async function pendingPoExceptions(
  tx: Tx,
  ids?: readonly string[],
): Promise<{ kind: string; id: string; clientId: string; siteId: string | null; label: string }[]> {
  const rows = await tx
    .select({
      id: poException.id,
      clientId: poException.clientId,
      siteId: poException.siteId,
      label: sql<string>`concat_ws(' ', ${poException.letterRef}, ${poException.poDue})`,
    })
    .from(poException)
    .where(
      ids
        ? inArray(poException.id, [...ids])
        : and(isNull(poException.approvedAt), isNull(poException.archivedAt)),
    );
  return rows.map((r) => ({ kind: 'poLetter', ...r }));
}

/** D-107: the active warranty terms of a client for exactly this scope (null: every country), locked. */
export async function warrantyOf(tx: Tx, clientId: string, countryCode: string | null) {
  const scope = sql`${warrantyTerm.countryCode} IS NOT DISTINCT FROM ${countryCode}`;
  return (
    await tx
      .select()
      .from(warrantyTerm)
      .where(and(eq(warrantyTerm.clientId, clientId), scope, isNull(warrantyTerm.archivedAt)))
      .for('update')
  )[0];
}
export async function archiveWarranty(tx: Tx, id: string, at: Date): Promise<void> {
  await tx.update(warrantyTerm).set({ archivedAt: at }).where(eq(warrantyTerm.id, id));
}
/** False when someone else set terms for this scope at the same moment. */
export async function insertWarranty(tx: Tx, row: typeof warrantyTerm.$inferInsert): Promise<boolean> {
  const done = await tx
    .insert(warrantyTerm)
    .values(row)
    .onConflictDoNothing()
    .returning({ id: warrantyTerm.id });
  return done.length > 0;
}
/** D-107: a store with the terms it follows (its country's first) and the first and last day they give. */
export async function storeWarranty(tx: Tx, siteId: string) {
  const [s] = await tx
    .select({ clientId: site.clientId, countryCode: site.countryCode })
    .from(site)
    .where(and(eq(site.id, siteId), isNull(site.archivedAt)));
  if (!s) return undefined;
  const [terms] = await tx
    .select()
    .from(warrantyTerm)
    .where(
      and(
        eq(warrantyTerm.clientId, s.clientId),
        sql`coalesce(${warrantyTerm.countryCode}, ${s.countryCode}) = ${s.countryCode}`,
        isNull(warrantyTerm.archivedAt),
      ),
    )
    .orderBy(sql`${warrantyTerm.countryCode} NULLS LAST`)
    .limit(1);
  if (!terms) return { ...s, terms: null, from: null, until: null };
  const done = (
    step: string,
  ) => sql`(SELECT ${siteStep.doneOn} FROM ${siteStep} WHERE ${siteStep.siteId} = ${siteId}
    AND ${siteStep.step} = ${step} AND ${siteStep.archivedAt} IS NULL)`;
  // The hardware of the installation, complete: its last delivery by the installation day. Spares, replacements and what is
  // sent later for more points do not move the start.
  const delivered = sql`(SELECT max(${shipment.deliveredOn}) FROM ${shipment} WHERE ${shipment.archivedAt} IS NULL
    AND ${shipment.confirmedAt} IS NOT NULL AND ${shipment.purpose} = 'installation'
    AND ${shipment.deliveredOn} <= coalesce(${done('installed')}, 'infinity'::date)
    AND EXISTS (SELECT 1 FROM ${shipmentItem} WHERE ${shipmentItem.shipmentId} = ${shipment.id}
      AND ${shipmentItem.siteId} = ${siteId} AND ${shipmentItem.archivedAt} IS NULL))`;
  const start = terms.startsAt === 'delivered' ? delivered : done(terms.startsAt);
  const [days] = await tx
    .select({
      from: sql<string | null>`${start}::text`,
      until: sql<
        string | null
      >`(${start} + make_interval(months => ${terms.months}::int) - interval '1 day')::date::text`,
    })
    .from(site)
    .where(eq(site.id, siteId));
  return { ...s, terms, from: days?.from ?? null, until: days?.until ?? null };
}
