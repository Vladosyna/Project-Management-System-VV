// cases repository — the only place in this module that touches tables (RLS 0037: staff all; clients their own
// client-visible cases through the client projection only).
import {
  and,
  asc,
  authUser,
  CASE_TYPES,
  caseDevice,
  client,
  eq,
  isNull,
  site,
  supportCase,
  workItem,
  type Tx,
} from '@ocs/db';

export { CASE_TYPES };
export type CaseRow = typeof supportCase.$inferSelect;
export const caseNumber = (n: number) => `CS-${String(n).padStart(4, '0')}`;

export async function activeClient(tx: Tx, id: string) {
  return (
    await tx
      .select({ id: client.id })
      .from(client)
      .where(and(eq(client.id, id), isNull(client.archivedAt)))
  )[0];
}
export async function activeSite(tx: Tx, id: string) {
  return (
    await tx
      .select({ id: site.id, clientId: site.clientId })
      .from(site)
      .where(and(eq(site.id, id), isNull(site.archivedAt)))
  )[0];
}
/** The accountable owner must be an active staff account (case-rules "Objects"). */
export async function isActiveStaff(tx: Tx, userId: string) {
  const rows = await tx
    .select({ kind: authUser.kind })
    .from(authUser)
    .where(and(eq(authUser.id, userId), isNull(authUser.archivedAt)));
  return rows[0]?.kind === 'staff';
}
export async function insertCase(
  tx: Tx,
  row: Omit<typeof supportCase.$inferInsert, 'number'>,
  devices: readonly (typeof caseDevice.$inferInsert)[],
) {
  const [made] = await tx.insert(supportCase).values(row).returning({ number: supportCase.number });
  if (devices.length > 0) await tx.insert(caseDevice).values([...devices]);
  return made?.number ?? 0;
}
export async function caseById(tx: Tx, id: string) {
  return (
    await tx
      .select()
      .from(supportCase)
      .where(and(eq(supportCase.id, id), isNull(supportCase.archivedAt)))
  )[0];
}
export async function devicesOf(tx: Tx, caseId: string) {
  return tx
    .select({ sn: caseDevice.sn })
    .from(caseDevice)
    .where(and(eq(caseDevice.caseId, caseId), isNull(caseDevice.archivedAt)))
    .orderBy(asc(caseDevice.sn));
}
export async function workItemsOf(tx: Tx, caseId: string) {
  return tx
    .select()
    .from(workItem)
    .where(and(eq(workItem.caseId, caseId), isNull(workItem.archivedAt)))
    .orderBy(asc(workItem.number));
}
