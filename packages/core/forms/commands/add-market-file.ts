// forms.marketFile.add — MI-5 (D-37 decision 1, D-46): a named person of the market sends a photo or file for a question
// of one store's form: a file asked for, or the evidence of a checklist item (D-70). It waits for a person at Vionvision
// to confirm it. A file asked for counts as included once the first one is there. On a submitted form it is a revision, to be reviewed (D-37 decision 5).
import { z } from 'zod';
import { addOutsideFile, outsideFilesSent } from '../../files/index.ts';
import { Conflict, defineCommand, NotFound, RuleViolation } from '../../kernel/index.ts';
import { writeAnswers } from '../answers.ts';
import { marketFilePolicy } from '../market-link.config.ts';
import { formsPermissions } from '../permissions.ts';
import { filesOfRequest, isIncluded, marketFileField } from '../market-files.ts';
import { lockRequest } from '../repository.ts';
import { fileChange } from '../revisions.ts';

export const addMarketFile = defineCommand({
  name: 'forms.marketFile.add',
  permission: formsPermissions.addMarketFile,
  input: z.object({
    requestId: z.uuid(),
    field: z.string().min(1).max(60),
    objectKey: z.string().trim().min(1).max(500),
    sha256: z.string().regex(/^[0-9a-f]{64}$/),
    sizeBytes: z.number().int().positive().max(marketFilePolicy.maxBytes),
    mimeType: z.string().min(1).max(200),
    originalName: z.string().trim().min(1).max(255),
  }),
  describe: (i) => `Market sends a file for ${i.field} on request ${i.requestId}`,
  handle: async (ctx, i) => {
    const request = await lockRequest(ctx.tx, i.requestId);
    if (!request) throw new NotFound('form_request', i.requestId);
    const field = await marketFileField(ctx.tx, request, i.field);
    if (!field) throw new NotFound('form_field', i.field);
    const files = await filesOfRequest(ctx.tx, request.id);
    const here = files.filter((f) => f.fieldId === field.id);
    const sent = await outsideFilesSent(ctx.tx, request.id);
    const { perQuestion, perForm, sentPerForm } = marketFilePolicy;
    if (here.length >= perQuestion || files.length >= perForm || sent >= sentPerForm)
      throw new RuleViolation(marketFilePolicy.cite, 'too many files here; send them as one zip');
    if (here.some((f) => f.sha256 === i.sha256)) throw new Conflict('this file is already here');
    const { requestId, field: key, ...stored } = i;
    const row = await addOutsideFile(ctx, {
      ...stored,
      clientId: request.clientId,
      siteId: request.siteId,
      requestId,
      fieldId: field.id,
      sopFolder: marketFilePolicy.sopFolder,
    });
    const include = field.type === 'attachment_slot' && !(await isIncluded(ctx.tx, request.id, field.id));
    const answers = include ? [{ field, value: { status: 'included' } }] : [];
    await writeAnswers(ctx, request, answers, 'link', undefined, [fileChange(field, i.originalName, true)]);
    ctx.emit('forms.marketFile.added', { requestId, field: key, fileId: row.id }, request.clientId);
    return {
      result: { id: row.id },
      audit: {
        objectType: 'stored_file',
        objectId: row.id,
        clientId: request.clientId,
        before: null,
        after: row,
      },
    };
  },
});
