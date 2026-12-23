import {
  and,
  asc,
  auditEvent,
  desc,
  device,
  deviceCode,
  deviceMovement,
  eq,
  inArray,
  installerJob,
  isNotNull,
  isNull,
  or,
  shipment,
  partnerAssignment,
  shipmentItem,
  siteInstallationPoint as point,
  siteProposal,
  sql,
  type Tx,
} from '@ocs/db';

export type PointRow = typeof point.$inferSelect;

export async function activeProposal(tx: Tx, siteId: string, locked = false) {
  const query = tx
    .select()
    .from(siteProposal)
    .where(and(eq(siteProposal.siteId, siteId), isNull(siteProposal.archivedAt)));
  return (await (locked ? query.for('update') : query))[0];
}

export function activePoints(tx: Tx, proposalId: string) {
  return tx
    .select()
    .from(point)
    .where(and(eq(point.proposalId, proposalId), isNull(point.archivedAt)))
    .orderBy(asc(point.pointNo));
}

export async function savePoint(tx: Tx, next: PointRow, exists: boolean) {
  if (exists) {
    const { id, revision, pointNo, model, location, zoneId, archivedAt } = next;
    await tx
      .update(point)
      .set({ revision, pointNo, model, location, zoneId, archivedAt })
      .where(eq(point.id, id));
  } else {
    await tx.insert(point).values(next);
  }
}

export function clientDevices(tx: Tx, clientId: string) {
  return tx
    .select({
      id: device.id,
      sn: device.sn,
      model: device.model,
      ip: device.ip,
      switchName: device.switchName,
      switchPort: device.switchPort,
      siteId: device.siteId,
      platformStatus: device.platformStatus,
      syncedAt: device.syncedAt,
    })
    .from(device)
    .where(and(eq(device.clientId, clientId), isNull(device.archivedAt)))
    .orderBy(asc(device.sn));
}

export async function lockDevice(tx: Tx, clientId: string, id: string) {
  return (
    await tx
      .select({
        sn: device.sn,
        model: device.model,
        siteId: device.siteId,
        status: device.status,
        syncedAt: device.syncedAt,
      })
      .from(device)
      .where(and(eq(device.clientId, clientId), eq(device.id, id), isNull(device.archivedAt)))
      .for('update')
  )[0];
}

export async function latestDeviceMovement(tx: Tx, sn: string) {
  return (
    await tx
      .select({
        siteId: deviceMovement.siteId,
        purpose: deviceMovement.purpose,
        pointId: deviceMovement.pointId,
      })
      .from(deviceMovement)
      .where(sql`upper(${deviceMovement.sn}) = ${sn.toUpperCase()}`)
      .orderBy(desc(deviceMovement.recordedAt), desc(deviceMovement.id))
      .limit(1)
  )[0];
}

export function pointMovements(tx: Tx, pointIds: string[]) {
  return tx
    .select({ pointId: deviceMovement.pointId, sn: deviceMovement.sn, id: deviceMovement.id })
    .from(deviceMovement)
    .where(inArray(deviceMovement.pointId, pointIds))
    .orderBy(desc(deviceMovement.recordedAt), desc(deviceMovement.id));
}

export function latestMovements(tx: Tx, serials: string[]) {
  const sn = sql<string>`upper(${deviceMovement.sn})`;
  return tx
    .selectDistinctOn([sn], { sn, id: deviceMovement.id })
    .from(deviceMovement)
    .where(
      inArray(
        sn,
        serials.map((serial) => serial.toUpperCase()),
      ),
    )
    .orderBy(sn, desc(deviceMovement.recordedAt), desc(deviceMovement.id));
}

export function siteShipments(tx: Tx, siteId: string) {
  const servesStore = sql`exists (select 1 from shipment_item s where s.shipment_id = ${shipment.id}
    and s.site_id = ${siteId} and s.archived_at is null)`;
  const sn = sql<string>`upper(${deviceMovement.sn})`;
  return tx
    .selectDistinctOn([sn], {
      sn,
      model: sql<string | null>`coalesce(${shipmentItem.model}, ${deviceCode.model}, ${device.model})`,
    })
    .from(deviceMovement)
    .innerJoin(shipment, and(eq(shipment.id, deviceMovement.shipmentId), isNull(shipment.archivedAt)))
    .leftJoin(
      shipmentItem,
      and(
        eq(shipmentItem.shipmentId, deviceMovement.shipmentId),
        // D-81: a device of the whole shipment is sent to each of its stores.
        or(eq(shipmentItem.siteId, siteId), and(isNull(shipmentItem.siteId), servesStore)),
        isNull(shipmentItem.archivedAt),
        sql`upper(${shipmentItem.sn}) = ${sn}`,
      ),
    )
    .leftJoin(deviceCode, and(sql`upper(${deviceCode.sn}) = ${sn}`, isNull(deviceCode.archivedAt)))
    .leftJoin(
      device,
      and(
        sql`upper(${device.sn}) = ${sn}`,
        eq(device.clientId, deviceMovement.clientId),
        isNull(device.archivedAt),
      ),
    )
    .where(
      and(
        or(eq(deviceMovement.siteId, siteId), isNotNull(shipmentItem.id)),
        eq(deviceMovement.purpose, 'shipment'),
      ),
    )
    .orderBy(sn, desc(deviceMovement.recordedAt));
}

export async function platformExceptions(tx: Tx, clientId: string, siteId: string) {
  const snapshots = await tx
    .selectDistinctOn([auditEvent.objectId], {
      siteId: auditEvent.objectId,
      at: auditEvent.at,
      result: auditEvent.after,
    })
    .from(auditEvent)
    .where(and(eq(auditEvent.command, 'devices.platform.syncDevices'), eq(auditEvent.clientId, clientId)))
    .orderBy(auditEvent.objectId, desc(auditEvent.at), desc(auditEvent.id));
  const elsewhere = new Map<string, Date>();
  const omitted = new Map<string, Date>();
  for (const snapshot of snapshots) {
    const result = snapshot.result as { elsewhere?: { sn: string }[]; notOnPlatform?: string[] } | null;
    if (snapshot.siteId === siteId) {
      for (const sn of result?.notOnPlatform ?? []) omitted.set(sn.toUpperCase(), snapshot.at);
    } else {
      for (const { sn } of result?.elsewhere ?? []) {
        const key = sn.toUpperCase();
        const previous = elsewhere.get(key);
        if (!previous || previous < snapshot.at) elsewhere.set(key, snapshot.at);
      }
    }
  }
  return { elsewhere, omitted };
}

export async function installationJob(tx: Tx, siteId: string) {
  const result = (
    await tx
      .select({ status: installerJob.status, letter: partnerAssignment.letter })
      .from(installerJob)
      .leftJoin(
        partnerAssignment,
        and(
          eq(partnerAssignment.partnerId, installerJob.partnerId),
          eq(partnerAssignment.clientId, installerJob.clientId),
          isNull(partnerAssignment.archivedAt),
        ),
      )
      .where(and(eq(installerJob.siteId, siteId), isNull(installerJob.archivedAt)))
      .orderBy(desc(installerJob.createdAt), desc(installerJob.id))
      .limit(1)
  )[0];
  return result
    ? { status: result.status, partnerLabel: result.letter ? `Partner ${result.letter}` : null }
    : null;
}
