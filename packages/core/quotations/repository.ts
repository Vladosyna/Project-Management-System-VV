// quotations repository — the only place in this module that touches tables.
import {
  and,
  clientQuotation,
  clientQuotationSite,
  clientQuoteConfig,
  commercialRecord,
  commercialRecordSite,
  eq,
  inArray,
  isNotNull,
  isNull,
  notInArray,
  sensorPrice,
  site,
  siteProposal,
  siteInstallationPoint,
  sitePricing,
  sql,
  type Tx,
} from '@ocs/db';

export async function archiveActiveConfig(tx: Tx, clientId: string, countryCode: string, at: Date) {
  await tx
    .update(clientQuoteConfig)
    .set({ archivedAt: at })
    .where(
      and(
        eq(clientQuoteConfig.clientId, clientId),
        eq(clientQuoteConfig.countryCode, countryCode),
        isNull(clientQuoteConfig.archivedAt),
      ),
    );
}
export async function insertConfig(tx: Tx, row: typeof clientQuoteConfig.$inferInsert) {
  await tx.insert(clientQuoteConfig).values(row);
}
export async function activeConfig(tx: Tx, clientId: string, countryCode: string) {
  return (
    await tx
      .select()
      .from(clientQuoteConfig)
      .where(
        and(
          eq(clientQuoteConfig.clientId, clientId),
          eq(clientQuoteConfig.countryCode, countryCode),
          isNull(clientQuoteConfig.archivedAt),
        ),
      )
  )[0];
}
export async function archiveActivePrice(
  tx: Tx,
  clientId: string,
  model: string,
  currency: string,
  at: Date,
) {
  await tx
    .update(sensorPrice)
    .set({ archivedAt: at })
    .where(
      and(
        eq(sensorPrice.clientId, clientId),
        eq(sensorPrice.model, model),
        eq(sensorPrice.currency, currency),
        isNull(sensorPrice.archivedAt),
      ),
    );
}
export async function insertPrice(tx: Tx, row: typeof sensorPrice.$inferInsert) {
  await tx.insert(sensorPrice).values(row);
}
export async function activePrice(tx: Tx, clientId: string, model: string, currency: string) {
  return (
    await tx
      .select()
      .from(sensorPrice)
      .where(
        and(
          eq(sensorPrice.clientId, clientId),
          eq(sensorPrice.model, model),
          eq(sensorPrice.currency, currency),
          isNull(sensorPrice.archivedAt),
        ),
      )
  )[0];
}
/** The active sites among ids, with client and country, to check they belong to the quotation's client and country. */
export async function sitesOf(tx: Tx, ids: readonly string[]) {
  return tx
    .select({
      id: site.id,
      clientId: site.clientId,
      countryCode: site.countryCode,
      projectId: site.projectId,
    })
    .from(site)
    .where(and(inArray(site.id, [...ids]), isNull(site.archivedAt)));
}
/** Quotations already numbered with this prefix (for the running number of the day). */
export async function countNumbered(tx: Tx, prefix: string) {
  const rows = await tx
    .select({ n: sql<number>`count(*)::int` })
    .from(clientQuotation)
    .where(sql`${clientQuotation.number} LIKE ${`${prefix}%`}`);
  return rows[0]?.n ?? 0;
}
export async function insertQuotation(
  tx: Tx,
  row: typeof clientQuotation.$inferInsert,
  stores: (typeof clientQuotationSite.$inferInsert)[],
) {
  await tx.insert(clientQuotation).values(row);
  if (stores.length > 0) await tx.insert(clientQuotationSite).values(stores);
}
/** D-43: the items (model × count) of each store's active proposal. */
export async function proposalsOfSites(tx: Tx, siteIds: readonly string[]) {
  return tx
    .select({ siteId: siteProposal.siteId, items: siteProposal.items })
    .from(siteProposal)
    .where(and(inArray(siteProposal.siteId, [...siteIds]), isNull(siteProposal.archivedAt)));
}
/** Active net prices of these models for the client in one currency. */
export async function pricesOf(tx: Tx, clientId: string, models: readonly string[], currency: string) {
  return tx
    .select({ model: sensorPrice.model, unitPrice: sensorPrice.unitPrice })
    .from(sensorPrice)
    .where(
      and(
        eq(sensorPrice.clientId, clientId),
        inArray(sensorPrice.model, [...models]),
        eq(sensorPrice.currency, currency),
        isNull(sensorPrice.archivedAt),
      ),
    );
}

/** E15: active quotations with the settings they were drafted with (also when replaced since), newest first. */
export async function quotationRows(tx: Tx, by: { readonly id?: string; readonly clientId?: string }) {
  return tx
    .select({ quotation: clientQuotation, config: clientQuoteConfig })
    .from(clientQuotation)
    .innerJoin(clientQuoteConfig, eq(clientQuoteConfig.id, clientQuotation.configId))
    .where(
      and(
        isNull(clientQuotation.archivedAt),
        // D-106: not those of a client in the archive.
        sql`NOT EXISTS (SELECT 1 FROM client gone WHERE gone.id = ${clientQuotation.clientId} AND gone.archived_at IS NOT NULL)`,
        by.id === undefined ? undefined : eq(clientQuotation.id, by.id),
        by.clientId === undefined ? undefined : eq(clientQuotation.clientId, by.clientId),
      ),
    )
    .orderBy(sql`${clientQuotation.issueDate} DESC, ${clientQuotation.number} DESC`);
}

export async function storesOfQuotations(tx: Tx, ids: readonly string[]) {
  if (ids.length === 0) return [];
  return tx
    .select({
      quotationId: clientQuotationSite.quotationId,
      siteId: site.id,
      projectId: site.projectId,
      name: site.name,
      cityName: site.cityName,
    })
    .from(clientQuotationSite)
    .innerJoin(site, eq(site.id, clientQuotationSite.siteId))
    .where(inArray(clientQuotationSite.quotationId, [...ids]))
    .orderBy(site.projectId);
}

/** E15 AC4: the active quotation, locked for marking it sent. */
export async function lockQuotation(tx: Tx, id: string) {
  return (
    await tx
      .select()
      .from(clientQuotation)
      .where(and(eq(clientQuotation.id, id), isNull(clientQuotation.archivedAt)))
      .for('update')
  )[0];
}

export async function markQuotationSent(tx: Tx, id: string, by: string, at: Date) {
  await tx
    .update(clientQuotation)
    .set({ status: 'sent', sentBy: by, sentAt: at })
    .where(eq(clientQuotation.id, id));
}

export async function archiveQuotationRow(tx: Tx, id: string, at: Date) {
  await tx.update(clientQuotation).set({ archivedAt: at }).where(eq(clientQuotation.id, id));
}

/** E15 AC1: a client's active settings per country and active model prices (the settings screen, the draft). */
export async function activeSettingsOf(tx: Tx, clientId: string) {
  const configs = await tx
    .select()
    .from(clientQuoteConfig)
    .where(and(eq(clientQuoteConfig.clientId, clientId), isNull(clientQuoteConfig.archivedAt)))
    .orderBy(clientQuoteConfig.countryCode);
  const prices = await tx
    .select()
    .from(sensorPrice)
    .where(and(eq(sensorPrice.clientId, clientId), isNull(sensorPrice.archivedAt)))
    .orderBy(sensorPrice.model, sensorPrice.currency);
  return { configs, prices };
}
/** P1 (D-43): the store's active proposal, locked until the transaction ends. */
export async function lockProposalStore(tx: Tx, id: string) {
  return (
    await tx
      .select({ id: site.id, clientId: site.clientId })
      .from(site)
      .where(and(eq(site.id, id), isNull(site.archivedAt)))
      .for('update')
  )[0];
}

const activeProposalPointFilter = (proposalId: string) =>
  and(eq(siteInstallationPoint.proposalId, proposalId), isNull(siteInstallationPoint.archivedAt));

export function proposalPoints(tx: Tx, proposalId: string) {
  return tx
    .select({ pointNo: siteInstallationPoint.pointNo, model: siteInstallationPoint.model })
    .from(siteInstallationPoint)
    .where(activeProposalPointFilter(proposalId))
    .orderBy(siteInstallationPoint.pointNo);
}

/** The point id also identifies its installation movements. Keep it through proposal revisions. */
export async function moveProposalPoints(tx: Tx, previousId: string, proposalId: string, revision: string) {
  await tx
    .update(siteInstallationPoint)
    .set({ proposalId, revision })
    .where(activeProposalPointFilter(previousId));
}

export async function lockActiveProposal(tx: Tx, siteId: string) {
  return (
    await tx
      .select()
      .from(siteProposal)
      .where(and(eq(siteProposal.siteId, siteId), isNull(siteProposal.archivedAt)))
      .for('update')
  )[0];
}
export async function archiveProposal(tx: Tx, id: string, at: Date) {
  await tx.update(siteProposal).set({ archivedAt: at }).where(eq(siteProposal.id, id));
}
/** False when another active version was saved at the same moment (unique index site_proposal_active). */
export async function insertProposal(tx: Tx, row: typeof siteProposal.$inferInsert) {
  return (
    (
      await tx
        .insert(siteProposal)
        .values(row)
        .onConflictDoNothing({ target: siteProposal.siteId, where: isNull(siteProposal.archivedAt) })
        .returning({ id: siteProposal.id })
    ).length > 0
  );
}
/** P1 (D-43): every version of the store's proposal, newest first. */
export async function proposalVersions(tx: Tx, siteId: string) {
  return tx
    .select()
    .from(siteProposal)
    .where(eq(siteProposal.siteId, siteId))
    .orderBy(sql`${siteProposal.version} DESC`);
}

/** D-62: the sent, active client quotations covering these stores, with each store's scope on it. */
export async function sentQuotationsOfSites(tx: Tx, siteIds: readonly string[]) {
  if (siteIds.length === 0) return [];
  return tx
    .select({
      siteId: clientQuotationSite.siteId,
      scope: clientQuotationSite.scope,
      quotationId: clientQuotation.id,
      number: clientQuotation.number,
      part: clientQuotation.part,
      currency: clientQuotation.currency,
      total: clientQuotation.total,
      issueDate: clientQuotation.issueDate,
    })
    .from(clientQuotationSite)
    .innerJoin(clientQuotation, eq(clientQuotation.id, clientQuotationSite.quotationId))
    .where(
      and(
        inArray(clientQuotationSite.siteId, [...siteIds]),
        isNull(clientQuotation.archivedAt),
        eq(clientQuotation.status, 'sent'),
      ),
    )
    .orderBy(clientQuotation.sentAt);
}

/**
 * D-68: the confirmed quotations issued outside OCS (commercial records) covering these stores, their own or linked.
 * Read only — the records belong to commercial, which imports this module.
 */
export async function recordedQuotesOfSites(tx: Tx, siteIds: readonly string[]) {
  if (siteIds.length === 0) return [];
  const columns = {
    quotationId: commercialRecord.id,
    number: commercialRecord.reference,
    part: commercialRecord.part,
    currency: commercialRecord.currency,
    total: commercialRecord.amount,
    issueDate: commercialRecord.recordDate,
  };
  const active = and(
    eq(commercialRecord.kind, 'client_quote'),
    isNull(commercialRecord.archivedAt),
    isNotNull(commercialRecord.confirmedAt),
  );
  const own = await tx
    .select({ siteId: commercialRecord.siteId, ...columns })
    .from(commercialRecord)
    .where(and(active, inArray(commercialRecord.siteId, [...siteIds])));
  const linked = await tx
    .select({ siteId: commercialRecordSite.siteId, ...columns })
    .from(commercialRecordSite)
    .innerJoin(commercialRecord, eq(commercialRecord.id, commercialRecordSite.recordId))
    .where(
      and(
        active,
        isNull(commercialRecordSite.archivedAt),
        inArray(commercialRecordSite.siteId, [...siteIds]),
      ),
    );
  return [...own, ...linked].map((r) => ({
    ...r,
    number: r.number ?? '',
    currency: r.currency ?? '',
    total: r.total ?? '0',
    scope: null,
  }));
}

/** Which of these quotations (drafted here or recorded, D-68) also cover a store outside `siteIds`. */
export async function quotationsBeyond(tx: Tx, ids: readonly string[], siteIds: readonly string[]) {
  if (ids.length === 0) return new Set<string>();
  const outside = [
    ...(await tx
      .select({ id: clientQuotationSite.quotationId })
      .from(clientQuotationSite)
      .where(
        and(
          inArray(clientQuotationSite.quotationId, [...ids]),
          notInArray(clientQuotationSite.siteId, [...siteIds]),
        ),
      )),
    ...(await tx
      .select({ id: commercialRecord.id })
      .from(commercialRecord)
      .where(and(inArray(commercialRecord.id, [...ids]), notInArray(commercialRecord.siteId, [...siteIds])))),
    ...(await tx
      .select({ id: commercialRecordSite.recordId })
      .from(commercialRecordSite)
      .where(
        and(
          inArray(commercialRecordSite.recordId, [...ids]),
          isNull(commercialRecordSite.archivedAt),
          notInArray(commercialRecordSite.siteId, [...siteIds]),
        ),
      )),
  ];
  return new Set(outside.map((r) => r.id));
}

/** D-63: the active own pricing of these stores. */
export async function activePricingOf(tx: Tx, siteIds: readonly string[]) {
  if (siteIds.length === 0) return [];
  return tx
    .select()
    .from(sitePricing)
    .where(and(inArray(sitePricing.siteId, [...siteIds]), isNull(sitePricing.archivedAt)));
}
/** D-63: a store's active pricing, locked for replacement. */
export async function lockActivePricing(tx: Tx, siteId: string) {
  return (
    await tx
      .select()
      .from(sitePricing)
      .where(and(eq(sitePricing.siteId, siteId), isNull(sitePricing.archivedAt)))
      .for('update')
  )[0];
}
export async function archivePricing(tx: Tx, id: string, at: Date) {
  await tx.update(sitePricing).set({ archivedAt: at }).where(eq(sitePricing.id, id));
}
export async function insertPricing(tx: Tx, row: typeof sitePricing.$inferInsert) {
  await tx.insert(sitePricing).values(row);
}
