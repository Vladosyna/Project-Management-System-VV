// files repository — the only place in this module that touches tables.
import {
  and,
  asc,
  client,
  commercialRecord,
  commercialRecordSite,
  desc,
  deviceRecord,
  dingtalkUpload,
  eq,
  FILE_OWNER_TYPES,
  fileCopy,
  gt,
  inArray,
  isNotNull,
  isNull,
  or,
  site,
  storedFile,
  type Tx,
  sql,
} from '@ocs/db';

export { FILE_OWNER_TYPES };

export type FileRow = typeof storedFile.$inferSelect;

/** The active site and its client (RLS: staff only). */
export async function findActiveSite(tx: Tx, id: string) {
  return (
    await tx
      .select({ id: site.id, clientId: site.clientId })
      .from(site)
      .where(and(eq(site.id, id), isNull(site.archivedAt)))
  )[0];
}

export async function activeFile(tx: Tx, id: string): Promise<FileRow | undefined> {
  return (
    await tx
      .select()
      .from(storedFile)
      .where(and(eq(storedFile.id, id), isNull(storedFile.archivedAt)))
  )[0];
}

export async function lockActiveFile(tx: Tx, id: string): Promise<FileRow | undefined> {
  return (
    await tx
      .select()
      .from(storedFile)
      .where(and(eq(storedFile.id, id), isNull(storedFile.archivedAt)))
      .for('update')
  )[0];
}

export async function insertFile(tx: Tx, row: typeof storedFile.$inferInsert) {
  await tx.insert(storedFile).values(row);
}

export async function updateFile(tx: Tx, id: string, set: Partial<typeof storedFile.$inferInsert>) {
  await tx.update(storedFile).set(set).where(eq(storedFile.id, id));
}

/**
 * Archives the version a file replaces and any earlier one still active. An unconfirmed version leaves the confirmed
 * one in force until a person confirms it, so more than one can be active.
 */
export async function archiveEarlierVersions(tx: Tx, supersedesId: string | null, at: Date) {
  let id = supersedesId;
  while (id) {
    const [earlier] = await tx
      .select({ supersedesId: storedFile.supersedesId, archivedAt: storedFile.archivedAt })
      .from(storedFile)
      .where(eq(storedFile.id, id));
    if (earlier?.archivedAt === null) await updateFile(tx, id, { archivedAt: at });
    id = earlier?.supersedesId ?? null;
  }
}

export async function uploadOf(tx: Tx, fileId: string) {
  return (await tx.select().from(dingtalkUpload).where(eq(dingtalkUpload.fileId, fileId)))[0];
}

export async function insertUpload(tx: Tx, row: typeof dingtalkUpload.$inferInsert) {
  await tx.insert(dingtalkUpload).values(row);
}

export async function fileWithObjectKey(tx: Tx, objectKey: string) {
  return (
    await tx.select({ id: storedFile.id }).from(storedFile).where(eq(storedFile.objectKey, objectKey))
  )[0];
}

/** The commercial record (PO, invoice, DPIA …) a file is attached to: active and of this client. */
export async function hasCommercialRecord(tx: Tx, id: string, clientId: string): Promise<boolean> {
  const rows = await tx
    .select({ id: commercialRecord.id })
    .from(commercialRecord)
    .where(
      and(
        eq(commercialRecord.id, id),
        eq(commercialRecord.clientId, clientId),
        isNull(commercialRecord.archivedAt),
      ),
    );
  return rows.length > 0;
}

/** D-76: the active entry of a device log a photo or file is attached to, on this store. */
export async function hasDeviceRecord(tx: Tx, id: string, siteId: string): Promise<boolean> {
  const active = and(
    eq(deviceRecord.id, id),
    eq(deviceRecord.siteId, siteId),
    isNull(deviceRecord.archivedAt),
  );
  return (await tx.select({ id: deviceRecord.id }).from(deviceRecord).where(active)).length > 0;
}

/** D-46: the active files of a project with their upload, newest first; with the files of a batch PO or invoice that
 * covers the project but was entered on another store (D-44). */
export async function filesOfSite(tx: Tx, siteId: string) {
  const covering = tx
    .select({ id: commercialRecordSite.recordId })
    .from(commercialRecordSite)
    .innerJoin(commercialRecord, eq(commercialRecord.id, commercialRecordSite.recordId))
    .where(
      and(
        eq(commercialRecordSite.siteId, siteId),
        isNull(commercialRecordSite.archivedAt),
        isNull(commercialRecord.archivedAt),
      ),
    );
  return tx
    .select({ file: storedFile, upload: dingtalkUpload })
    .from(storedFile)
    .leftJoin(dingtalkUpload, eq(dingtalkUpload.fileId, storedFile.id))
    .where(
      and(
        or(
          eq(storedFile.siteId, siteId),
          and(eq(storedFile.ownerType, 'commercial_record'), inArray(storedFile.ownerId, covering)),
        ),
        isNull(storedFile.archivedAt),
      ),
    )
    .orderBy(desc(storedFile.createdAt));
}

/** D-46: requested uploads still pending, with what the SOP-DEL-02 path and the upload need. */
export async function pendingUploads(tx: Tx) {
  return tx
    .select({
      uploadId: dingtalkUpload.id,
      attempts: dingtalkUpload.attempts,
      fileId: storedFile.id,
      objectKey: storedFile.objectKey,
      sopFolder: storedFile.sopFolder,
      originalName: storedFile.originalName,
      mimeType: storedFile.mimeType,
      siteId: site.id,
      projectId: site.projectId,
      siteName: site.name,
      countryCode: site.countryCode,
      cityName: site.cityName,
      standard: site.standard,
      clientName: client.name,
    })
    .from(dingtalkUpload)
    .innerJoin(storedFile, eq(storedFile.id, dingtalkUpload.fileId))
    .innerJoin(site, eq(site.id, storedFile.siteId))
    .innerJoin(client, eq(client.id, storedFile.clientId))
    .where(and(eq(dingtalkUpload.status, 'pending'), isNull(storedFile.archivedAt)))
    .orderBy(asc(dingtalkUpload.requestedAt));
}

export async function lockUpload(tx: Tx, id: string) {
  return (await tx.select().from(dingtalkUpload).where(eq(dingtalkUpload.id, id)).for('update'))[0];
}

export async function updateUpload(tx: Tx, id: string, set: Partial<typeof dingtalkUpload.$inferInsert>) {
  await tx.update(dingtalkUpload).set(set).where(eq(dingtalkUpload.id, id));
}

/** D-97: files in their DingTalk folder with their cached copy: one, those neither used nor checked since `before`, or all
 * by id, a page at a time. */
export async function copiesInDingtalk(
  tx: Tx,
  which:
    { fileId: string } | { before: Date; limit: number } | { afterId: string | undefined; limit: number },
) {
  const quietSince = sql<Date>`greatest(${dingtalkUpload.uploadedAt}, ${fileCopy.usedAt}, ${fileCopy.checkedAt})`;
  return tx
    .select({ file: storedFile, dentryVersion: dingtalkUpload.dentryVersion, copy: fileCopy })
    .from(storedFile)
    .innerJoin(dingtalkUpload, eq(dingtalkUpload.fileId, storedFile.id))
    .leftJoin(fileCopy, eq(fileCopy.fileId, storedFile.id))
    .where(
      and(
        eq(dingtalkUpload.status, 'uploaded'),
        isNull(storedFile.archivedAt),
        isNotNull(storedFile.objectKey),
        'fileId' in which
          ? eq(storedFile.id, which.fileId)
          : 'afterId' in which
            ? which.afterId
              ? gt(storedFile.id, which.afterId)
              : undefined
            : and(
                isNull(fileCopy.removedAt),
                sql`${quietSince} < ${which.before.toISOString()}::timestamptz`,
              ),
      ),
    )
    .orderBy(...('before' in which ? [quietSince] : []), storedFile.id)
    .limit('fileId' in which ? 1 : which.limit);
}

export async function saveCopy(tx: Tx, row: typeof fileCopy.$inferInsert) {
  await tx.insert(fileCopy).values(row).onConflictDoUpdate({ target: fileCopy.fileId, set: row });
}

/** D-46 audit: the dentry ids already known, so a second link run skips them. */
export async function knownDentries(tx: Tx, ids: readonly string[]) {
  if (ids.length === 0) return new Set<string>();
  const rows = await tx
    .select({ id: storedFile.dingtalkDentryId })
    .from(storedFile)
    .where(inArray(storedFile.dingtalkDentryId, [...ids]));
  return new Set(rows.flatMap((r) => (r.id ? [r.id] : [])));
}

/** The active sites among these ids, with their client. */
export async function activeSitesOf(tx: Tx, ids: readonly string[]) {
  if (ids.length === 0) return [];
  return tx
    .select({ id: site.id, clientId: site.clientId })
    .from(site)
    .where(and(inArray(site.id, [...ids]), isNull(site.archivedAt)));
}

export async function pendingFiles(
  tx: Tx,
  ids?: readonly string[],
): Promise<{ kind: string; id: string; clientId: string; siteId: string | null; label: string }[]> {
  const rows = await tx
    .select({
      id: storedFile.id,
      clientId: storedFile.clientId,
      siteId: storedFile.siteId,
      label: sql<string>`${storedFile.originalName}`,
    })
    .from(storedFile)
    .where(
      ids
        ? inArray(storedFile.id, [...ids])
        : and(isNull(storedFile.confirmedAt), isNull(storedFile.archivedAt)),
    );
  return rows.map((r) => ({ kind: 'file', ...r }));
}

/** MI-5: the active files sent for one form, oldest first; the market sees only those of its link (0061). */
export async function filesOfForm(tx: Tx, requestId: string) {
  const rows = await tx
    .select()
    .from(storedFile)
    .where(
      and(
        eq(storedFile.ownerType, 'form_request'),
        eq(storedFile.ownerId, requestId),
        isNull(storedFile.archivedAt),
      ),
    )
    .orderBy(asc(storedFile.createdAt));
  return rows.map((f) => ({
    id: f.id,
    fieldId: f.fieldId,
    name: f.originalName,
    sizeBytes: f.sizeBytes,
    sha256: f.sha256,
    confirmed: f.confirmedAt !== null,
  }));
}

/** Every file people outside sent for a form or a job, the ones taken back too: these stay in the store. */
export function outsideFilesSent(tx: Tx, ownerId: string) {
  return tx.$count(
    storedFile,
    and(eq(storedFile.ownerId, ownerId), inArray(storedFile.uploadedVia, ['market_link', 'partner'])),
  );
}

/** PC AC4: the active files installers sent for one job, newest first. */
export function visitFilesOfJob(tx: Tx, jobId: string) {
  return tx
    .select()
    .from(storedFile)
    .where(
      and(
        eq(storedFile.ownerType, 'installer_job'),
        eq(storedFile.ownerId, jobId),
        eq(storedFile.uploadedVia, 'partner'),
        isNull(storedFile.archivedAt),
      ),
    )
    .orderBy(desc(storedFile.createdAt), storedFile.id);
}
