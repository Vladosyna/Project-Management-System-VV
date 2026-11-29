// forms repository — the only place in this module that touches tables.
import {
  and,
  client,
  eq,
  formField,
  formRequest,
  formTemplate,
  isNull,
  programme,
  site,
  type Tx,
} from '@ocs/db';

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
