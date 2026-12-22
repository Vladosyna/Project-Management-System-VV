// forms.request.read — MI-1 (D-37): a store's Market Input form for staff. Every active field of the request's
// template, in order, with its current answer and whether it applies: a conditional field applies while the earlier
// field applies and its current answer equals the named one (a chain), and then it is required. Progress is "x of y
// required" answered; the missing required fields are listed first. TBC and an attachment "to be provided" are not
// answers yet: they count as missing and are also listed apart, for chasing (Vlad, 1 Dec on PR 255). Read-only.
import { z } from 'zod';
import { defineQuery, NotFound } from '../../kernel/index.ts';
import { formView } from '../form-view.ts';
import { filesOfRequest, filesUnder } from '../market-files.ts';
import { formsPermissions } from '../permissions.ts';
import { overrideOf, requirementOf } from '../overrides.ts';
import { submittedForms } from '../recheck.ts';
import {
  commentsOf,
  contributorNames,
  currentAnswersOf,
  fieldsOfTemplate,
  overridesFor,
  requestWithTemplate,
  revisionsOf,
} from '../repository.ts';
import { type FieldChange, isSubmitted } from '../revisions.ts';

export const requestForm = defineQuery({
  name: 'forms.request.read',
  permission: formsPermissions.requestForm,
  input: z.object({ requestId: z.uuid() }),
  handle: async (ctx, i) => {
    const req = await requestWithTemplate(ctx.tx, i.requestId);
    if (!req) throw new NotFound('form_request', i.requestId);
    const all = (await fieldsOfTemplate(ctx.tx, req.templateId, req.siteId)).filter(
      (f) => f.archivedAt === null,
    );
    const store = { id: req.siteId, clientId: req.clientId, countryCode: req.countryCode };
    const overrides = await overridesFor(
      ctx.tx,
      store,
      all.map((f) => f.id),
    );
    // D-37 decision 4: a field switched off for the store or its market is not part of its form; listed apart.
    const fields: typeof all = [];
    const off: {
      key: string;
      labelEn: string;
      labelZh: string;
      scope: 'store' | 'market' | 'client';
      reason: string;
    }[] = [];
    for (const f of all) {
      const o = overrideOf(f.id, store.id, overrides);
      const requirement = requirementOf(f.requirement, o) as typeof f.requirement | null;
      if (requirement !== null) fields.push({ ...f, requirement });
      else if (o)
        off.push({
          key: f.key,
          labelEn: f.labelEn,
          labelZh: f.labelZh,
          scope: o.siteId ? 'store' : o.countryCode ? 'market' : 'client',
          reason: o.reason,
        });
    }
    const files = await filesOfRequest(ctx.tx, req.id);
    const comments = await commentsOf(ctx.tx, req.id);
    const revisions = await revisionsOf(ctx.tx, req.id);
    // The market's people by name; staff are "Vionvision" here.
    const names = await contributorNames(ctx.tx, [
      ...comments.filter((c) => c.side === 'market').map((c) => c.authorId),
      ...revisions.filter((r) => r.submittedVia === 'link').map((r) => r.submittedBy),
    ]);
    const view = formView(fields, await currentAnswersOf(ctx.tx, req.id));
    return {
      id: req.id,
      siteId: req.siteId,
      status: req.status,
      dueOn: req.dueOn,
      revision: req.currentRevision,
      template: { name: req.templateName, version: req.templateVersion },
      off,
      ...view,
      // What the market sent for each question (MI-5), for a person to check and confirm (D-46).
      fields: view.fields.map(({ id, ...f }) => ({
        ...f,
        files: filesUnder(files, id),
        comments: comments
          .filter((c) => c.fieldId === id)
          .map((c) => ({
            id: c.id,
            side: c.side,
            body: c.body,
            at: c.createdAt.toISOString(),
            by: names.get(c.authorId) ?? null,
          })),
      })),
      submitted: isSubmitted(req.status),
      /** R43: what changed since the form was accepted and touches a decision already taken. */
      recheck: (await submittedForms(ctx.tx, req.id)).flatMap((f) =>
        f.waiting ? f.changed.map(({ key, topic }) => ({ key, topic })) : [],
      ),
      /** MI-6: every submission and later change, newest first. */
      revisions: revisions.map((r) => ({
        revision: r.revision,
        at: r.submittedAt.toISOString(),
        via: r.submittedVia,
        by: names.get(r.submittedBy) ?? null,
        changes: (r.changedFields as FieldChange[]).map((c) => ({
          key: c.key,
          old: c.old,
          new: c.new,
          reason: c.reason,
          ...(c.file ? { file: c.file } : {}),
        })),
      })),
    };
  },
});
