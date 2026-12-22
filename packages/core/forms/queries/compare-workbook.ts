// forms.marketWorkbook.compare — MI-6 (market-input-in-ocs.md §2 channel 2, E10 "dry-run diff"): what a workbook returned
// by a market would change, store by store, before anything is saved. The file is the one OCS gave out
// (forms.marketWorkbook.read), filled in. A cell counts only when it differs from the submission the file was made
// from, so an answer given on the link meanwhile is not undone; a change on top of such a newer answer is marked. An
// empty cell changes nothing. What cannot be read is listed, never guessed. Stores nothing.
import { z } from 'zod';
import { defineQuery, type QueryContext } from '../../kernel/index.ts';
import { answerFromText, plainAnswer } from '../answer-text.ts';
import { checkAnswers } from '../answers.ts';
import { overrideOf, requirementOf } from '../overrides.ts';
import { formsPermissions } from '../permissions.ts';
import {
  currentAnswersOf,
  fieldsOfTemplate,
  latestSubmissions,
  overridesFor,
  revisionsOf,
} from '../repository.ts';
import { isSheetOf, WORKBOOK_COLUMNS } from '../workbook-sheet.ts';

type Why = 'sheet_unknown' | 'store_unknown' | 'store_twice' | 'question_unknown' | 'not_readable';
interface Problem {
  readonly sheet: string;
  readonly projectId: string | null;
  readonly question: string | null;
  readonly text: string | null;
  readonly why: Why;
}
interface Change {
  readonly field: string;
  readonly label: string;
  readonly was: unknown;
  readonly value: unknown;
  readonly from: string;
  readonly to: string;
  /** The answer changed in OCS after the file was made. */
  readonly newer: boolean;
}
type Form = Awaited<ReturnType<typeof latestSubmissions>>[number];

/** The market's questions on one store's form, with the answers now and as frozen in the file's submission. */
async function openForm(
  ctx: QueryContext,
  form: Form,
  clientId: string,
  countryCode: string,
  submission: string,
) {
  const all = (await fieldsOfTemplate(ctx.tx, form.templateId, form.siteId)).filter(
    (f) => f.archivedAt === null && f.answeredBy === 'market',
  );
  const store = { id: form.siteId, clientId, countryCode };
  const overrides = await overridesFor(
    ctx.tx,
    store,
    all.map((f) => f.id),
  );
  const revision = Number(/^R(\d+)\b/.exec(submission)?.[1] ?? 0);
  const frozen = (await revisionsOf(ctx.tx, form.requestId)).find((r) => r.revision === revision);
  return {
    fields: all.filter((f) => requirementOf(f.requirement, overrideOf(f.id, store.id, overrides)) !== null),
    current: new Map((await currentAnswersOf(ctx.tx, form.requestId)).map((a) => [a.fieldId, a.value])),
    base: new Map(
      ((frozen?.answers ?? []) as { fieldId: string; value: unknown }[]).map((a) => [a.fieldId, a.value]),
    ),
  };
}

export const compareWorkbook = defineQuery({
  name: 'forms.marketWorkbook.compare',
  permission: formsPermissions.compareWorkbook,
  input: z.object({
    clientId: z.uuid(),
    countryCode: z.string().regex(/^[A-Z]{2}$/),
    /** Every cell as text; a date cell as YYYY-MM-DD. */
    sheets: z
      .array(
        z.object({
          name: z.string().max(100),
          rows: z.array(z.array(z.string().max(5000)).max(400)).max(1001),
        }),
      )
      .max(20),
  }),
  handle: async (ctx, i) => {
    const forms = await latestSubmissions(ctx.tx, i.clientId, i.countryCode);
    const problems: Problem[] = [];
    const stores: {
      requestId: string;
      projectId: string;
      store: string;
      form: string;
      changes: Change[];
    }[] = [];
    const seen = new Set<string>();
    for (const sheet of i.sheets) {
      const report = (why: Why, more: Partial<Problem> = {}) =>
        problems.push({ sheet: sheet.name, projectId: null, question: null, text: null, ...more, why });
      const [head = [], ...rows] = sheet.rows;
      const here = forms.filter((f) =>
        isSheetOf(sheet.name, `${f.templateName} v${String(f.templateVersion)}`),
      );
      if (here.length === 0 || head[0] !== WORKBOOK_COLUMNS[0]) {
        if (sheet.rows.length > 0) report('sheet_unknown');
        continue;
      }
      for (const row of rows) {
        const projectId = (row[0] ?? '').trim();
        if (row.every((c) => c.trim() === '')) continue;
        // A cut sheet name can fit two forms of one store: then it is not clear which, and neither is touched.
        const mine = here.filter((f) => f.projectId === projectId);
        const [form] = mine;
        if (!form || mine.length > 1) {
          report('store_unknown', { projectId });
          continue;
        }
        if (seen.has(form.requestId)) {
          report('store_twice', { projectId });
          continue;
        }
        seen.add(form.requestId);
        const { fields, current, base } = await openForm(ctx, form, i.clientId, i.countryCode, row[3] ?? '');
        const changes: Change[] = [];
        for (const [n, label] of head.entries()) {
          const text = (row[n] ?? '').trim();
          if (n < WORKBOOK_COLUMNS.length || text === '') continue;
          const named = fields.filter((f) => f.labelEn.trim() === label.trim());
          const [field] = named;
          if (!field || named.length > 1) {
            report('question_unknown', { projectId, question: label, text });
            continue;
          }
          const written = (values: ReadonlyMap<string, unknown>) =>
            plainAnswer(field.type, values.get(field.id)).trim();
          if (text === written(base) || text === written(current)) continue;
          const value = answerFromText(field.type, (field.options ?? []) as string[], text);
          const { valid } = checkAnswers([field], [{ field: field.key, value }]);
          if (!valid[0]) {
            report('not_readable', { projectId, question: label, text });
            continue;
          }
          changes.push({
            field: field.key,
            label,
            was: current.get(field.id) ?? null,
            value: valid[0].value,
            from: written(current),
            to: plainAnswer(field.type, valid[0].value),
            newer: written(current) !== written(base),
          });
        }
        if (changes.length > 0)
          stores.push({
            requestId: form.requestId,
            projectId,
            store: form.store,
            form: form.templateName,
            changes,
          });
      }
    }
    return { stores, problems };
  },
});
