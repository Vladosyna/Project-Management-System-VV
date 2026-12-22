// forms.marketFile.takeBack — MI-5: the market takes back a file sent by mistake, until a person at Vionvision confirmed
// it. The file is archived, never deleted (SOP-DEL-02). A file asked for with none left is to be provided again. On a submitted form it is a revision, to be reviewed.
import { z } from 'zod';
import { archiveFile } from '../../files/index.ts';
import { defineCommand, NotFound, RuleViolation } from '../../kernel/index.ts';
import { writeAnswers } from '../answers.ts';
import { filesOfRequest, isIncluded, marketFileField } from '../market-files.ts';
import { formsPermissions } from '../permissions.ts';
import { fieldKeyOf, lockRequest } from '../repository.ts';
import { fileChange } from '../revisions.ts';

export const takeBackMarketFile = defineCommand({
  name: 'forms.marketFile.takeBack',
  permission: formsPermissions.takeBackMarketFile,
  input: z.object({ requestId: z.uuid(), fileId: z.uuid() }),
  describe: (i) => `Market takes back file ${i.fileId}`,
  handle: async (ctx, i) => {
    const request = await lockRequest(ctx.tx, i.requestId);
    if (!request) throw new NotFound('form_request', i.requestId);
    const files = await filesOfRequest(ctx.tx, request.id);
    const file = files.find((f) => f.id === i.fileId);
    if (!file) throw new NotFound('stored_file', i.fileId);
    if (file.confirmed) throw new RuleViolation('D-46 (2)', 'Vionvision has already confirmed this file');
    await archiveFile(ctx, file.id);
    const key = await fieldKeyOf(ctx.tx, file.fieldId);
    const field = await marketFileField(ctx.tx, request, key);
    const last = !files.some((f) => f.id !== file.id && f.fieldId === file.fieldId);
    const open =
      field?.type === 'attachment_slot' && last && (await isIncluded(ctx.tx, request.id, field.id));
    const answers = open ? [{ field, value: { status: 'to_be_provided' } }] : [];
    const change = fileChange({ id: file.fieldId, key }, file.name, false);
    await writeAnswers(ctx, request, answers, 'link', undefined, [change]);
    ctx.emit('forms.marketFile.takenBack', { requestId: request.id, fileId: file.id }, request.clientId);
    return {
      result: { id: file.id },
      audit: {
        objectType: 'stored_file',
        objectId: file.id,
        clientId: request.clientId,
        before: { archivedAt: null },
        after: { archivedAt: ctx.now },
      },
    };
  },
});
