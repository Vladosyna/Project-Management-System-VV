// devices repository — the only place in this module that touches tables.
import {
  ACCURACY_METRICS,
  accuracyPointOut,
  accuracyTest,
  accuracyThreshold,
  and,
  authUser,
  capability,
  client,
  clientNetwork,
  desc,
  device,
  deviceChannel,
  DEVICE_RECORD_KINDS,
  deviceRecord,
  eq,
  firmwareIssue,
  inArray,
  isNotNull,
  isNull,
  liveChange,
  type NETWORK_PLATFORMS,
  networkEndpoint,
  site,
  siteInstallationPoint,
  sql,
  storedFile,
  supportCase,
  zone,
  type Tx,
} from '@ocs/db';

/** The device life cycle, re-exported so commands validate against the schema's own list. */
export { DEVICE_STATUSES } from '@ocs/db';
export { ACCURACY_METRICS, DEVICE_RECORD_KINDS };
export { CHANGE_OUTCOMES, LIVE_CHANGE_KINDS, NOTICE_KINDS } from '@ocs/db';
export { CAPABILITY_STATUSES } from '@ocs/db';
export { NETWORK_PLATFORMS, NETWORK_PURPOSES } from '@ocs/db';
export type { Tx };
export type LiveChange = typeof liveChange.$inferSelect;

/** The project a device is registered on: active, visible to the actor (RLS). Read only — sites belong to org. */
export async function findActiveSite(tx: Tx, id: string) {
  return (
    await tx
      .select({ id: site.id, clientId: site.clientId, projectId: site.projectId })
      .from(site)
      .where(and(eq(site.id, id), isNull(site.archivedAt)))
  )[0];
}

/** Each store's linked cameras, lost ones left out, and how many of them the list says are up; none = not in the map. */
export async function linkedCameras(tx: Tx, siteIds: readonly string[]) {
  if (siteIds.length === 0) return new Map<string, { linked: number; up: number }>();
  const rows = await tx
    .select({
      siteId: device.siteId,
      linked: sql<number>`count(*)::int`,
      up: sql<number>`(count(*) FILTER (WHERE ${device.status} NOT IN ('planned', 'shipped', 'received')))::int`,
    })
    .from(device)
    .where(
      and(inArray(device.siteId, [...siteIds]), isNull(device.archivedAt), sql`${device.status} <> 'lost'`),
    )
    .groupBy(device.siteId);
  return new Map(rows.map(({ siteId, ...cameras }) => [siteId, cameras]));
}

/** Active devices with this SN (any case), with the Project ID they sit on (R6). */
export async function activeDevicesWithSn(tx: Tx, sn: string) {
  return tx
    .select({
      id: device.id,
      siteId: device.siteId,
      clientId: device.clientId,
      sn: device.sn,
      registeredAt: device.registeredAt,
      projectId: site.projectId,
    })
    .from(device)
    .innerJoin(site, eq(site.id, device.siteId))
    .where(and(isNull(device.archivedAt), sql`upper(${device.sn}) = upper(${sn})`));
}

export async function insertDevice(tx: Tx, row: typeof device.$inferInsert): Promise<void> {
  await tx.insert(device).values(row);
}

export { DEVICE_PLATFORM_STATUSES } from '@ocs/db';

/** A project with its mall on the device platform (07-integrations: site = mall). */
export const PLATFORM_STORE_STATUSES = ['open', 'closed', 'pending'] as const;
export type PlatformStoreStatus = (typeof PLATFORM_STORE_STATUSES)[number];
export async function findPlatformSite(tx: Tx, id: string) {
  return (
    await tx
      .select({ id: site.id, clientId: site.clientId, platformRef: site.platformRef })
      .from(site)
      .where(and(eq(site.id, id), isNull(site.archivedAt)))
  )[0];
}

export async function activeZonesOf(tx: Tx, siteId: string) {
  return tx
    .select({
      id: zone.id,
      platformRef: zone.platformRef,
      kind: zone.kind,
      name: zone.name,
      entrance: zone.entrance,
    })
    .from(zone)
    .where(and(eq(zone.siteId, siteId), isNull(zone.archivedAt)));
}

export async function insertZones(tx: Tx, rows: (typeof zone.$inferInsert)[]): Promise<void> {
  if (rows.length > 0) await tx.insert(zone).values(rows);
}

export async function updateZone(
  tx: Tx,
  id: string,
  values: Pick<typeof zone.$inferInsert, 'kind' | 'name' | 'entrance' | 'platformRef'>,
): Promise<void> {
  await tx.update(zone).set(values).where(eq(zone.id, id));
}

/** D-82: the numbers of the active installation points in a zone. */
export async function pointsInZone(tx: Tx, zoneId: string): Promise<number[]> {
  const rows = await tx
    .select({ no: siteInstallationPoint.pointNo })
    .from(siteInstallationPoint)
    .where(and(eq(siteInstallationPoint.zoneId, zoneId), isNull(siteInstallationPoint.archivedAt)))
    .orderBy(siteInstallationPoint.pointNo);
  return rows.map((r) => r.no);
}

/** Archive, never delete (SOP-DEL-02). */
export async function archiveZones(tx: Tx, ids: string[], at: Date): Promise<void> {
  if (ids.length > 0) await tx.update(zone).set({ archivedAt: at }).where(inArray(zone.id, ids));
}

/** Active devices, on any project, whose SN (any case) is one of these — with the Project ID they sit on. */
export async function activeDevicesBySn(tx: Tx, sns: string[]) {
  if (sns.length === 0) return [];
  const upper = sns.map((sn) => sn.toUpperCase());
  return tx
    .select({
      id: device.id,
      siteId: device.siteId,
      sn: device.sn,
      mac: device.mac,
      ip: device.ip,
      platformStatus: device.platformStatus,
      offlineSince: device.offlineSince,
      registeredAt: device.registeredAt,
      projectId: site.projectId,
    })
    .from(device)
    .innerJoin(site, eq(site.id, device.siteId))
    .where(and(isNull(device.archivedAt), inArray(sql`upper(${device.sn})`, upper)));
}

export async function updateDeviceFromPlatform(
  tx: Tx,
  id: string,
  values: Pick<typeof device.$inferInsert, 'mac' | 'ip' | 'platformStatus' | 'offlineSince' | 'syncedAt'>,
): Promise<void> {
  await tx.update(device).set(values).where(eq(device.id, id));
}

export async function insertDevices(tx: Tx, rows: (typeof device.$inferInsert)[]): Promise<void> {
  if (rows.length > 0) await tx.insert(device).values(rows);
}

/** Active devices offline since before `cutoff` on active projects, with the project's PM, engineer and alerts switch (R15). */
export async function offlineDevicesSince(tx: Tx, cutoff: Date) {
  return tx
    .select({
      deviceId: device.id,
      sn: device.sn,
      platformStatus: device.platformStatus,
      offlineSince: device.offlineSince,
      siteId: site.id,
      clientId: site.clientId,
      projectId: site.projectId,
      pmId: site.pmId,
      engineerId: site.engineerId,
      alertsEnabled: site.deviceAlertsEnabled,
    })
    .from(device)
    .innerJoin(site, eq(site.id, device.siteId))
    .where(
      and(
        isNull(device.archivedAt),
        isNull(site.archivedAt),
        eq(device.platformStatus, 'offline'),
        sql`${device.offlineSince} < ${cutoff}`,
      ),
    )
    .orderBy(device.offlineSince);
}

/** The active devices of the open stores, with what the last reading said (D-98). */
export async function devicesOfOpenSites(tx: Tx) {
  return tx
    .select({
      siteId: site.id,
      projectId: site.projectId,
      platformStatus: device.platformStatus,
      offlineSince: device.offlineSince,
      syncedAt: device.syncedAt,
      registeredAt: device.registeredAt,
    })
    .from(device)
    .innerJoin(site, eq(site.id, device.siteId))
    .where(and(isNull(device.archivedAt), isNull(site.archivedAt), eq(site.status, 'open')))
    .orderBy(site.projectId);
}

/** Reconciliation: active devices registered in OCS on this project whose SN the platform did not list. */
export async function registeredNotListed(tx: Tx, siteId: string, sns: string[]) {
  const upper = sns.map((sn) => sn.toUpperCase());
  const rows = await tx
    .select({ sn: device.sn })
    .from(device)
    .where(
      and(
        eq(device.siteId, siteId),
        isNull(device.archivedAt),
        isNotNull(device.registeredAt),
        upper.length > 0
          ? sql`upper(${device.sn}) NOT IN (${sql.join(
              upper.map((u) => sql`${u}`),
              sql`, `,
            )})`
          : undefined,
      ),
    )
    .orderBy(device.sn);
  return rows.map((r) => r.sn);
}

/** A device the platform brought in, now registered in OCS by SN: the registration confirms it. */
export async function confirmDevice(
  tx: Tx,
  id: string,
  values: Partial<typeof device.$inferInsert> & { registeredAt: Date },
): Promise<void> {
  await tx.update(device).set(values).where(eq(device.id, id));
}

/** Active projects linked to a mall on the device platform (07-integrations: site = mall). */
/** R58: what the platform says of the store at this reading. */
export async function setPlatformStatus(tx: Tx, siteId: string, platformStatus: PlatformStoreStatus | null) {
  await tx.update(site).set({ platformStatus }).where(eq(site.id, siteId));
}
/** The stores with a camera the platform lists and has not disabled. */
export async function sitesWithCamerasUp(tx: Tx, siteIds: readonly string[]) {
  if (siteIds.length === 0) return new Set<string>();
  const rows = await tx
    .selectDistinct({ siteId: device.siteId })
    .from(device)
    .where(
      and(
        inArray(device.siteId, [...siteIds]),
        isNull(device.archivedAt),
        isNotNull(device.platformStatus),
        sql`${device.platformStatus} <> 'disabled'`,
      ),
    );
  return new Set(rows.map((r) => r.siteId));
}
export async function platformLinkedSites(tx: Tx) {
  return tx
    .select({
      siteId: site.id,
      projectId: site.projectId,
      platformRef: site.platformRef,
      alertsEnabled: site.deviceAlertsEnabled,
      status: site.status,
      engineerId: site.engineerId,
    })
    .from(site)
    .where(and(isNull(site.archivedAt), isNotNull(site.platformRef)))
    .orderBy(site.projectId);
}

/** Stores not linked to a mall yet (active, not closed), and the linked ones with their mall, for the daily match. */
export async function mallMatchInput(tx: Tx) {
  const rows = await tx
    .select({
      siteId: site.id,
      projectId: site.projectId,
      clientId: site.clientId,
      name: site.name,
      platformRef: site.platformRef,
      status: site.status,
    })
    .from(site)
    .where(isNull(site.archivedAt))
    .orderBy(site.projectId);
  return {
    unlinked: rows
      .filter((r) => r.platformRef === null && r.status !== 'closed')
      .map(({ siteId, projectId, clientId, name }) => ({ siteId, projectId, clientId, name })),
    linked: rows.flatMap((r) =>
      r.platformRef === null ? [] : [{ siteId: r.siteId, clientId: r.clientId, platformRef: r.platformRef }],
    ),
  };
}

/** Active gates of a project by platform ref (channel binding). */
export async function activeGatesOf(tx: Tx, siteId: string): Promise<Map<string, string>> {
  const rows = await tx
    .select({ id: zone.id, ref: zone.platformRef })
    .from(zone)
    .where(and(eq(zone.siteId, siteId), eq(zone.kind, 'gate'), isNull(zone.archivedAt)));
  return new Map(rows.flatMap((r) => (r.ref === null ? [] : [[r.ref, r.id] as const])));
}

/** Insert or re-bind channels in place (never deleted). */
export async function upsertChannels(tx: Tx, rows: (typeof deviceChannel.$inferInsert)[]): Promise<void> {
  if (rows.length === 0) return;
  await tx
    .insert(deviceChannel)
    .values(rows)
    .onConflictDoUpdate({
      target: [deviceChannel.deviceId, deviceChannel.channelNo],
      set: { zoneId: sql`excluded.zone_id` },
    });
}

/** Channels of these devices that the platform no longer lists keep their row, unbound. */
export async function unbindChannelsNotIn(
  tx: Tx,
  devices: { deviceId: string; nos: number[] }[],
): Promise<void> {
  for (const d of devices) {
    await tx
      .update(deviceChannel)
      .set({ zoneId: null })
      .where(
        and(
          eq(deviceChannel.deviceId, d.deviceId),
          isNotNull(deviceChannel.zoneId),
          d.nos.length > 0
            ? sql`${deviceChannel.channelNo} NOT IN (${sql.join(
                d.nos.map((n) => sql`${n}`),
                sql`, `,
              )})`
            : undefined,
        ),
      );
  }
}

/** A project's active devices with the gate each channel counts (site page, Devices tab). */
export async function siteDevicesWithGates(tx: Tx, siteId: string) {
  const devices = await tx
    .select({
      id: device.id,
      sn: device.sn,
      model: device.model,
      mac: device.mac,
      ip: device.ip,
      switchName: device.switchName,
      switchPort: device.switchPort,
      firmware: device.firmware,
      algorithmVersion: device.algorithmVersion,
      status: device.status,
      platformStatus: device.platformStatus,
      offlineSince: device.offlineSince,
      syncedAt: device.syncedAt,
      registeredAt: device.registeredAt,
    })
    .from(device)
    .where(and(eq(device.siteId, siteId), isNull(device.archivedAt)))
    .orderBy(device.sn);
  const channels = await tx
    .select({ deviceId: deviceChannel.deviceId, channelNo: deviceChannel.channelNo, gate: zone.name })
    .from(deviceChannel)
    .leftJoin(zone, eq(zone.id, deviceChannel.zoneId))
    .where(eq(deviceChannel.siteId, siteId))
    .orderBy(deviceChannel.channelNo);
  return { devices, channels };
}

/** Active devices of this project among these ids. */
export async function activeDevicesOfSite(tx: Tx, siteId: string, ids: string[]) {
  if (ids.length === 0) return [];
  return tx
    .select({
      id: device.id,
      clientId: device.clientId,
      firmware: device.firmware,
      algorithmVersion: device.algorithmVersion,
    })
    .from(device)
    .where(and(eq(device.siteId, siteId), isNull(device.archivedAt), inArray(device.id, ids)));
}

export async function setDeviceVersions(
  tx: Tx,
  ids: string[],
  values: { firmware?: string; algorithmVersion?: string },
): Promise<void> {
  await tx.update(device).set(values).where(inArray(device.id, ids));
}

export async function insertFirmwareIssue(tx: Tx, row: typeof firmwareIssue.$inferInsert): Promise<void> {
  await tx.insert(firmwareIssue).values(row);
}

/** Active known problems, for matching devices by model (any case) and firmware. */
export async function activeFirmwareIssues(tx: Tx) {
  return tx
    .select({
      id: firmwareIssue.id,
      model: firmwareIssue.model,
      firmware: firmwareIssue.firmware,
      snPrefix: firmwareIssue.snPrefix,
      summary: firmwareIssue.summary,
      severity: firmwareIssue.severity,
      source: firmwareIssue.source,
    })
    .from(firmwareIssue)
    .where(isNull(firmwareIssue.archivedAt));
}

/** Top-bar search (Vlad, 22 Dec): active devices whose SN or MAC contains the text, any case; RLS limits the rows. */
export async function searchDevices(tx: Tx, text: string) {
  const like = `%${text.replace(/[\\%_]/g, '\\$&')}%`;
  const rows = await tx
    .select({ id: device.id, siteId: device.siteId, sn: device.sn, mac: device.mac })
    .from(device)
    .where(and(isNull(device.archivedAt), sql`(${device.sn} ilike ${like} or ${device.mac} ilike ${like})`))
    .limit(10);
  return rows.map((r) => ({
    kind: 'device',
    siteId: r.siteId,
    label: [r.sn, r.mac].filter(Boolean).join(' · '),
  }));
}

/** I8: the client, and a case of this store — read only, they belong to org and cases. */
export async function activeClient(tx: Tx, id: string) {
  const active = and(eq(client.id, id), isNull(client.archivedAt));
  return (await tx.select({ id: client.id }).from(client).where(active))[0];
}
export async function caseOfSite(tx: Tx, id: string, siteId: string) {
  const ofSite = and(eq(supportCase.id, id), eq(supportCase.siteId, siteId));
  return (await tx.select({ id: supportCase.id }).from(supportCase).where(ofSite))[0];
}
export async function insertAccuracyTest(tx: Tx, row: typeof accuracyTest.$inferInsert) {
  await tx.insert(accuracyTest).values(row);
}
export async function insertAccuracyTests(tx: Tx, rows: (typeof accuracyTest.$inferInsert)[]) {
  if (rows.length > 0) await tx.insert(accuracyTest).values(rows);
}
/** D-108: the serial numbers of a store's devices. */
export async function snsOfSite(tx: Tx, siteId: string) {
  const here = and(eq(device.siteId, siteId), isNull(device.archivedAt));
  return (await tx.select({ sn: device.sn }).from(device).where(here)).map((d) => d.sn);
}
/** D-108: the counting points of a store that cannot be tested yet. */
export function pointsOut(tx: Tx, siteId: string) {
  const here = and(eq(accuracyPointOut.siteId, siteId), isNull(accuracyPointOut.archivedAt));
  const { id, place, reason } = accuracyPointOut;
  return tx.select({ id, place, reason }).from(accuracyPointOut).where(here).orderBy(place);
}
export async function archivePointOut(tx: Tx, id: string, at: Date) {
  await tx.update(accuracyPointOut).set({ archivedAt: at }).where(eq(accuracyPointOut.id, id));
}
export async function insertPointOut(tx: Tx, row: typeof accuracyPointOut.$inferInsert) {
  await tx.insert(accuracyPointOut).values(row);
}
export async function lockAccuracyTest(tx: Tx, id: string) {
  const active = and(eq(accuracyTest.id, id), isNull(accuracyTest.archivedAt));
  return (await tx.select().from(accuracyTest).where(active).for('update'))[0];
}
export async function archiveAccuracyTest(tx: Tx, id: string, at: Date) {
  await tx.update(accuracyTest).set({ archivedAt: at }).where(eq(accuracyTest.id, id));
}
const selectTests = (tx: Tx, which: Parameters<typeof and>[number]) =>
  tx
    .select({
      id: accuracyTest.id,
      sn: accuracyTest.sn,
      metric: accuracyTest.metric,
      windowFrom: accuracyTest.windowFrom,
      windowTo: accuracyTest.windowTo,
      systemCount: accuracyTest.systemCount,
      manualCount: accuracyTest.manualCount,
      note: accuracyTest.note,
      place: accuracyTest.place,
      level: accuracyTest.level,
      lowTraffic: accuracyTest.lowTraffic,
      adds: accuracyTest.adds,
      classes: accuracyTest.classes,
      caseNumber: supportCase.number,
      testedBy: authUser.name,
    })
    .from(accuracyTest)
    .leftJoin(supportCase, eq(supportCase.id, accuracyTest.caseId))
    .leftJoin(authUser, eq(authUser.id, accuracyTest.testedBy))
    .where(and(which, isNull(accuracyTest.archivedAt)))
    .orderBy(desc(accuracyTest.windowFrom), accuracyTest.sn);
export const testsOfSite = (tx: Tx, siteId: string) => selectTests(tx, eq(accuracyTest.siteId, siteId));
/** D-76: the tests of one device, at any store of the client. */
export const testsOfDevice = (tx: Tx, clientId: string, sn: string) =>
  selectTests(tx, and(eq(accuracyTest.clientId, clientId), sql`lower(${accuracyTest.sn}) = lower(${sn})`));

/** D-76: the log of a device. */
export async function insertDeviceRecord(tx: Tx, row: typeof deviceRecord.$inferInsert) {
  await tx.insert(deviceRecord).values(row);
}
export async function lockDeviceRecord(tx: Tx, id: string) {
  const active = and(eq(deviceRecord.id, id), isNull(deviceRecord.archivedAt));
  return (await tx.select().from(deviceRecord).where(active).for('update'))[0];
}
export async function archiveDeviceRecord(tx: Tx, id: string, at: Date) {
  await tx.update(deviceRecord).set({ archivedAt: at }).where(eq(deviceRecord.id, id));
}
/** The entries of one device within the client, newest first, and their files (read only: they belong to files). */
export async function logOfDevice(tx: Tx, clientId: string, sn: string) {
  const records = await tx
    .select({
      id: deviceRecord.id,
      projectId: site.projectId,
      kind: deviceRecord.kind,
      happenedAt: deviceRecord.happenedAt,
      note: deviceRecord.note,
      recordedBy: authUser.name,
    })
    .from(deviceRecord)
    .innerJoin(site, eq(site.id, deviceRecord.siteId))
    .leftJoin(authUser, eq(authUser.id, deviceRecord.recordedBy))
    .where(
      and(
        eq(deviceRecord.clientId, clientId),
        sql`lower(${deviceRecord.sn}) = lower(${sn})`,
        isNull(deviceRecord.archivedAt),
      ),
    )
    .orderBy(desc(deviceRecord.happenedAt), desc(deviceRecord.createdAt));
  const ids = records.map((r) => r.id);
  const files =
    ids.length === 0
      ? []
      : await tx
          .select({
            id: storedFile.id,
            ownerId: storedFile.ownerId,
            name: storedFile.originalName,
            mimeType: storedFile.mimeType,
          })
          .from(storedFile)
          .where(
            and(
              eq(storedFile.ownerType, 'device_record'),
              inArray(storedFile.ownerId, ids),
              isNull(storedFile.archivedAt),
            ),
          )
          .orderBy(storedFile.createdAt);
  return { records, files };
}
export async function thresholdsOf(tx: Tx, clientId: string) {
  return tx
    .select()
    .from(accuracyThreshold)
    .where(and(eq(accuracyThreshold.clientId, clientId), isNull(accuracyThreshold.archivedAt)))
    .orderBy(accuracyThreshold.metric);
}
/** The threshold in force until now, archived; undefined when there was none. */
export async function archiveThreshold(
  tx: Tx,
  clientId: string,
  metric: (typeof ACCURACY_METRICS)[number],
  at: Date,
) {
  return (
    await tx
      .update(accuracyThreshold)
      .set({ archivedAt: at })
      .where(
        and(
          eq(accuracyThreshold.clientId, clientId),
          eq(accuracyThreshold.metric, metric),
          isNull(accuracyThreshold.archivedAt),
        ),
      )
      .returning({ id: accuracyThreshold.id, minPercent: accuracyThreshold.minPercent })
  )[0];
}
export async function insertThreshold(tx: Tx, row: typeof accuracyThreshold.$inferInsert) {
  await tx.insert(accuracyThreshold).values(row);
}

/** I9: archives an active issue; undefined when there is none. */
export async function archiveIssueRow(tx: Tx, id: string, at: Date) {
  const active = and(eq(firmwareIssue.id, id), isNull(firmwareIssue.archivedAt));
  return (await tx.update(firmwareIssue).set({ archivedAt: at }).where(active).returning())[0];
}
/** I9: every active device that is not lost, with its active store. */
export async function devicesOfActiveStores(tx: Tx) {
  return tx
    .select({
      sn: device.sn,
      model: device.model,
      firmware: device.firmware,
      siteId: site.id,
      projectId: site.projectId,
    })
    .from(device)
    .innerJoin(site, eq(site.id, device.siteId))
    .where(and(isNull(device.archivedAt), isNull(site.archivedAt), sql`${device.status} <> 'lost'`));
}

// R22: changes to live devices.
export async function findActiveSites(tx: Tx, ids: readonly string[]) {
  return tx
    .select({ id: site.id, clientId: site.clientId })
    .from(site)
    .where(and(inArray(site.id, [...ids]), isNull(site.archivedAt)));
}
export async function isActiveStaff(tx: Tx, userId: string): Promise<boolean> {
  const rows = await tx
    .select({ kind: authUser.kind })
    .from(authUser)
    .where(and(eq(authUser.id, userId), isNull(authUser.archivedAt)));
  return rows[0]?.kind === 'staff';
}
export async function insertLiveChanges(tx: Tx, rows: (typeof liveChange.$inferInsert)[]): Promise<void> {
  await tx.insert(liveChange).values(rows);
}
export async function lockLiveChanges(tx: Tx, ids: readonly string[]): Promise<LiveChange[]> {
  return tx
    .select()
    .from(liveChange)
    .where(and(inArray(liveChange.id, [...ids]), isNull(liveChange.archivedAt)))
    .orderBy(liveChange.id)
    .for('update');
}
export async function updateLiveChanges(
  tx: Tx,
  ids: readonly string[],
  set: Partial<typeof liveChange.$inferInsert>,
): Promise<void> {
  await tx
    .update(liveChange)
    .set(set)
    .where(inArray(liveChange.id, [...ids]));
}
/** Latest planned day first. */
export async function liveChangesOf(tx: Tx, siteId?: string) {
  return tx
    .select({
      id: liveChange.id,
      groupId: liveChange.groupId,
      siteId: liveChange.siteId,
      projectId: site.projectId,
      siteName: site.name,
      kind: liveChange.kind,
      description: liveChange.description,
      plannedOn: liveChange.plannedOn,
      owner: authUser.name,
      signOffRef: liveChange.signOffRef,
      rollbackPlan: liveChange.rollbackPlan,
      noticeKind: liveChange.noticeKind,
      noticeOn: liveChange.noticeOn,
      noticeRef: liveChange.noticeRef,
      executedOn: liveChange.executedOn,
      outcome: liveChange.outcome,
      outcomeRef: liveChange.outcomeRef,
    })
    .from(liveChange)
    .innerJoin(site, eq(site.id, liveChange.siteId))
    .leftJoin(authUser, eq(authUser.id, liveChange.ownerId))
    .where(and(isNull(liveChange.archivedAt), siteId ? eq(liveChange.siteId, siteId) : undefined))
    .orderBy(desc(liveChange.plannedOn), site.projectId);
}

// Capability matrix (D-34 C9).
/** The answer in force to the same question; the database compares it the same way (index capability_question). */
export async function lockCapabilityOf(
  tx: Tx,
  q: {
    feature: string;
    model: string;
    firmware?: string | undefined;
    algorithmVersion?: string | undefined;
    countryCode?: string | undefined;
  },
) {
  return (
    await tx
      .select()
      .from(capability)
      .where(
        and(
          sql`lower(${capability.feature}) = lower(${q.feature})`,
          sql`lower(${capability.model}) = lower(${q.model})`,
          sql`lower(coalesce(${capability.firmware}, '')) = lower(${q.firmware ?? ''})`,
          sql`lower(coalesce(${capability.algorithmVersion}, '')) = lower(${q.algorithmVersion ?? ''})`,
          sql`coalesce(${capability.countryCode}, '') = ${q.countryCode ?? ''}`,
          isNull(capability.archivedAt),
        ),
      )
      .for('update')
  )[0];
}
export async function lockCapability(tx: Tx, id: string) {
  return (
    await tx
      .select()
      .from(capability)
      .where(and(eq(capability.id, id), isNull(capability.archivedAt)))
      .for('update')
  )[0];
}
export async function insertCapability(tx: Tx, row: typeof capability.$inferInsert): Promise<boolean> {
  const added = await tx
    .insert(capability)
    .values(row)
    .onConflictDoNothing()
    .returning({ id: capability.id });
  return added.length > 0;
}
export async function archiveCapability(tx: Tx, id: string, archivedAt: Date): Promise<void> {
  await tx.update(capability).set({ archivedAt }).where(eq(capability.id, id));
}
/** Answers in force and the ones they replaced, newest answer first within a feature. */
export async function everyCapability(tx: Tx) {
  return tx
    .select({
      id: capability.id,
      feature: capability.feature,
      model: capability.model,
      firmware: capability.firmware,
      algorithmVersion: capability.algorithmVersion,
      countryCode: capability.countryCode,
      status: capability.status,
      note: capability.note,
      evidence: capability.evidence,
      ownerId: capability.ownerId,
      owner: authUser.name,
      answeredOn: capability.answeredOn,
      changeReason: capability.changeReason,
      archivedAt: capability.archivedAt,
    })
    .from(capability)
    .leftJoin(authUser, eq(authUser.id, capability.ownerId))
    .orderBy(capability.feature, capability.model, desc(capability.createdAt));
}

/** E4 AC2: the active devices with these SNs (any case), on any project, with what a list may change. */
export async function importedDevices(tx: Tx, sns: readonly string[]) {
  return tx
    .select({
      id: device.id,
      siteId: device.siteId,
      projectId: site.projectId,
      sn: device.sn,
      model: device.model,
      mac: device.mac,
      firmware: device.firmware,
      switchName: device.switchName,
      switchPort: device.switchPort,
      ip: device.ip,
      registeredAt: device.registeredAt,
    })
    .from(device)
    .innerJoin(site, eq(site.id, device.siteId))
    .where(
      and(
        isNull(device.archivedAt),
        inArray(
          sql`upper(${device.sn})`,
          sns.map((sn) => sn.toUpperCase()),
        ),
      ),
    );
}

// Firewall lists (I10, D-87).
type Platform = (typeof NETWORK_PLATFORMS)[number];
export async function networkInForce(tx: Tx, platform?: Platform, region?: string) {
  return tx
    .select()
    .from(networkEndpoint)
    .where(
      and(
        isNull(networkEndpoint.archivedAt),
        platform ? eq(networkEndpoint.platform, platform) : undefined,
        region ? sql`lower(${networkEndpoint.region}) = lower(${region})` : undefined,
      ),
    )
    .orderBy(networkEndpoint.platform, networkEndpoint.region, networkEndpoint.purpose, networkEndpoint.ip);
}
/** For the market's page: the lines of the link's own client and country, given by the database (0094). */
export async function marketFirewallLines(tx: Tx) {
  const { rows } = await tx.execute<{ hosts: string[]; ip: string; ports: number[] }>(
    sql`SELECT hosts, ip, ports FROM app.market_firewall()`,
  );
  return rows;
}
export async function archiveNetwork(tx: Tx, ids: readonly string[], archivedAt: Date) {
  if (ids.length > 0)
    await tx
      .update(networkEndpoint)
      .set({ archivedAt })
      .where(inArray(networkEndpoint.id, [...ids]));
}
export async function insertNetwork(tx: Tx, rows: (typeof networkEndpoint.$inferInsert)[]) {
  await tx.insert(networkEndpoint).values(rows);
}
export async function clientNetworks(
  tx: Tx,
  of?: { readonly clientId: string; readonly countryCode: string },
) {
  return tx
    .select()
    .from(clientNetwork)
    .where(
      and(
        isNull(clientNetwork.archivedAt),
        of ? eq(clientNetwork.clientId, of.clientId) : undefined,
        of ? eq(clientNetwork.countryCode, of.countryCode) : undefined,
      ),
    );
}
/** Ends the choice in force and gives it back. */
export async function replaceClientNetwork(
  tx: Tx,
  of: { readonly clientId: string; readonly countryCode: string },
  archivedAt: Date,
) {
  const [before] = await clientNetworks(tx, of);
  if (before) await tx.update(clientNetwork).set({ archivedAt }).where(eq(clientNetwork.id, before.id));
  return before;
}
export async function insertClientNetwork(tx: Tx, row: typeof clientNetwork.$inferInsert) {
  await tx.insert(clientNetwork).values(row);
}
