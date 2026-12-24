// The wiki's tables (0091, D-96). RLS: staff and system only.
import { and, eq, isNull, sql, wikiArticle, wikiArticleVersion, type Tx } from '@ocs/db';

export { WIKI_SECTIONS } from '@ocs/db';

const inForce = and(
  eq(wikiArticleVersion.articleId, wikiArticle.id),
  eq(wikiArticleVersion.version, wikiArticle.version),
);

/** The article with its text in force, held until the end of the transaction; undefined when it is not in the wiki. */
export async function lockArticle(tx: Tx, id: string) {
  const [row] = await tx
    .select({
      id: wikiArticle.id,
      title: wikiArticle.title,
      version: wikiArticle.version,
      section: wikiArticleVersion.section,
      deviceModel: wikiArticleVersion.deviceModel,
      body: wikiArticleVersion.body,
    })
    .from(wikiArticle)
    .innerJoin(wikiArticleVersion, inForce)
    .where(and(eq(wikiArticle.id, id), isNull(wikiArticle.archivedAt)))
    .for('update', { of: wikiArticle });
  return row;
}

/** Whether another article in force has this title. */
export async function titleTaken(tx: Tx, title: string, exceptId: string | undefined): Promise<boolean> {
  const rows = await tx
    .select({ id: wikiArticle.id })
    .from(wikiArticle)
    .where(and(eq(sql`lower(${wikiArticle.title})`, title.toLowerCase()), isNull(wikiArticle.archivedAt)));
  return rows.some((r) => r.id !== exceptId);
}

export async function writeVersion(tx: Tx, row: typeof wikiArticleVersion.$inferInsert): Promise<void> {
  const { articleId: id, title, version } = row;
  if (version === 1) await tx.insert(wikiArticle).values({ id, title, version, createdAt: row.savedAt });
  else await tx.update(wikiArticle).set({ title, version }).where(eq(wikiArticle.id, id));
  await tx.insert(wikiArticleVersion).values(row);
}

export async function archiveArticleRow(tx: Tx, id: string, archivedAt: Date): Promise<void> {
  await tx.update(wikiArticle).set({ archivedAt }).where(eq(wikiArticle.id, id));
}
