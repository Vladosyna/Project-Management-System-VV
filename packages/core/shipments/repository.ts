// shipments repository — the only place in this module that touches tables (RLS: staff and system only, 0034).
import {
  and,
  DEVICE_MOVE_PURPOSES,
  deviceCode,
  deviceMovement,
  client,
  device,
  desc,
  eq,
  or,
  inArray,
  isNotNull,
  isNull,
  shipment,
  SHIPMENT_STATUSES,
  shipmentItem,
  site,
  sql,
  staffLeaver,
  type Tx,
} from '@ocs/db';

export { DEVICE_MOVE_PURPOSES, SHIPMENT_STATUSES };
export type { Tx };
export type ShipmentRow = typeof shipment.$inferSelect;

/** The active sites of the items, with their client. */
export async function activeSites(tx: Tx, ids: readonly string[]) {
  return tx
    .select({ id: site.id, clientId: site.clientId })
    .from(site)
    .where(and(inArray(site.id, [...ids]), isNull(site.archivedAt)));
}

/** D-34 C8: a staff member flagged as leaver (not withdrawn). */
export async function isLeaver(tx: Tx, userId: string) {
  const rows = await tx
    .select({ userId: staffLeaver.userId })
    .from(staffLeaver)
    .where(and(eq(staffLeaver.userId, userId), isNull(staffLeaver.withdrawnAt)));
  return rows.length > 0;
}

/** I11: what a shipment is for. */
export const SHIPMENT_PURPOSES = shipment.purpose.enumValues;

export async function insertShipment(
  tx: Tx,
  row: typeof shipment.$inferInsert,
  items: (typeof shipmentItem.$inferInsert)[],
) {
  await tx.insert(shipment).values(row);
  await insertItems(tx, items);
}
export async function insertItems(tx: Tx, items: (typeof shipmentItem.$inferInsert)[]) {
  await tx.insert(shipmentItem).values(items);
}
/** D-77: rows a new list of devices or stores replaces. */
export async function archiveItems(tx: Tx, ids: readonly string[], at: Date): Promise<void> {
  if (ids.length > 0)
    await tx
      .update(shipmentItem)
      .set({ archivedAt: at })
      .where(inArray(shipmentItem.id, [...ids]));
}
/** D-81: devices packed for a store that leaves the shipment stay in it, for the other stores. */
export async function releaseItems(tx: Tx, ids: readonly string[]): Promise<void> {
  if (ids.length > 0)
    await tx
      .update(shipmentItem)
      .set({ siteId: null })
      .where(inArray(shipmentItem.id, [...ids]));
}

/** The latest movement of a shipped device (by SN). */
const lastMovement = (column: 'site_id' | 'purpose') =>
  sql`(select ${sql.raw(`m.${column}`)} from device_movement m where upper(m.sn) = upper(${shipmentItem.sn}) order by m.recorded_at desc limit 1)`;
/** The device has not been returned, replaced or moved to another store since. */
const stillAtStore = [
  sql`coalesce(${lastMovement('purpose')}, 'shipment') not in ('replacement_out', 'return')`,
  sql`(${shipmentItem.siteId} is null or coalesce(${lastMovement('site_id')}, ${shipmentItem.siteId}) = ${shipmentItem.siteId})`,
];
/** D-81: the store a device was packed for, else where it was installed or registered since; null while nobody knows. */
const storeOf = sql<string | null>`coalesce(${shipmentItem.siteId}, ${lastMovement('site_id')},
  (select d.site_id from device d where upper(d.sn) = upper(${shipmentItem.sn}) and d.client_id = ${shipmentItem.clientId}
    and d.archived_at is null limit 1))`;

/** "DHL Express" is a shipment with DHL: the name is the carrier's, or starts with it. */
const isWith = (carrier: string) =>
  sql`(upper(btrim(${shipment.carrier})) || ' ') like upper(${carrier}) || ' %'`;
/** E14 AC2: AWBs of a carrier that are not delivered, returned or lost yet, created since a day. */
export async function openShipmentsOf(tx: Tx, carrier: string, since: Date) {
  return tx
    .select({ awb: shipment.awb })
    .from(shipment)
    .where(
      and(
        isNull(shipment.archivedAt),
        isWith(carrier),
        inArray(shipment.status, ['planned', 'in_transit', 'customs_hold']),
        sql`${shipment.createdAt} >= ${since.toISOString()}`,
      ),
    )
    .orderBy(sql`${shipment.awb} collate "C"`);
}
/** One active shipment, by id or by carrier + AWB (without its spaces), locked for the update. */
export async function lockShipment(
  tx: Tx,
  key: { id: string } | { carrier: string; awb: string },
): Promise<ShipmentRow | undefined> {
  const where =
    'id' in key
      ? eq(shipment.id, key.id)
      : and(
          isWith(key.carrier),
          sql`regexp_replace(${shipment.awb}, '\\s', '', 'g') = ${key.awb.replace(/\s/g, '')}`,
        );
  return (
    await tx
      .select()
      .from(shipment)
      .where(and(where, isNull(shipment.archivedAt)))
      .for('update')
  )[0];
}

export async function updateShipment(tx: Tx, id: string, set: Partial<typeof shipment.$inferInsert>) {
  await tx.update(shipment).set(set).where(eq(shipment.id, id));
}

/** R2/R28: every confirmed active shipment with the active stores it serves (the job raises or withdraws). */
export async function confirmedShipments(tx: Tx) {
  return tx
    .selectDistinct({
      id: shipment.id,
      awb: shipment.awb,
      carrier: shipment.carrier,
      status: shipment.status,
      eta: shipment.eta,
      siteId: site.id,
      projectId: site.projectId,
    })
    .from(shipment)
    .innerJoin(shipmentItem, eq(shipmentItem.shipmentId, shipment.id))
    .innerJoin(site, eq(site.id, shipmentItem.siteId))
    .where(
      and(
        isNull(shipment.archivedAt),
        isNotNull(shipment.confirmedAt),
        isNull(shipmentItem.archivedAt),
        isNull(site.archivedAt),
      ),
    );
}

/** D-77: where devices already are in an active shipment, by serial number or device ID in upper case. */
export async function shippedDevices(tx: Tx, sns: readonly string[]) {
  return tx
    .select({
      id: shipmentItem.id,
      sn: shipmentItem.sn,
      deviceId: shipmentItem.deviceId,
      shipmentId: shipmentItem.shipmentId,
      siteId: shipmentItem.siteId,
      awb: shipment.awb,
      projectId: site.projectId,
    })
    .from(shipmentItem)
    .innerJoin(shipment, eq(shipment.id, shipmentItem.shipmentId))
    .leftJoin(site, eq(site.id, shipmentItem.siteId))
    .where(
      and(
        or(
          inArray(sql`upper(${shipmentItem.sn})`, [...sns]),
          inArray(sql`upper(${shipmentItem.deviceId})`, [...sns]),
        ),
        isNull(shipmentItem.archivedAt),
      ),
    );
}

/** E14: known pairs whose device ID or SN (upper case) is any of the given codes, so an ID equal to another SN is seen. */
export async function codesMatching(tx: Tx, codes: readonly string[]) {
  return tx
    .select({
      deviceId: deviceCode.deviceId,
      sn: deviceCode.sn,
      model: deviceCode.model,
      mac: deviceCode.mac,
    })
    .from(deviceCode)
    .where(
      and(
        isNull(deviceCode.archivedAt),
        or(
          inArray(sql`upper(${deviceCode.deviceId})`, [...codes]),
          inArray(sql`upper(${deviceCode.sn})`, [...codes]),
        ),
      ),
    );
}
export async function insertDeviceCodes(tx: Tx, rows: (typeof deviceCode.$inferInsert)[]): Promise<void> {
  if (rows.length > 0) await tx.insert(deviceCode).values(rows);
}
/** D-77: a MAC address the first factory list did not give. */
export async function setCodeMac(tx: Tx, sn: string, mac: string): Promise<void> {
  await tx
    .update(deviceCode)
    .set({ mac })
    .where(and(eq(deviceCode.sn, sn), isNull(deviceCode.archivedAt)));
}
/** D-77: devices registered in OCS, by serial number in upper case. */
export async function registeredDevices(tx: Tx, sns: readonly string[]) {
  if (sns.length === 0) return [];
  return tx
    .select({ sn: device.sn, model: device.model, mac: device.mac })
    .from(device)
    .where(and(inArray(sql`upper(${device.sn})`, [...sns]), isNull(device.archivedAt)));
}
/** D-77: devices of a shipment with only one of the two numbers: the serial number or the device ID. */
export async function waitingItems(tx: Tx) {
  const known = sql<string>`coalesce(${shipmentItem.sn}, ${shipmentItem.deviceId})`;
  return tx
    .select({ id: shipmentItem.id, known, awb: shipment.awb })
    .from(shipmentItem)
    .innerJoin(shipment, eq(shipment.id, shipmentItem.shipmentId))
    .where(
      and(
        sql`num_nonnulls(${shipmentItem.sn}, ${shipmentItem.deviceId}) = 1`,
        isNull(shipmentItem.archivedAt),
      ),
    );
}
export async function linkItem(tx: Tx, id: string, set: { sn: string; deviceId: string; model?: string }) {
  await tx.update(shipmentItem).set(set).where(eq(shipmentItem.id, id));
}
/** E14: the device behind a device ID or SN (upper case), if its pair is known; a match of the ID comes first. */
export async function deviceByCode(tx: Tx, code: string) {
  return (
    await tx
      .select({ sn: deviceCode.sn, model: deviceCode.model })
      .from(deviceCode)
      .where(
        and(
          isNull(deviceCode.archivedAt),
          or(sql`upper(${deviceCode.deviceId}) = ${code}`, sql`upper(${deviceCode.sn}) = ${code}`),
        ),
      )
      .orderBy(sql`upper(${deviceCode.deviceId}) = ${code} desc`)
      .limit(1)
  )[0];
}
export async function insertMovement(tx: Tx, row: typeof deviceMovement.$inferInsert): Promise<void> {
  await tx.insert(deviceMovement).values(row);
}
/** E14: every active shipment with its client code, newest first; and the stores and devices of the given shipments. */
export async function allShipments(tx: Tx) {
  return tx
    .select({ s: shipment, clientCode: client.shortCode })
    .from(shipment)
    .innerJoin(client, eq(client.id, shipment.clientId))
    .where(and(isNull(shipment.archivedAt), isNull(client.archivedAt)))
    .orderBy(desc(shipment.createdAt));
}
export async function itemsOf(tx: Tx, ids: readonly string[]) {
  if (ids.length === 0) return [];
  return tx
    .select({
      id: shipmentItem.id,
      shipmentId: shipmentItem.shipmentId,
      siteId: shipmentItem.siteId,
      projectId: site.projectId,
      sn: shipmentItem.sn,
      deviceId: shipmentItem.deviceId,
      /** The Project ID of the store it is at or packed for. */
      at: sql<string | null>`(select s.project_id from site s where s.id = ${storeOf})`,
    })
    .from(shipmentItem)
    .leftJoin(site, eq(site.id, shipmentItem.siteId))
    .where(and(inArray(shipmentItem.shipmentId, [...ids]), isNull(shipmentItem.archivedAt)));
}

export async function pendingShipments(tx: Tx, ids?: readonly string[]) {
  const s = shipment;
  const rows = await tx
    .select({
      id: s.id,
      clientId: s.clientId,
      siteId: sql<string | null>`null`,
      label: sql<string>`concat_ws(' ', ${s.carrier}, ${s.awb})`,
      sourceRef: s.sourceRef,
      reference: s.awb,
      on: s.eta,
      amount: s.declaredAmount,
      currency: s.declaredCurrency,
      countryCode: s.countryCode,
      who: s.carrier,
      siteIds: sql<string[]>`array(
        SELECT DISTINCT i.site_id::text FROM ${shipmentItem} i
        WHERE i.shipment_id = shipment.id AND i.site_id IS NOT NULL AND i.archived_at IS NULL)`,
    })
    .from(s)
    .where(ids ? inArray(s.id, [...ids]) : and(isNull(s.confirmedAt), isNull(s.archivedAt)));
  return rows.map(({ reference, on, amount, currency, countryCode, who, siteIds, ...row }) => ({
    ...{ kind: 'shipment', ...row },
    details: {
      ...{ what: 'shipment', status: null, reference, on, who, countryCode, siteIds },
      money: amount !== null && currency !== null ? { amount, currency, eur: null } : null,
    },
  }));
}

/** E4 AC3: the stores whose devices are compared: active and not closed. */
export async function checkedStores(tx: Tx) {
  return tx
    .select({
      siteId: site.id,
      projectId: site.projectId,
      name: site.name,
      platformRef: site.platformRef,
      clientCode: client.shortCode,
    })
    .from(site)
    .innerJoin(client, eq(client.id, site.clientId))
    .where(and(isNull(site.archivedAt), sql`${site.status} <> 'closed'`))
    .orderBy(site.projectId);
}
/** E4 AC3: every active device of the registry with when it was registered and when the platform last listed it. */
export async function listedDevices(tx: Tx) {
  return tx
    .select({
      siteId: device.siteId,
      projectId: site.projectId,
      sn: device.sn,
      model: device.model,
      status: device.status,
      registeredAt: device.registeredAt,
      syncedAt: device.syncedAt,
    })
    .from(device)
    .innerJoin(site, eq(site.id, device.siteId))
    .where(isNull(device.archivedAt))
    .orderBy(device.sn);
}
/** E4 AC3: devices of delivered, confirmed shipments that still belong to the store; spares wait in a box, so not they. */
export async function arrivedDevices(tx: Tx) {
  return tx
    .select({
      siteId: storeOf,
      clientCode: client.shortCode,
      sn: shipmentItem.sn,
      deviceId: shipmentItem.deviceId,
      model: sentModel,
      awb: shipment.awb,
    })
    .from(shipmentItem)
    .innerJoin(shipment, eq(shipment.id, shipmentItem.shipmentId))
    .innerJoin(client, eq(client.id, shipmentItem.clientId))
    .where(
      and(
        isNull(shipmentItem.archivedAt),
        isNull(shipment.archivedAt),
        isNotNull(shipment.confirmedAt),
        eq(shipment.status, 'delivered'),
        sql`${shipment.purpose} <> 'spares'`,
        ...stillAtStore,
      ),
    )
    .orderBy(shipment.awb, shipmentItem.sn);
}

const sentModel = sql<
  string | null
>`coalesce(${shipmentItem.model}, (select dc.model from device_code dc where upper(dc.sn) = upper(${shipmentItem.sn}) and dc.archived_at is null limit 1))`;
/** Sent for an installation: confirmed, not lost or returned; spares and replacements do not count (I11). */
const sentForInstallation = [
  isNull(shipmentItem.archivedAt),
  isNull(shipment.archivedAt),
  isNotNull(shipment.confirmedAt),
  eq(shipment.purpose, 'installation'),
  inArray(shipment.status, ['planned', 'in_transit', 'customs_hold', 'delivered']),
  ...stillAtStore,
];
/** D-59: how many of each model were sent to these stores, without a device a movement took away from the store again. */
export async function sentToStores(tx: Tx, siteIds: readonly string[]) {
  if (siteIds.length === 0) return [];
  const rows = await tx
    .select({ siteId: storeOf, model: sentModel, count: sql<number>`count(*)::int` })
    .from(shipmentItem)
    .innerJoin(shipment, eq(shipment.id, shipmentItem.shipmentId))
    .where(and(...sentForInstallation))
    .groupBy(storeOf, sentModel);
  return rows.filter((r) => r.siteId !== null && siteIds.includes(r.siteId));
}
/** D-81: devices of a shipment not at a store yet, by model, with the stores the shipment serves. */
export async function sentShared(tx: Tx) {
  const rows = await tx
    .select({ shipmentId: shipment.id, model: sentModel, count: sql<number>`count(*)::int` })
    .from(shipmentItem)
    .innerJoin(shipment, eq(shipment.id, shipmentItem.shipmentId))
    .where(and(...sentForInstallation, sql`${storeOf} is null`))
    .groupBy(shipment.id, sentModel);
  const items = await itemsOf(tx, [...new Set(rows.map((r) => r.shipmentId))]);
  return rows.map(({ shipmentId, model, count }) => ({
    model,
    count,
    siteIds: items.flatMap((i) => (i.shipmentId === shipmentId && i.siteId ? [i.siteId] : [])),
  }));
}
