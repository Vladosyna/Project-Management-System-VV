// forms.revision.read — MI-6 (D-37 decision 5; market-input-in-ocs.md §3 "for the client's record"): one submission of a
// store's form, as it was frozen, for a file a person gives to the client. So only the market's own questions, the
// market's people by name and their reasons: no internal answer, staff name or reason of staff.
import { z } from 'zod';
import { defineQuery, NotFound } from '../../kernel/index.ts';
import { plainAnswer } from '../answer-text.ts';
import { formsPermissions } from '../permissions.ts';
import { contributorNames, fieldsOfTemplate, requestWithTemplate, revisionsOf } from '../repository.ts';
import type { FieldChange } from '../revisions.ts';

export const revisionFile = defineQuery({
  name: 'forms.revision.read',
  permission: formsPermissions.revisionFile,
  input: z.object({ requestId: z.uuid(), revision: z.coerce.number().int().min(1) }),
  handle: async (ctx, i) => {
    const req = await requestWithTemplate(ctx.tx, i.requestId);
    if (!req) throw new NotFound('form_request', i.requestId);
    const frozen = (await revisionsOf(ctx.tx, req.id)).find((r) => r.revision === i.revision);
    if (!frozen) throw new NotFound('form_revision', `${req.id} R${String(i.revision)}`);
    // Archived ones too: a question asked then stays in the record.
    const asked = (await fieldsOfTemplate(ctx.tx, req.templateId, req.siteId)).filter(
      (f) => f.answeredBy === 'market',
    );
    const byId = new Map(asked.map((f) => [f.id, f]));
    const answers = new Map(
      (frozen.answers as { fieldId: string; value: unknown }[]).map((a) => [a.fieldId, a.value]),
    );
    const byMarket = frozen.submittedVia === 'link';
    const names = await contributorNames(ctx.tx, byMarket ? [frozen.submittedBy] : []);
    return {
      projectId: req.projectId,
      store: req.siteName,
      city: req.cityName,
      form: `${req.templateName} v${String(req.templateVersion)}`,
      revision: frozen.revision,
      at: frozen.submittedAt.toISOString(),
      by: byMarket ? (names.get(frozen.submittedBy) ?? 'The market') : 'Vionvision',
      answers: asked.flatMap((f) =>
        answers.has(f.id)
          ? [{ section: f.section, question: f.labelEn, answer: plainAnswer(f.type, answers.get(f.id)) }]
          : [],
      ),
      changes: (frozen.changedFields as FieldChange[]).flatMap((c) => {
        const f = byId.get(c.fieldId);
        return f
          ? [
              {
                question: f.labelEn,
                before: plainAnswer(f.type, c.old),
                after: c.file
                  ? `${c.file.added ? 'File added' : 'File taken back'}: ${c.file.name}`
                  : plainAnswer(f.type, c.new),
                reason: byMarket ? (c.reason ?? '') : '',
              },
            ]
          : [];
      }),
    };
  },
});
