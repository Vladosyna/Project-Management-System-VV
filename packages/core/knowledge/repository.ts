// The wiki's tables (0091, 0092, D-96). RLS: staff and system only.
import {
  and,
  asc,
  authUser,
  desc,
  eq,
  isNull,
  sql,
  wikiArticle,
  wikiArticleVersion,
  wikiPicture,
  type Tx,
} from '@ocs/db';

export { WIKI_SECTIONS } from '@ocs/db';

const inForce = and(
  eq(wikiArticleVersion.articleId, wikiArticle.id),
  eq(wikiArticleVersion.version, wikiArticle.version),
);

/** Every article with its text in force, by title. A wiki of a team is some hundreds of texts: read whole. */
export async function everyArticle(tx: Tx) {
  return tx
    .select({
      id: wikiArticle.id,
      title: wikiArticle.title,
      version: wikiArticle.version,
      section: wikiArticleVersion.section,
      deviceModel: wikiArticleVersion.deviceModel,
      body: wikiArticleVersion.body,
      savedAt: wikiArticleVersion.savedAt,
      savedBy: authUser.name,
    })
    .from(wikiArticle)
    .innerJoin(wikiArticleVersion, inForce)
    .leftJoin(authUser, eq(authUser.id, wikiArticleVersion.savedBy))
    .where(isNull(wikiArticle.archivedAt))
    .orderBy(asc(sql`lower(${wikiArticle.title})`));
}

/** Every title an article in force has had, oldest first: a link to a renamed article still leads there. */
export async function everyTitle(tx: Tx) {
  return tx
    .select({ id: wikiArticle.id, title: wikiArticleVersion.title })
    .from(wikiArticleVersion)
    .innerJoin(wikiArticle, eq(wikiArticleVersion.articleId, wikiArticle.id))
    .where(isNull(wikiArticle.archivedAt))
    .orderBy(asc(wikiArticleVersion.savedAt));
}

export async function versionsOf(tx: Tx, articleId: string) {
  return tx
    .select({
      version: wikiArticleVersion.version,
      title: wikiArticleVersion.title,
      section: wikiArticleVersion.section,
      deviceModel: wikiArticleVersion.deviceModel,
      body: wikiArticleVersion.body,
      summary: wikiArticleVersion.summary,
      savedAt: wikiArticleVersion.savedAt,
      savedBy: authUser.name,
    })
    .from(wikiArticleVersion)
    .leftJoin(authUser, eq(authUser.id, wikiArticleVersion.savedBy))
    .where(eq(wikiArticleVersion.articleId, articleId))
    .orderBy(desc(wikiArticleVersion.version));
}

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

export async function insertPicture(tx: Tx, row: typeof wikiPicture.$inferInsert): Promise<void> {
  await tx.insert(wikiPicture).values(row);
}

export async function pictureById(tx: Tx, id: string) {
  return (await tx.select().from(wikiPicture).where(eq(wikiPicture.id, id)))[0];
}
