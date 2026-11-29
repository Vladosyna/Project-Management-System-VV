// forms repository — the only place in this module that touches tables.
import { and, client, eq, formField, formTemplate, isNull, programme, type Tx } from '@ocs/db';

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
