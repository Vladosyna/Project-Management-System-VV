// forms.marketWorkbook.read — MI-6 (market-input-in-ocs.md §2 channel 2 "Excel export (record and fallback only)"): what
// one client's market has submitted, for a workbook a person gives to the client: per form version, one row per store and
// one column per question. Each store's latest submission as it was frozen; one not submitted yet has no answers. Only
// the market's own questions: nothing internal (as forms.revision.read).
import { z } from 'zod';
import { defineQuery, NotFound } from '../../kernel/index.ts';
import { plainAnswer } from '../answer-text.ts';
import { formsPermissions } from '../permissions.ts';
import { clientShortCode, fieldsOfTemplate, latestSubmissions } from '../repository.ts';

interface Form {
  readonly name: string;
  readonly questions: Map<string, { readonly order: number; readonly label: string }>;
  readonly stores: {
    readonly projectId: string;
    readonly store: string;
    readonly city: string;
    readonly revision: number | null;
    readonly at: string | null;
    readonly answers: ReadonlyMap<string, string>;
  }[];
}

export const marketWorkbook = defineQuery({
  name: 'forms.marketWorkbook.read',
  permission: formsPermissions.marketWorkbook,
  input: z.object({ clientId: z.uuid(), countryCode: z.string().regex(/^[A-Z]{2}$/) }),
  handle: async (ctx, i) => {
    const client = await clientShortCode(ctx.tx, i.clientId);
    if (!client) throw new NotFound('client', i.clientId);
    const forms = new Map<string, Form>();
    for (const r of await latestSubmissions(ctx.tx, i.clientId, i.countryCode)) {
      const form: Form = forms.get(r.templateId) ?? {
        name: `${r.templateName} v${String(r.templateVersion)}`,
        questions: new Map(),
        stores: [],
      };
      forms.set(r.templateId, form);
      const frozen = new Map(
        ((r.answers ?? []) as { fieldId: string; value: unknown }[]).map((a) => [a.fieldId, a.value]),
      );
      const answers = new Map<string, string>();
      for (const f of await fieldsOfTemplate(ctx.tx, r.templateId, r.siteId)) {
        if (f.answeredBy !== 'market') continue;
        // An archived question is a column only where somebody answered it.
        if (f.archivedAt === null || frozen.has(f.id))
          form.questions.set(f.id, { order: f.sortOrder, label: f.labelEn });
        if (frozen.has(f.id)) answers.set(f.id, plainAnswer(f.type, frozen.get(f.id)));
      }
      form.stores.push({
        projectId: r.projectId,
        store: r.store,
        city: r.city,
        revision: r.revision,
        at: r.submittedAt?.toISOString() ?? null,
        answers,
      });
    }
    return {
      client,
      countryCode: i.countryCode,
      // A form without a question for the market is not in its workbook.
      forms: [...forms.values()]
        .filter((form) => form.questions.size > 0)
        .map((form) => {
          const questions = [...form.questions].sort(([, a], [, b]) => a.order - b.order);
          return {
            name: form.name,
            questions: questions.map(([, q]) => q.label),
            stores: form.stores.map(({ answers, ...s }) => ({
              ...s,
              answers: questions.map(([id]) => answers.get(id) ?? ''),
            })),
          };
        }),
    };
  },
});
