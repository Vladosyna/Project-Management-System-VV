// forms repository — the only place in this module that touches tables.
import { and, eq, formField, formTemplate, type Tx } from '@ocs/db';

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
