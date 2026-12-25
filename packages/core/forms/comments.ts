// forms — comments under a question (D-37, market-input-in-ocs.md §1): the market's and Vionvision's, as in the two comment
// columns of the market's file. Both sides read them, so staff write them for the client's eyes; only for questions the
// market answers. Shared by the comment commands and the review of a submitted form.
import { type CommandContext, ValidationFailed } from '../kernel/index.ts';
import { refusePartnerName } from '../org/index.ts';
import { fieldsOfTemplate, insertComments, marketFields } from './repository.ts';

export async function writeComments(
  ctx: CommandContext,
  request: { id: string; clientId: string; templateId: string; siteId: string },
  side: 'market' | 'vionvision',
  comments: readonly { field: string; body: string }[],
) {
  if (comments.length === 0) return [];
  if (side === 'vionvision') await refusePartnerName(ctx.tx, ...comments.map((c) => c.body));
  const fields =
    side === 'market'
      ? await marketFields(ctx.tx, request.templateId, request.siteId)
      : (await fieldsOfTemplate(ctx.tx, request.templateId, request.siteId)).filter(
          (f) => f.archivedAt === null && f.answeredBy === 'market',
        );
  const rows = comments.map((c, n) => {
    const field = fields.find((f) => f.key === c.field);
    if (!field)
      throw new ValidationFailed([
        { path: `comments.${String(n)}`, message: 'not a question of the market' },
      ]);
    return {
      id: ctx.newId(),
      clientId: request.clientId,
      requestId: request.id,
      fieldId: field.id,
      side,
      body: c.body,
      authorId: ctx.actor.id,
      createdAt: ctx.now,
    };
  });
  await insertComments(ctx.tx, rows);
  return rows;
}
