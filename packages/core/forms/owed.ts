// What the market still owes on its open forms (R34, R35, R38, R39), for the hourly alert run (lifecycle.formReminders).
import { ChecklistValue } from './checklist.ts';
import { formView } from './form-view.ts';
import { overrideOf, requirementOf } from './overrides.ts';
import {
  answerHistory,
  currentAnswersOf,
  fieldsOfTemplate,
  openForms,
  openMarketLinks,
  overridesFor,
  returnedAt,
  type Tx,
} from './repository.ts';

/** The day something is promised for: a file "to be provided", or a checklist item that comes later. */
export function promisedFor(type: string, value: unknown): string | null {
  if (type === 'checklist_item') return ChecklistValue.safeParse(value).data?.later?.on ?? null;
  if (type !== 'attachment_slot') return null;
  const v = value as { status?: string; on?: string } | undefined;
  return v?.status === 'to_be_provided' ? (v.on ?? null) : null;
}

/** Every open form with when it was sent and returned, what the market has not answered and what it promised. */
export async function owedForms(tx: Tx, now: Date) {
  const forms = await openForms(tx);
  const links = await openMarketLinks(tx, now);
  const returns = await returnedAt(
    tx,
    forms.filter((f) => f.status === 'returned').map((f) => f.id),
  );
  const history = await answerHistory(
    tx,
    forms.map((f) => f.id),
  );
  const owed = [];
  for (const f of forms) {
    const store = { id: f.siteId, clientId: f.clientId, countryCode: f.countryCode };
    const all = (await fieldsOfTemplate(tx, f.templateId, f.siteId)).filter((x) => x.archivedAt === null);
    const overrides = await overridesFor(
      tx,
      store,
      all.map((x) => x.id),
    );
    const fields = all.flatMap((x) => {
      const requirement = requirementOf(x.requirement, overrideOf(x.id, store.id, overrides));
      return requirement === null ? [] : [{ ...x, requirement: requirement as typeof x.requirement }];
    });
    const view = formView(fields, await currentAnswersOf(tx, f.id));
    // A form Vionvision fills in itself was never sent to the market.
    const forMarket = fields.some((x) => x.answeredBy === 'market');
    const link = links.find((l) => l.clientId === f.clientId && l.countryCode === f.countryCode);
    owed.push({
      requestId: f.id,
      siteId: f.siteId,
      revision: f.revision,
      notStarted: f.status === 'not_started',
      /** Null while the market has no working link: nothing was sent. */
      sentAt: link && forMarket ? new Date(Math.max(link.createdAt.getTime(), f.createdAt.getTime())) : null,
      returnedAt: f.status === 'returned' ? (returns.get(f.id) ?? null) : null,
      missing: view.fields
        .filter((x) => x.answeredBy === 'market' && view.missing.includes(x.key))
        .map(({ key, labelEn, type, dueOffset }) => ({ key, labelEn, type, dueOffset })),
      promised: view.fields.flatMap((x) => {
        const on = x.applies ? promisedFor(x.type, x.answer?.value) : null;
        return on ? [{ labelEn: x.labelEn, on }] : [];
      }),
      /** Every day ever promised on this form, so that a kept or moved promise clears its reminder. */
      promisedDays: [
        ...new Set(
          history.filter((a) => a.requestId === f.id).flatMap((a) => promisedFor(a.type, a.value) ?? []),
        ),
      ],
    });
  }
  return owed;
}
