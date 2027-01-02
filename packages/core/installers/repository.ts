// installers repository — the only place in this module that touches tables.
import {
  and,
  asc,
  desc,
  eq,
  inArray,
  installerChange,
  installerDocument,
  installerDocumentLine,
  installerDocumentSite,
  installerJob,
  installerCrew,
  installerPage,
  installerReading,
  isNotNull,
  isNull,
  partner,
  partnerStockEntry,
  priceProposal,
  quoteApproval,
  site,
  sql,
  STOCK_ENTRY_KINDS,
  supplierInvoice,
  supplierTerms,
  type Tx,
} from '@ocs/db';

export { STOCK_ENTRY_KINDS };

export async function findActiveSite(tx: Tx, id: string) {
  return (
    await tx
      .select({ id: site.id, clientId: site.clientId })
      .from(site)
      .where(and(eq(site.id, id), isNull(site.archivedAt)))
  )[0];
}

/** E12 AC2: the store as its installer page names it. */
export async function storeForPage(tx: Tx, id: string) {
  return (
    await tx
      .select({
        id: site.id,
        clientId: site.clientId,
        countryCode: site.countryCode,
        projectId: site.projectId,
        name: site.name,
        cityName: site.cityName,
        plannedInstallationDate: site.plannedInstallationDate,
      })
      .from(site)
      .where(and(eq(site.id, id), isNull(site.archivedAt)))
  )[0];
}

export async function activePartner(tx: Tx, id: string) {
  return (
    await tx
      .select({ id: partner.id })
      .from(partner)
      .where(and(eq(partner.id, id), isNull(partner.archivedAt)))
  )[0];
}

export async function insertJob(tx: Tx, row: typeof installerJob.$inferInsert) {
  await tx.insert(installerJob).values(row);
}

export async function activeJob(tx: Tx, id: string) {
  return (
    await tx
      .select()
      .from(installerJob)
      .where(and(eq(installerJob.id, id), isNull(installerJob.archivedAt)))
  )[0];
}

export async function insertQuote(tx: Tx, row: typeof priceProposal.$inferInsert) {
  await tx.insert(priceProposal).values(row);
}

export async function lockActiveQuote(tx: Tx, id: string) {
  return (
    await tx
      .select()
      .from(priceProposal)
      .where(and(eq(priceProposal.id, id), isNull(priceProposal.archivedAt)))
      .for('update')
  )[0];
}

export async function confirmQuoteRow(tx: Tx, id: string, by: string, at: Date) {
  await tx.update(priceProposal).set({ confirmedBy: by, confirmedAt: at }).where(eq(priceProposal.id, id));
}

export async function archiveQuoteRow(tx: Tx, id: string, at: Date) {
  await tx.update(priceProposal).set({ archivedAt: at }).where(eq(priceProposal.id, id));
}

/** A site's active jobs and their active quotes, with the installer's internal name (staff only, RLS). */
export async function jobsOfSite(tx: Tx, siteId: string) {
  const jobs = await tx
    .select({ job: installerJob, installer: partner.realName })
    .from(installerJob)
    .leftJoin(partner, eq(partner.id, installerJob.partnerId))
    .where(and(eq(installerJob.siteId, siteId), isNull(installerJob.archivedAt)))
    .orderBy(asc(installerJob.createdAt));
  const quotes = await tx
    .select({ quote: priceProposal, installer: partner.realName })
    .from(priceProposal)
    .innerJoin(installerJob, eq(installerJob.id, priceProposal.jobId))
    .innerJoin(partner, eq(partner.id, priceProposal.partnerId))
    .where(and(eq(installerJob.siteId, siteId), isNull(priceProposal.archivedAt)))
    .orderBy(asc(priceProposal.eurAmount));
  const invoices = await tx
    .select({ invoice: supplierInvoice, installer: partner.realName })
    .from(supplierInvoice)
    .innerJoin(partner, eq(partner.id, supplierInvoice.partnerId))
    .where(and(eq(supplierInvoice.siteId, siteId), isNull(supplierInvoice.archivedAt)))
    .orderBy(asc(supplierInvoice.createdAt), asc(supplierInvoice.reference));
  return { jobs, quotes, invoices };
}

export async function lockActiveJob(tx: Tx, id: string) {
  return (
    await tx
      .select()
      .from(installerJob)
      .where(and(eq(installerJob.id, id), isNull(installerJob.archivedAt)))
      .for('update')
  )[0];
}

export async function updateJob(tx: Tx, id: string, set: Partial<typeof installerJob.$inferInsert>) {
  await tx.update(installerJob).set(set).where(eq(installerJob.id, id));
}

/** Confirmed active quotes of a job, for P-12 "at least two comparable quotes on the same SOW". */
export async function confirmedQuotesOfJob(tx: Tx, jobId: string) {
  return tx
    .select({
      id: priceProposal.id,
      partnerId: priceProposal.partnerId,
      sowVersion: priceProposal.sowVersion,
    })
    .from(priceProposal)
    .where(
      and(
        eq(priceProposal.jobId, jobId),
        isNull(priceProposal.archivedAt),
        sql`${priceProposal.confirmedAt} IS NOT NULL`,
      ),
    );
}

export async function activeApproval(tx: Tx, jobId: string) {
  return (
    await tx
      .select({ id: quoteApproval.id })
      .from(quoteApproval)
      .where(and(eq(quoteApproval.jobId, jobId), isNull(quoteApproval.archivedAt)))
  )[0];
}

export async function insertApproval(tx: Tx, row: typeof quoteApproval.$inferInsert) {
  await tx.insert(quoteApproval).values(row);
}

/** Active installer companies, by name (staff only, RLS). */
export async function activePartners(tx: Tx) {
  return tx
    .select({
      id: partner.id,
      name: partner.realName,
      countryCode: partner.countryCode,
      workCountries: partner.workCountries,
    })
    .from(partner)
    .where(isNull(partner.archivedAt))
    .orderBy(asc(partner.realName));
}

/**
 * R29 (D-44): every active site that has an installer job, and every confirmed, active quote with its job's site,
 * country, scope, sensors and status. Sites without a flag are still listed, so their alert can be withdrawn.
 */
export async function quotesToCheck(tx: Tx, near?: { siteId: string }) {
  // The Installers tab of one site needs only its pools: same country, and the scopes of its jobs (review of #147).
  const pool = near
    ? [
        sql`${site.countryCode} = (SELECT country_code FROM site WHERE id = ${near.siteId})`,
        sql`${installerJob.scope} IN (SELECT scope FROM installer_job WHERE site_id = ${near.siteId} AND archived_at IS NULL)`,
      ]
    : [];
  const sites = near
    ? []
    : await tx
        .selectDistinct({ id: site.id, projectId: site.projectId })
        .from(site)
        .innerJoin(installerJob, eq(installerJob.siteId, site.id))
        .where(isNull(site.archivedAt))
        .orderBy(asc(site.projectId));
  const quotes = await tx
    .select({
      id: priceProposal.id,
      siteId: installerJob.siteId,
      countryCode: site.countryCode,
      scope: installerJob.scope,
      sensorCount: installerJob.sensorCount,
      status: installerJob.status,
      lines: priceProposal.lines,
      eurAmount: priceProposal.eurAmount,
      fxRate: priceProposal.fxRate,
    })
    .from(priceProposal)
    .innerJoin(installerJob, eq(installerJob.id, priceProposal.jobId))
    .innerJoin(site, eq(site.id, installerJob.siteId))
    .where(
      and(
        isNull(priceProposal.archivedAt),
        isNull(installerJob.archivedAt),
        isNull(site.archivedAt),
        sql`${priceProposal.confirmedAt} IS NOT NULL`,
        ...pool,
      ),
    );
  return { sites, quotes };
}

/** R12: every active installer job of an active site, with its project, sensors and status. */
export async function jobsToCompare(tx: Tx) {
  return tx
    .select({
      siteId: installerJob.siteId,
      projectId: site.projectId,
      sensorCount: installerJob.sensorCount,
      status: installerJob.status,
    })
    .from(installerJob)
    .innerJoin(site, eq(site.id, installerJob.siteId))
    .where(and(isNull(installerJob.archivedAt), isNull(site.archivedAt)))
    .orderBy(asc(site.projectId), asc(installerJob.createdAt));
}

/** E12 AC7: false when this installer already has an active invoice with this number (supplier_invoice_reference). */
export async function insertSupplierInvoice(tx: Tx, row: typeof supplierInvoice.$inferInsert) {
  const done = await tx
    .insert(supplierInvoice)
    .values(row)
    .onConflictDoNothing({
      target: [supplierInvoice.partnerId, supplierInvoice.reference],
      where: isNull(supplierInvoice.archivedAt),
    })
    .returning({ id: supplierInvoice.id });
  return done.length > 0;
}
/** The store of a job or of an installer invoice: where a proposal about it stands. */
export async function storeOfInstallerRecord(
  tx: Tx,
  i: { readonly jobId?: string; readonly invoiceId?: string },
): Promise<string | undefined> {
  if (i.jobId) return (await activeJob(tx, i.jobId))?.siteId;
  if (!i.invoiceId) return undefined;
  const rows = await tx
    .select({ siteId: supplierInvoice.siteId })
    .from(supplierInvoice)
    .where(and(eq(supplierInvoice.id, i.invoiceId), isNull(supplierInvoice.archivedAt)));
  return rows[0]?.siteId;
}
export async function lockActiveSupplierInvoice(tx: Tx, id: string) {
  return (
    await tx
      .select()
      .from(supplierInvoice)
      .where(and(eq(supplierInvoice.id, id), isNull(supplierInvoice.archivedAt)))
      .for('update')
  )[0];
}
export async function updateSupplierInvoice(
  tx: Tx,
  id: string,
  set: Partial<typeof supplierInvoice.$inferInsert>,
): Promise<void> {
  await tx.update(supplierInvoice).set(set).where(eq(supplierInvoice.id, id));
}

/**
 * E12 AC7: the job's CEO-approved quote — its installer and EUR amount; undefined without an approval. At most one:
 * one active approval per job (unique index quote_approval_one_per_job, 0023).
 */
export async function approvedQuoteOf(tx: Tx, jobId: string) {
  return (
    await tx
      .select({ partnerId: priceProposal.partnerId, eurAmount: priceProposal.eurAmount })
      .from(quoteApproval)
      .innerJoin(priceProposal, eq(priceProposal.id, quoteApproval.proposalId))
      .where(and(eq(quoteApproval.jobId, jobId), isNull(quoteApproval.archivedAt)))
  )[0];
}

/** D-66: the active stores of a client in one country among `ids`. */
export async function marketSites(tx: Tx, clientId: string, countryCode: string, ids?: readonly string[]) {
  return tx
    .select({
      id: site.id,
      projectId: site.projectId,
      status: site.status,
      plannedInstallationDate: site.plannedInstallationDate,
    })
    .from(site)
    .where(
      and(
        eq(site.clientId, clientId),
        eq(site.countryCode, countryCode),
        isNull(site.archivedAt),
        ids ? inArray(site.id, [...ids]) : undefined,
      ),
    )
    .orderBy(asc(site.projectId));
}

export type InstallerDocumentRow = typeof installerDocument.$inferSelect;

export async function insertDocument(
  tx: Tx,
  doc: typeof installerDocument.$inferInsert,
  sites: (typeof installerDocumentSite.$inferInsert)[],
  lines: (typeof installerDocumentLine.$inferInsert)[],
): Promise<void> {
  await tx.insert(installerDocument).values(doc);
  await tx.insert(installerDocumentSite).values(sites);
  await tx.insert(installerDocumentLine).values(lines);
}

export async function lockActiveDocument(tx: Tx, id: string): Promise<InstallerDocumentRow | undefined> {
  return (
    await tx
      .select()
      .from(installerDocument)
      .where(and(eq(installerDocument.id, id), isNull(installerDocument.archivedAt)))
      .for('update')
  )[0];
}

export async function confirmDocumentRow(tx: Tx, id: string, by: string, at: Date): Promise<void> {
  await tx
    .update(installerDocument)
    .set({ confirmedBy: by, confirmedAt: at })
    .where(eq(installerDocument.id, id));
}

export async function archiveDocumentRow(tx: Tx, id: string, at: Date): Promise<void> {
  await tx.update(installerDocument).set({ archivedAt: at }).where(eq(installerDocument.id, id));
}

/** D-66: the active documents of one market, with their stores and lines. */
export async function marketDocuments(tx: Tx, clientId: string, countryCode: string) {
  const docs = await tx
    .select()
    .from(installerDocument)
    .where(
      and(
        eq(installerDocument.clientId, clientId),
        eq(installerDocument.countryCode, countryCode),
        isNull(installerDocument.archivedAt),
      ),
    )
    .orderBy(asc(installerDocument.documentDate));
  const ids = docs.map((d) => d.id);
  if (ids.length === 0) return { docs, sites: [], lines: [] };
  const sites = await tx
    .select()
    .from(installerDocumentSite)
    .where(inArray(installerDocumentSite.documentId, ids));
  const lines = await tx
    .select()
    .from(installerDocumentLine)
    .where(inArray(installerDocumentLine.documentId, ids))
    .orderBy(asc(installerDocumentLine.position));
  return { docs, sites, lines };
}

/**
 * D-66 (Vlad, 19 Dec): the one-store quotes and invoices recorded on installer jobs before D-66 count as documents with
 * one store. The CEO-approved quote of each job (competing quotes are not a plan) and every confirmed invoice that is
 * not disputed (a disputed invoice is not a cost we accept).
 */
export async function legacyMarketDocuments(tx: Tx, clientId: string, countryCode: string) {
  const inMarket = and(
    eq(site.clientId, clientId),
    eq(site.countryCode, countryCode),
    isNull(site.archivedAt),
  );
  const quotes = await tx
    .select({
      id: priceProposal.id,
      siteId: installerJob.siteId,
      partnerId: priceProposal.partnerId,
      reference: quoteApproval.approvalRef,
      documentDate: quoteApproval.approvedOn,
      amount: priceProposal.amount,
      currency: priceProposal.currency,
      eurAmount: priceProposal.eurAmount,
    })
    .from(quoteApproval)
    .innerJoin(priceProposal, eq(priceProposal.id, quoteApproval.proposalId))
    .innerJoin(installerJob, eq(installerJob.id, quoteApproval.jobId))
    .innerJoin(site, eq(site.id, installerJob.siteId))
    .where(
      and(
        inMarket,
        isNull(quoteApproval.archivedAt),
        isNull(priceProposal.archivedAt),
        isNull(installerJob.archivedAt),
      ),
    );
  const invoices = await tx
    .select({
      id: supplierInvoice.id,
      siteId: supplierInvoice.siteId,
      partnerId: supplierInvoice.partnerId,
      reference: supplierInvoice.reference,
      documentDate: supplierInvoice.invoiceDate,
      amount: supplierInvoice.amount,
      currency: supplierInvoice.currency,
      eurAmount: supplierInvoice.eurAmount,
      status: supplierInvoice.status,
      jobStatus: installerJob.status,
    })
    .from(supplierInvoice)
    .innerJoin(installerJob, eq(installerJob.id, supplierInvoice.jobId))
    .innerJoin(site, eq(site.id, supplierInvoice.siteId))
    .where(
      and(
        inMarket,
        isNull(supplierInvoice.archivedAt),
        sql`${supplierInvoice.confirmedAt} IS NOT NULL`,
        sql`${supplierInvoice.status} <> 'disputed'`,
      ),
    );
  return { quotes, invoices };
}

export async function pendingInstallerQuotes(tx: Tx, ids?: readonly string[]) {
  const p = priceProposal;
  const rows = await tx
    .select({
      id: p.id,
      clientId: p.clientId,
      siteId: installerJob.siteId,
      label: sql<string>`concat_ws(' ', ${p.amount}, ${p.currency}, ${p.sourceRef})`,
      sourceRef: p.sourceRef,
      amount: p.amount,
      currency: p.currency,
      eur: p.eurAmount,
      who: partner.realName,
    })
    .from(p)
    .innerJoin(installerJob, eq(installerJob.id, p.jobId))
    .innerJoin(partner, eq(partner.id, p.partnerId))
    .where(ids ? inArray(p.id, [...ids]) : and(isNull(p.confirmedAt), isNull(p.archivedAt)));
  return rows.map(({ amount, currency, eur, who, ...row }) => ({
    ...{ kind: 'installerQuote', ...row },
    details: {
      ...{ what: 'quote', status: null, reference: null, on: null, who, countryCode: null },
      ...{ money: { amount, currency, eur }, siteIds: [row.siteId] },
    },
  }));
}

export async function pendingSupplierInvoices(tx: Tx, ids?: readonly string[]) {
  const i = supplierInvoice;
  const rows = await tx
    .select({
      id: i.id,
      clientId: i.clientId,
      siteId: i.siteId,
      label: sql<string>`concat_ws(' ', ${i.reference}, ${i.amount}, ${i.currency})`,
      sourceRef: i.sourceRef,
      reference: i.reference,
      on: i.invoiceDate,
      amount: i.amount,
      currency: i.currency,
      eur: i.eurAmount,
      who: partner.realName,
    })
    .from(i)
    .innerJoin(partner, eq(partner.id, i.partnerId))
    .where(ids ? inArray(i.id, [...ids]) : and(isNull(i.confirmedAt), isNull(i.archivedAt)));
  return rows.map(({ reference, on, amount, currency, eur, who, ...row }) => ({
    ...{ kind: 'supplierInvoice', ...row },
    details: {
      ...{ what: 'invoice', status: null, reference, on, who, countryCode: null },
      ...{ money: { amount, currency, eur }, siteIds: [row.siteId] },
    },
  }));
}

export async function pendingInstallerDocuments(tx: Tx, ids?: readonly string[]) {
  const d = installerDocument;
  const rows = await tx
    .select({
      id: d.id,
      clientId: d.clientId,
      siteId: sql<string | null>`null`,
      label: sql<string>`concat_ws(' ', ${d.countryCode}, ${d.kind}, ${d.reference}, ${d.amount}, ${d.currency})`,
      sourceRef: d.sourceRef,
      what: d.kind,
      reference: d.reference,
      on: d.documentDate,
      amount: d.amount,
      currency: d.currency,
      eur: d.eurAmount,
      countryCode: d.countryCode,
      who: partner.realName,
      siteIds: sql<string[]>`array(
        SELECT s.site_id::text FROM ${installerDocumentSite} s WHERE s.document_id = installer_document.id)`,
    })
    .from(d)
    .innerJoin(partner, eq(partner.id, d.partnerId))
    .where(ids ? inArray(d.id, [...ids]) : and(isNull(d.confirmedAt), isNull(d.archivedAt)));
  return rows.map(({ what, reference, on, amount, currency, eur, countryCode, who, siteIds, ...row }) => ({
    ...{ kind: 'installerDocument', ...row },
    details: {
      ...{ what, status: null, reference, on, who, countryCode },
      ...{ money: { amount, currency, eur }, siteIds },
    },
  }));
}

/** D-59: one installer's entries for one item; the lock keeps two people from using the same goods. */
export async function lockStock(tx: Tx, partnerId: string, itemCode: string) {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`${partnerId}:${itemCode}`}, 59))`);
  return tx
    .select({ kind: partnerStockEntry.kind, quantity: partnerStockEntry.quantity })
    .from(partnerStockEntry)
    .where(and(eq(partnerStockEntry.partnerId, partnerId), eq(partnerStockEntry.itemCode, itemCode)));
}
export async function insertStockEntries(tx: Tx, rows: (typeof partnerStockEntry.$inferInsert)[]) {
  await tx.insert(partnerStockEntry).values(rows);
}
/** Every entry with its installer, by installer and item. */
export async function stockEntries(tx: Tx) {
  return tx
    .select({
      partnerId: partnerStockEntry.partnerId,
      partner: partner.realName,
      itemCode: partnerStockEntry.itemCode,
      kind: partnerStockEntry.kind,
      quantity: partnerStockEntry.quantity,
    })
    .from(partnerStockEntry)
    .innerJoin(partner, eq(partner.id, partnerStockEntry.partnerId))
    .orderBy(asc(partner.realName), asc(partnerStockEntry.itemCode));
}
/** The latest entries, newest first, with the store and who recorded them. */
export async function recentStock(tx: Tx, limit: number) {
  return tx
    .select({
      id: partnerStockEntry.id,
      partner: partner.realName,
      itemCode: partnerStockEntry.itemCode,
      kind: partnerStockEntry.kind,
      quantity: partnerStockEntry.quantity,
      projectId: site.projectId,
      reason: partnerStockEntry.reason,
      recordedBy: partnerStockEntry.recordedBy,
      recordedAt: partnerStockEntry.recordedAt,
    })
    .from(partnerStockEntry)
    .innerJoin(partner, eq(partner.id, partnerStockEntry.partnerId))
    .leftJoin(site, eq(site.id, partnerStockEntry.siteId))
    .orderBy(desc(partnerStockEntry.recordedAt))
    .limit(limit);
}

/** D-59: who installs each store and when (its latest job that is not closed); the caller matches it with the stock. */
export async function openInstallers(tx: Tx) {
  return tx
    .selectDistinctOn([installerJob.siteId], {
      siteId: installerJob.siteId,
      partnerId: installerJob.partnerId,
      scheduledOn: installerJob.scheduledOn,
    })
    .from(installerJob)
    .where(and(isNull(installerJob.archivedAt), sql`${installerJob.status} not in ('done', 'cancelled')`))
    .orderBy(installerJob.siteId, desc(installerJob.createdAt));
}
/** D-59: on hand and on its way per installer and item; and what was already used for a store. */
export async function stockTotals(tx: Tx) {
  const quantity = sql<number>`sum(${partnerStockEntry.quantity})::int`;
  const { partnerId, itemCode, siteId, kind } = partnerStockEntry;
  const free = await tx
    .select({ partnerId, itemCode, quantity })
    .from(partnerStockEntry)
    .groupBy(partnerId, itemCode);
  const used = await tx
    .select({ siteId, itemCode, quantity: sql<number>`-sum(${partnerStockEntry.quantity})::int` })
    .from(partnerStockEntry)
    .where(eq(kind, 'used'))
    .groupBy(siteId, itemCode);
  return { free, used };
}

/** I1: the terms in force until now, archived; undefined when there were none. */
export async function archiveTerms(tx: Tx, partnerId: string, at: Date) {
  const inForce = and(eq(supplierTerms.partnerId, partnerId), isNull(supplierTerms.archivedAt));
  return (await tx.update(supplierTerms).set({ archivedAt: at }).where(inForce).returning())[0];
}
export async function insertTerms(tx: Tx, row: typeof supplierTerms.$inferInsert) {
  await tx.insert(supplierTerms).values(row);
}
export async function termsInForce(tx: Tx) {
  return tx.select().from(supplierTerms).where(isNull(supplierTerms.archivedAt));
}
/** I1: confirmed invoices without a payment request, per store (E12 AC7) and per market (D-66). */
export async function openInvoices(tx: Tx) {
  const [s, d] = [supplierInvoice, installerDocument];
  const perStore = await tx
    .select({
      partnerId: s.partnerId,
      reference: s.reference,
      invoiceDate: s.invoiceDate,
      amount: s.amount,
      currency: s.currency,
    })
    .from(s)
    .where(and(isNull(s.archivedAt), isNotNull(s.confirmedAt), sql`${s.status} <> 'payment_requested'`));
  const perMarket = await tx
    .select({
      partnerId: d.partnerId,
      reference: d.reference,
      invoiceDate: d.documentDate,
      amount: d.amount,
      currency: d.currency,
    })
    .from(d)
    .where(
      and(
        eq(d.kind, 'invoice'),
        isNull(d.archivedAt),
        isNotNull(d.confirmedAt),
        sql`${d.status} <> 'payment_requested'`,
      ),
    );
  return [...perStore, ...perMarket];
}

// I2 (D-58): work billed outside the approved quote.
export { CHANGE_KINDS, CHANGE_PAYERS } from '@ocs/db';
export async function insertChange(tx: Tx, row: typeof installerChange.$inferInsert): Promise<void> {
  await tx.insert(installerChange).values(row);
}
export async function lockActiveChange(tx: Tx, id: string) {
  return (
    await tx
      .select()
      .from(installerChange)
      .where(and(eq(installerChange.id, id), isNull(installerChange.archivedAt)))
      .for('update')
  )[0];
}
export async function updateChange(
  tx: Tx,
  id: string,
  set: Partial<typeof installerChange.$inferInsert>,
): Promise<void> {
  await tx.update(installerChange).set(set).where(eq(installerChange.id, id));
}
export async function changesOfSite(tx: Tx, siteId: string) {
  return tx
    .select({ change: installerChange, installer: partner.realName })
    .from(installerChange)
    .innerJoin(partner, eq(partner.id, installerChange.partnerId))
    .where(and(eq(installerChange.siteId, siteId), isNull(installerChange.archivedAt)))
    .orderBy(desc(installerChange.createdAt));
}

// PC AC1: read as an installer; the function of the database picks the rows and the fields (0080).
export async function ownJobs(tx: Tx) {
  const { rows } = await tx.execute<{
    id: string;
    projectId: string;
    store: string;
    city: string;
    countryCode: string;
    scope: 'partial' | 'full';
    sensorCount: number;
    sowVersion: string | null;
    sowSentOn: string | null;
    scheduledOn: string | null;
    status: (typeof installerJob.$inferSelect)['status'];
  }>(sql`SELECT id, project_id AS "projectId", site_name AS store, city_name AS city, country_code AS "countryCode", scope,
           sensor_count AS "sensorCount", sow_version AS "sowVersion", sow_sent_on::text AS "sowSentOn",
           scheduled_on::text AS "scheduledOn", status
         FROM app.partner_jobs() ORDER BY scheduled_on NULLS LAST, project_id`);
  return rows;
}

export async function insertStorePage(tx: Tx, row: typeof installerPage.$inferInsert): Promise<void> {
  await tx.insert(installerPage).values(row);
}

/** The copy of a store's page its installer sees now. */
export async function shownStorePage(tx: Tx, siteId: string) {
  const { id, clientId, content, createdAt: at } = installerPage;
  return (
    await tx
      .select({ id, clientId, content, at })
      .from(installerPage)
      .where(and(eq(installerPage.siteId, siteId), isNull(installerPage.archivedAt)))
  )[0];
}

/** Ends that copy; its id, undefined when there was none. */
export async function archiveStorePage(tx: Tx, siteId: string, archivedAt: Date) {
  const ended = await tx
    .update(installerPage)
    .set({ archivedAt })
    .where(and(eq(installerPage.siteId, siteId), isNull(installerPage.archivedAt)))
    .returning({ id: installerPage.id });
  return ended[0]?.id;
}

/** The page of the store of one own job (app.partner_store_page, 0097). */
export async function ownStorePage(tx: Tx, jobId: string) {
  const { rows } = await tx.execute<{ content: typeof installerPage.$inferSelect.content; shownAt: string }>(
    sql`SELECT content, shown_at AS "shownAt" FROM app.partner_store_page(${jobId})`,
  );
  const [page] = rows;
  if (!page) return null;
  // The key of a question is ours; the installer needs its words.
  const facts = page.content.facts.map(({ label, answer }) => ({ label, answer }));
  return { ...page.content, facts, shownAt: new Date(page.shownAt).toISOString() };
}
export async function ownFirewall(tx: Tx, jobId: string) {
  const { rows } = await tx.execute<{ hosts: string[]; ip: string; ports: number[] }>(
    sql`SELECT hosts, ip, ports FROM app.partner_firewall(${jobId})`,
  );
  return rows;
}

/** The points of one own job (app.partner_points, 0081); `clientId` is for the audit only, never for the answer. */
export async function ownPoints(tx: Tx, jobId: string) {
  const { rows } = await tx.execute<{
    id: string;
    siteId: string;
    clientId: string;
    pointNo: number;
    model: string;
    location: string | null;
    zone: string | null;
  }>(sql`SELECT point_id AS id, site_id AS "siteId", client_id AS "clientId", point_no AS "pointNo", model, location, zone
         FROM app.partner_points() WHERE job_id = ${jobId} ORDER BY point_no`);
  return rows;
}

export async function insertReading(tx: Tx, row: typeof installerReading.$inferInsert): Promise<void> {
  await tx.insert(installerReading).values(row);
}

/** Newest first: the first one of a point counts. */
export function readingsOfJob(tx: Tx, jobId: string) {
  return tx
    .select()
    .from(installerReading)
    .where(eq(installerReading.jobId, jobId))
    .orderBy(desc(installerReading.createdAt), desc(installerReading.id));
}

/** The newest reading of each point of a store that nobody settled yet; an earlier one was replaced by it. */
export async function openReadingsOfSite(tx: Tx, siteId: string) {
  const newest = await tx
    .selectDistinctOn([installerReading.pointId])
    .from(installerReading)
    .where(eq(installerReading.siteId, siteId))
    .orderBy(installerReading.pointId, desc(installerReading.createdAt), desc(installerReading.id));
  return newest.filter((r) => r.outcome === null);
}

export async function lockReading(tx: Tx, id: string) {
  return (await tx.select().from(installerReading).where(eq(installerReading.id, id)).for('update'))[0];
}

export async function settleReading(
  tx: Tx,
  id: string,
  settled: { outcome: 'confirmed' | 'refused'; settledBy: string; settledAt: Date; settledReason?: string },
): Promise<void> {
  await tx.update(installerReading).set(settled).where(eq(installerReading.id, id));
}

export type CrewRow = typeof installerCrew.$inferSelect;

/** The client of an own job whose visit is ahead (app.partner_job_client, 0082); null for any other job. */
export async function ownJobClient(tx: Tx, jobId: string): Promise<string | null> {
  const { rows } = await tx.execute<{ id: string | null }>(
    sql`SELECT app.partner_job_client(${jobId}) AS id`,
  );
  return rows[0]?.id ?? null;
}

export async function insertCrew(tx: Tx, row: typeof installerCrew.$inferInsert): Promise<void> {
  await tx.insert(installerCrew).values(row);
}

/** Who comes to the stores of the market that asks (app.market_crews, 0098). */
export async function crewsOfMarket(tx: Tx) {
  const { rows } = await tx.execute<{ siteId: string; on: string; members: CrewRow['members'] }>(
    sql`SELECT site_id AS "siteId", to_char(visit_on, 'YYYY-MM-DD') AS "on", members FROM app.market_crews()`,
  );
  return rows;
}

export async function latestCrewOfJob(tx: Tx, jobId: string): Promise<CrewRow | undefined> {
  const rows = await tx
    .select()
    .from(installerCrew)
    .where(eq(installerCrew.jobId, jobId))
    .orderBy(desc(installerCrew.createdAt), desc(installerCrew.id))
    .limit(1);
  return rows[0];
}

/** Jobs that still bring people to the store (the same as app.market_crews and the cabinet). */
const COMING = ['approved', 'scheduled'] as const;
export const isComing = (status: string) => (COMING as readonly string[]).includes(status);

/** D-101: the confirmed people of the store's visit on this day; a job without a day yet counts too. */
export async function crewOfVisit(tx: Tx, siteId: string, on: string): Promise<CrewRow['members']> {
  const jobs = await tx
    .select({ id: installerJob.id, on: installerJob.scheduledOn })
    .from(installerJob)
    .where(
      and(
        eq(installerJob.siteId, siteId),
        isNull(installerJob.archivedAt),
        inArray(installerJob.status, [...COMING]),
      ),
    )
    .orderBy(asc(installerJob.createdAt));
  const members: CrewRow['members'] = [];
  for (const job of jobs.filter((j) => (j.on ?? on) === on)) {
    const crew = await latestCrewOfJob(tx, job.id);
    if (crew?.outcome === 'confirmed') members.push(...crew.members);
  }
  return members;
}

/** D-101: takes the passport numbers out of the lists of visits before this day (0100); how many lists had one. */
export async function eraseCrewPassports(tx: Tx, before: string): Promise<number> {
  const { rows } = await tx.execute<{ lists: number }>(
    sql`SELECT app.erase_crew_passports(${before}) AS lists`,
  );
  return rows[0]?.lists ?? 0;
}

export async function settleCrew(
  tx: Tx,
  id: string,
  settled: Pick<CrewRow, 'outcome' | 'settledBy' | 'settledAt' | 'settledReason'>,
): Promise<void> {
  await tx.update(installerCrew).set(settled).where(eq(installerCrew.id, id));
}

/** Where a file of an own job belongs (app.partner_job_place, 0083); undefined for any other job. */
export async function ownJobPlace(tx: Tx, jobId: string) {
  const { rows } = await tx.execute<{ siteId: string; clientId: string }>(
    sql`SELECT site_id AS "siteId", client_id AS "clientId" FROM app.partner_job_place(${jobId})`,
  );
  return rows[0];
}
