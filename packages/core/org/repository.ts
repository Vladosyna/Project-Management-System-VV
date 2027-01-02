// org repository — the only place in this module that touches tables.
import {
  and,
  asc,
  authUser,
  client,
  eq,
  isNotNull,
  isNull,
  partner,
  partnerAssignment,
  programme,
  site,
  sql,
  staffLeaver,
  systemAccess,
  type Tx,
} from '@ocs/db';

export type ClientRow = typeof client.$inferSelect;
export type SiteRow = typeof site.$inferSelect;

export async function insertClient(tx: Tx, row: typeof client.$inferInsert): Promise<void> {
  await tx.insert(client).values(row);
}

/** Any client with this short code, archived ones included — a short code is never reused. */
export async function findClientByShortCode(tx: Tx, shortCode: string): Promise<ClientRow | undefined> {
  return (await tx.select().from(client).where(eq(client.shortCode, shortCode)))[0];
}

/** Active clients the actor may see (RLS), by short code. */
export async function listActiveClients(tx: Tx): Promise<ClientRow[]> {
  return tx.select().from(client).where(isNull(client.archivedAt)).orderBy(asc(client.shortCode));
}

/** The active client, locked until the transaction ends so its sites are numbered one at a time. */
export async function lockActiveClient(tx: Tx, id: string): Promise<ClientRow | undefined> {
  return (
    await tx
      .select()
      .from(client)
      .where(and(eq(client.id, id), isNull(client.archivedAt)))
      .for('update')
  )[0];
}

/** D-106: a client, archived or not, locked until the transaction ends. */
export async function lockClient(tx: Tx, id: string): Promise<ClientRow | undefined> {
  return (await tx.select().from(client).where(eq(client.id, id)).for('update'))[0];
}
/** Clients in the archive, by short code. */
export async function listArchivedClients(tx: Tx): Promise<ClientRow[]> {
  return tx.select().from(client).where(isNotNull(client.archivedAt)).orderBy(asc(client.shortCode));
}
/** The stores that would come back with the client while another active store has their mall: Project IDs. */
export async function sitesOnTakenMalls(tx: Tx, c: ClientRow): Promise<string[]> {
  if (c.archivedAt === null) return [];
  const rows = await tx
    .select({ projectId: site.projectId })
    .from(site)
    .where(
      and(
        eq(site.clientId, c.id),
        eq(site.archivedAt, c.archivedAt),
        sql`EXISTS (SELECT 1 FROM site o WHERE o.platform_ref = ${site.platformRef} AND o.archived_at IS NULL)`,
      ),
    )
    .orderBy(asc(site.projectId));
  return rows.map((r) => r.projectId);
}
/** The client and its stores go at the same moment; that moment tells which stores come back with it. How many stores. */
export async function setClientArchived(tx: Tx, c: ClientRow, archivedAt: Date | null): Promise<number> {
  const mine = and(
    eq(site.clientId, c.id),
    c.archivedAt === null ? isNull(site.archivedAt) : eq(site.archivedAt, c.archivedAt),
  );
  const stores = await tx.update(site).set({ archivedAt }).where(mine).returning({ id: site.id });
  await tx.update(client).set({ archivedAt }).where(eq(client.id, c.id));
  return stores.length;
}

/** Highest running number used for this client and city, archived sites included (never reused). */
export async function maxRunningNo(tx: Tx, clientId: string, cityCode: string): Promise<number> {
  const rows = await tx
    .select({ max: sql<number | null>`max(${site.runningNo})` })
    .from(site)
    .where(and(eq(site.clientId, clientId), eq(site.cityCode, cityCode)));
  return rows[0]?.max ?? 0;
}

export async function insertSite(tx: Tx, row: typeof site.$inferInsert): Promise<void> {
  await tx.insert(site).values(row);
}

/** Active sites the actor may see (RLS), by Project ID; optionally one client's. */
export async function listActiveSites(tx: Tx, clientId?: string): Promise<SiteRow[]> {
  const active = isNull(site.archivedAt);
  return tx
    .select()
    .from(site)
    .where(clientId ? and(active, eq(site.clientId, clientId)) : active)
    .orderBy(asc(site.projectId));
}

/** The active site, locked until the transaction ends. */
export async function lockActiveSite(tx: Tx, id: string): Promise<SiteRow | undefined> {
  return (
    await tx
      .select()
      .from(site)
      .where(and(eq(site.id, id), isNull(site.archivedAt)))
      .for('update')
  )[0];
}

export async function setSiteStandard(tx: Tx, id: string, standard: SiteRow['standard']): Promise<void> {
  await tx.update(site).set({ standard }).where(eq(site.id, id));
}

export async function setSiteStatus(
  tx: Tx,
  id: string,
  values: Pick<SiteRow, 'status' | 'statusReason' | 'statusSince'>,
): Promise<void> {
  await tx.update(site).set(values).where(eq(site.id, id));
}

export async function findProgrammeByName(tx: Tx, clientId: string, name: string) {
  return (
    await tx
      .select({ id: programme.id })
      .from(programme)
      .where(and(eq(programme.clientId, clientId), eq(programme.name, name)))
  )[0];
}

/** The active programme if it belongs to this client. */
export async function findActiveProgrammeOf(tx: Tx, clientId: string, id: string) {
  return (
    await tx
      .select({ id: programme.id })
      .from(programme)
      .where(and(eq(programme.id, id), eq(programme.clientId, clientId), isNull(programme.archivedAt)))
  )[0];
}

export async function programmesOf(tx: Tx, clientId: string) {
  return tx
    .select({ id: programme.id, name: programme.name })
    .from(programme)
    .where(and(eq(programme.clientId, clientId), isNull(programme.archivedAt)))
    .orderBy(programme.name);
}

export async function insertProgramme(tx: Tx, row: typeof programme.$inferInsert): Promise<void> {
  await tx.insert(programme).values(row);
}

export async function insertPartner(tx: Tx, row: typeof partner.$inferInsert): Promise<void> {
  await tx.insert(partner).values(row);
}

/** Every installer's real name, archived ones too. */
export async function partnerNames(tx: Tx): Promise<string[]> {
  return (await tx.select({ name: partner.realName }).from(partner)).map((p) => p.name);
}

export async function findActivePartner(tx: Tx, id: string) {
  return (
    await tx
      .select({ id: partner.id })
      .from(partner)
      .where(and(eq(partner.id, id), isNull(partner.archivedAt)))
  )[0];
}

export async function partnerLanguages(tx: Tx, id: string) {
  const rows = await tx.select({ languages: partner.languages }).from(partner).where(eq(partner.id, id));
  return rows[0]?.languages ?? null;
}
export async function updatePartnerLanguages(tx: Tx, id: string, languages: string[]) {
  await tx.update(partner).set({ languages }).where(eq(partner.id, id));
}

export async function partnerWorkCountries(tx: Tx, id: string) {
  const rows = await tx.select({ countries: partner.workCountries }).from(partner).where(eq(partner.id, id));
  return rows[0]?.countries ?? null;
}
export async function updatePartnerWorkCountries(tx: Tx, id: string, workCountries: string[] | null) {
  await tx.update(partner).set({ workCountries }).where(eq(partner.id, id));
}

/** Every assignment of the client, archived ones included (letters are never reused). */
export async function clientAssignments(tx: Tx, clientId: string) {
  return tx
    .select({ partnerId: partnerAssignment.partnerId, letter: partnerAssignment.letter })
    .from(partnerAssignment)
    .where(eq(partnerAssignment.clientId, clientId));
}

export async function insertAssignment(tx: Tx, row: typeof partnerAssignment.$inferInsert): Promise<void> {
  await tx.insert(partnerAssignment).values(row);
}

/** Client-facing: letters only. Deliberately never joins `partner`, so no real name can come back. */
export async function activeLetters(tx: Tx, clientId: string) {
  return tx
    .select({ letter: partnerAssignment.letter })
    .from(partnerAssignment)
    .where(and(eq(partnerAssignment.clientId, clientId), isNull(partnerAssignment.archivedAt)))
    .orderBy(asc(partnerAssignment.letter));
}

/** Staff-only: partners with real names and their active client letters. */
export async function partnersWithLetters(tx: Tx) {
  return tx
    .select({
      id: partner.id,
      realName: partner.realName,
      countryCode: partner.countryCode,
      languages: partner.languages,
      workCountries: partner.workCountries,
      clientId: partnerAssignment.clientId,
      letter: partnerAssignment.letter,
    })
    .from(partner)
    .leftJoin(
      partnerAssignment,
      and(eq(partnerAssignment.partnerId, partner.id), isNull(partnerAssignment.archivedAt)),
    )
    .where(isNull(partner.archivedAt))
    .orderBy(asc(partner.realName), asc(partnerAssignment.letter));
}

/** E4: the mall on the device platform and the offline alerts checkbox. */
export async function setSiteDevicePlatform(
  tx: Tx,
  id: string,
  values: { platformRef: string | null; deviceAlertsEnabled: boolean; platformStatus?: null },
): Promise<void> {
  await tx.update(site).set(values).where(eq(site.id, id));
}

/** The other active project already linked to this mall, if any. */
export async function siteLinkedTo(tx: Tx, platformRef: string, exceptId: string) {
  return (
    await tx
      .select({ projectId: site.projectId })
      .from(site)
      .where(and(eq(site.platformRef, platformRef), isNull(site.archivedAt), sql`${site.id} <> ${exceptId}`))
  )[0];
}

/** D-45: DPIA and LPA per store or once per country. */
export async function setClientComplianceScope(tx: Tx, id: string, scope: ClientRow['complianceScope']) {
  await tx.update(client).set({ complianceScope: scope }).where(eq(client.id, id));
}

/** D-98: whether the client approves every calibration first. */
export async function setClientCalibrationApproval(tx: Tx, id: string, required: boolean) {
  await tx.update(client).set({ calibrationApproval: required }).where(eq(client.id, id));
}

/** I6: an active staff member, not flagged as leaver. */
export async function activeStaffMember(tx: Tx, id: string) {
  return (
    await tx
      .select({ id: authUser.id })
      .from(authUser)
      .leftJoin(staffLeaver, and(eq(staffLeaver.userId, authUser.id), isNull(staffLeaver.withdrawnAt)))
      .where(
        and(
          eq(authUser.id, id),
          eq(authUser.kind, 'staff'),
          isNull(authUser.archivedAt),
          isNull(staffLeaver.userId),
        ),
      )
  )[0];
}
const inForce = and(isNull(systemAccess.revokedOn), isNull(systemAccess.archivedAt));
export async function heldAccess(
  tx: Tx,
  key: {
    readonly clientId: string;
    readonly system: string;
    readonly role: string;
    readonly holderId: string;
  },
) {
  return (
    await tx
      .select({ id: systemAccess.id })
      .from(systemAccess)
      .where(
        and(
          eq(systemAccess.clientId, key.clientId),
          eq(systemAccess.holderId, key.holderId),
          sql`lower(${systemAccess.system}) = lower(${key.system})`,
          sql`lower(${systemAccess.role}) = lower(${key.role})`,
          inForce,
        ),
      )
  )[0];
}
export async function insertSystemAccess(tx: Tx, row: typeof systemAccess.$inferInsert) {
  await tx.insert(systemAccess).values(row);
}
export async function lockSystemAccess(tx: Tx, id: string) {
  return (
    await tx
      .select()
      .from(systemAccess)
      .where(and(eq(systemAccess.id, id), isNull(systemAccess.archivedAt)))
      .for('update')
  )[0];
}
export async function updateSystemAccess(
  tx: Tx,
  id: string,
  set: Partial<Pick<typeof systemAccess.$inferInsert, 'expiresOn' | 'revokedOn'>>,
) {
  await tx.update(systemAccess).set(set).where(eq(systemAccess.id, id));
}
/** I6: every role recorded, with its client and holder; `holderLeft`: flagged as leaver or the account is archived. */
export async function listSystemAccess(tx: Tx, clientId?: string) {
  return tx
    .select({
      id: systemAccess.id,
      clientId: systemAccess.clientId,
      clientCode: client.shortCode,
      system: systemAccess.system,
      role: systemAccess.role,
      holderId: systemAccess.holderId,
      holder: authUser.name,
      holderLeft: sql<boolean>`(${authUser.id} is null or ${authUser.archivedAt} is not null or ${staffLeaver.userId} is not null)`,
      grantedOn: systemAccess.grantedOn,
      expiresOn: systemAccess.expiresOn,
      revokedOn: systemAccess.revokedOn,
      note: systemAccess.note,
      recordedBy: systemAccess.recordedBy,
    })
    .from(systemAccess)
    .innerJoin(client, eq(client.id, systemAccess.clientId))
    .leftJoin(authUser, eq(authUser.id, systemAccess.holderId))
    .leftJoin(
      staffLeaver,
      and(eq(staffLeaver.userId, systemAccess.holderId), isNull(staffLeaver.withdrawnAt)),
    )
    .where(and(isNull(systemAccess.archivedAt), clientId ? eq(systemAccess.clientId, clientId) : undefined));
}
