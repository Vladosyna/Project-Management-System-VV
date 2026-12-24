// work.openFields.read (Vlad, 24 Dec) — what is not filled in, for one store or a market, in one call: every empty question of
// its forms and every record the store still lacks, with the format, whether it is required, the tool that takes it and whether
// a proposal already waits. An AI agent compares a letter or a file with this list instead of asking field by field.
// Each part is read through its own query and only for roles that may read it; `by` says who may fill it in.
import { z } from 'zod';
import { countryCompliance, siteCommercial } from '../../commercial/index.ts';
import { siteDevices } from '../../devices/index.ts';
import { openProposals, requestForm, siteForms } from '../../forms/index.ts';
import { marketCosts, siteJobs } from '../../installers/index.ts';
import {
  defineQuery,
  grantOf,
  NotFound,
  type PermissionKey,
  type Query,
  type QueryContext,
} from '../../kernel/index.ts';
import { siteLifecycle, storeFacts } from '../../lifecycle/index.ts';
import { siteList } from '../../org/index.ts';
import { siteProposal } from '../../quotations/index.ts';
import { shipmentList } from '../../shipments/index.ts';
import { workPermissions } from '../permissions.ts';
import { listProposals } from '../repository.ts';

/** Stores per page: each one takes a handful of reads. */
const PAGE = 10;
/** The value `forms.answer.propose` takes for each type of question. */
const FORMAT: Readonly<Record<string, string>> = {
  text: 'text',
  email: 'e-mail address',
  date: 'YYYY-MM-DD',
  date_window: '{from, to, note?}, dates YYYY-MM-DD',
  number: 'number, 0 or more',
  yes_no_tbc: 'yes | no | tbc',
  attachment_slot:
    '{status: included | not_included | to_be_provided, on?: the day the market promised, note?}',
  checklist_item:
    '{done: true, evidence} | {done: false, later: {on, blocks}} | {done: false, notApplicable: reason}',
};
const RECORD = 'the fields of the tool';

export interface OpenField {
  readonly key: string;
  readonly label: string;
  readonly format: string;
  readonly required: boolean;
  readonly due: string | null;
  /** Who may fill it in: you, or only a person in OCS. */
  readonly by: 'you' | 'person';
  /** The operation that takes it; a target goes through work.proposal.create. */
  readonly tool: string | null;
  readonly target?: string;
  /** What of the tool's input is known already. */
  readonly input?: Readonly<Record<string, unknown>>;
  /** Proposals for it that wait for a person: do not propose it again. */
  readonly waiting: number;
}
type Store = Awaited<ReturnType<typeof siteList.handle>>[number];

/** An operation and its permission have the same name. */
const holds = (ctx: QueryContext, permission: string) =>
  ctx.actor.roles.some((r) => (grantOf(permission as PermissionKey)?.roles ?? []).includes(r));
/** A part of the list, or null when this role may not read it. */
async function part<S extends z.ZodType, R>(ctx: QueryContext, query: Query<S, R>, input: z.output<S>) {
  return holds(ctx, query.permission) ? await query.handle(ctx, input) : null;
}

/** What is read once per client and market, whatever the number of stores. */
async function shared(ctx: QueryContext, stores: readonly Store[]) {
  const countries = new Map<string, Awaited<ReturnType<typeof countryCompliance.handle>> | null>();
  const costs = new Map<string, Awaited<ReturnType<typeof marketCosts.handle>> | null>();
  for (const s of stores) {
    if (!countries.has(s.clientId))
      countries.set(s.clientId, await part(ctx, countryCompliance, { clientId: s.clientId }));
    const market = `${s.clientId}:${s.countryCode}`;
    if (!costs.has(market))
      costs.set(market, await part(ctx, marketCosts, { clientId: s.clientId, countryCode: s.countryCode }));
  }
  return {
    ...{ countries, costs },
    shipments: await part(ctx, shipmentList, {}),
    proposals: await listProposals(ctx.tx, {}),
  };
}

async function fieldsOf(ctx: QueryContext, s: Store, all: Awaited<ReturnType<typeof shared>>) {
  const { id: siteId, clientId, countryCode } = s;
  const out: OpenField[] = [];
  const mine = all.proposals.filter((p) => p.siteId === siteId);
  const add = (f: Omit<OpenField, 'by' | 'due' | 'waiting'> & Partial<OpenField>) => {
    const may = f.tool !== null && holds(ctx, f.tool);
    out.push({
      due: null,
      by: may ? 'you' : 'person',
      waiting: f.target ? mine.filter((p) => p.targetCommand === f.target).length : 0,
      ...f,
    });
  };
  /** Through work.proposal.create on the store. */
  const propose = (key: string, label: string, target: string, more: Partial<OpenField> = {}) => {
    add({ key, label, format: RECORD, required: true, tool: 'work.proposal.create', target, ...more });
  };

  const forms = await part(ctx, siteForms, { siteId });
  for (const r of forms?.requests ?? []) {
    const form = await part(ctx, requestForm, { requestId: r.id });
    const waiting = (await part(ctx, openProposals, { requestId: r.id })) ?? [];
    for (const f of form?.fields ?? []) {
      if (!f.applies || (f.answer !== null && !f.pending)) continue;
      add({
        ...{ key: `${r.templateName}: ${f.key}`, label: f.labelEn, required: f.required, due: r.dueOn },
        format: f.options ? f.options.join(' | ') : (FORMAT[f.type] ?? f.type),
        ...{ tool: 'forms.answer.propose', input: { requestId: r.id, field: f.key } },
        waiting: waiting.filter((p) => p.field === f.key).length,
      });
    }
  }
  for (const x of forms?.templates ?? [])
    add({
      key: `form: ${x.name}`,
      label: `Form not opened: ${x.name}`,
      format: '',
      required: false,
      tool: null,
    });

  if (!s.pmId) add({ key: 'pm', label: 'Project manager', format: '', required: true, tool: null });
  if ((await part(ctx, siteProposal, { siteId }))?.active === null)
    propose('plan', 'Installation plan: models and counts', 'quotations.proposal.save');
  const date = (await part(ctx, storeFacts, { siteId }))?.find((f) => f.fact === 'installation_date');
  if (date?.used === null)
    add({
      ...{ key: 'installation_date', label: 'Planned installation date', format: 'YYYY-MM-DD' },
      ...{ required: true, tool: 'lifecycle.storeFact.record', input: { siteId, fact: 'installation_date' } },
      waiting: date.statements.filter((x) => x.settledAt === null).length,
    });

  const life = await part(ctx, siteLifecycle, { siteId });
  const done = new Set(life?.steps.map((x) => x.step));
  const base = (life?.baseSteps ?? []).filter((x) => !(life?.optionalSteps as string[]).includes(x));
  /** The steps missed on the way and the next one: later ones are not open yet. */
  const last = base.findLastIndex((x) => done.has(x));
  for (const step of base.slice(0, last + 2).filter((x) => !done.has(x)))
    propose(`step: ${step}`, `Project step: ${step}`, 'lifecycle.step.record', {
      input: { siteId, step },
      waiting: mine.filter((p) => (p.input as { step?: string }).step === step).length,
      // D-79: with open items it is a person's decision; recorded with "installed" afterwards, D-90.
      ...(step === 'go_no_go' ? { by: 'person' as const } : {}),
    });

  const records = await part(ctx, siteCommercial, { siteId });
  const country = all.countries.get(clientId);
  const inCountry = (kind: string) =>
    country?.records.some((r) => r.kind === kind && r.countryCode === countryCode) === true;
  if (records) {
    const lacks = (kind: string) => !records.some((r) => r.kind === kind);
    for (const [kind, label] of [
      ['client_quote', 'Quotation to the client'],
      ['client_po', 'Client PO'],
      ['client_invoice', 'Invoice to the client'],
      ['dpia', 'DPIA'],
    ] as const)
      if (lacks(kind) && !(kind === 'dpia' && inCountry('dpia')))
        add({
          ...{ key: kind, label, format: RECORD, tool: 'commercial.record.propose', input: { siteId, kind } },
          // An invoice follows the acceptance (R5).
          required: kind !== 'client_invoice' || done.has('accepted'),
        });
  }
  if (country && !inCountry('lpa'))
    add({
      ...{ key: 'lpa', label: `LPA for ${countryCode}`, format: RECORD, required: false },
      ...{ tool: 'commercial.country.propose', input: { clientId, countryCode, kind: 'lpa' } },
    });

  const jobs = await part(ctx, siteJobs, { siteId });
  const market = all.costs.get(`${clientId}:${countryCode}`);
  const cost = market?.stores.find((x) => x.siteId === siteId);
  /** Of the market: which stores an unconfirmed document covers is in the document itself. */
  const unconfirmed = (kind: string) =>
    market?.documents.filter((d) => d.kind === kind && !d.confirmed).length ?? 0;
  if (jobs && !cost?.quotedEur && !jobs.some((j) => j.quotes.length > 0))
    add({
      ...{ key: 'installer_quote', label: 'Installer quote', format: RECORD, required: true },
      ...{ tool: 'installers.document.propose', input: { clientId, countryCode, kind: 'quote' } },
      waiting: unconfirmed('quote'),
    });
  if (jobs && done.has('installed') && !cost?.invoicedEur && !jobs.some((j) => j.invoices.length > 0))
    add({
      ...{ key: 'installer_invoice', label: 'Installer invoice', format: RECORD, required: true },
      ...{ tool: 'installers.document.propose', input: { clientId, countryCode, kind: 'invoice' } },
      waiting: unconfirmed('invoice'),
    });
  const sent = all.shipments?.filter((x) => x.siteIds.includes(siteId));
  if (sent?.length === 0)
    add({
      ...{ key: 'shipment', label: 'Shipment of the devices', format: RECORD, required: false },
      tool: 'shipments.shipment.propose',
    });
  if ((await part(ctx, siteDevices, { siteId }))?.length === 0)
    propose('devices', 'Device list', 'devices.device.import', { required: done.has('installed') });

  // D-94: records that wait for a person, when another source shows they are right.
  const confirm = (what: string, target: string, input: Record<string, string>) => {
    const [id] = Object.values(input);
    propose(`confirm: ${what}`, `Not confirmed yet: ${what}`, target, {
      ...{ input, format: 'a second source that shows it is right' },
      waiting: all.proposals.filter(
        (p) => p.targetCommand === target && Object.values(p.input as object).includes(id),
      ).length,
    });
  };
  for (const r of records ?? [])
    if (!r.confirmed && !r.linkedFrom)
      confirm(`${r.kind} ${r.reference ?? r.recordDate}`, 'commercial.record.confirm', { recordId: r.id });
  for (const j of jobs ?? []) {
    for (const q of j.quotes)
      if (!q.confirmed) confirm(`quote of ${q.installer}`, 'installers.quote.confirm', { quoteId: q.id });
    for (const v of j.invoices)
      if (!v.confirmed)
        confirm(`invoice ${v.reference}`, 'installers.supplierInvoice.confirm', { invoiceId: v.id });
  }
  for (const x of sent ?? [])
    if (!x.confirmed)
      confirm(`shipment ${x.carrier} ${x.awb}`, 'shipments.shipment.confirm', { shipmentId: x.id });
  return out;
}

export const openFields = defineQuery({
  name: 'work.openFields.read',
  permission: workPermissions.openFields,
  input: z
    .object({
      siteId: z.uuid().optional(),
      clientId: z.uuid().optional(),
      countryCode: z
        .string()
        .regex(/^[A-Z]{2}$/)
        .optional(),
      /** The next page: `next` of the answer before. */
      after: z.string().max(60).optional(),
    })
    .refine((i) => (i.siteId === undefined) !== (i.clientId === undefined), {
      message: 'one store (siteId), or a client (clientId, and countryCode for one market)',
    }),
  handle: async (ctx, i) => {
    const wanted = (await siteList.handle(ctx, { clientId: i.clientId }))
      .filter((s) =>
        i.siteId
          ? s.id === i.siteId
          : s.status === 'open' && (!i.countryCode || s.countryCode === i.countryCode),
      )
      .sort((a, b) => a.projectId.localeCompare(b.projectId));
    if (i.siteId && wanted.length === 0) throw new NotFound('site', i.siteId);
    const rest = wanted.filter((s) => !i.after || s.projectId.localeCompare(i.after) > 0);
    const page = rest.slice(0, PAGE);
    const all = await shared(ctx, page);
    const stores = [];
    for (const s of page)
      stores.push({
        ...{ siteId: s.id, projectId: s.projectId, name: s.name },
        fields: await fieldsOf(ctx, s, all),
      });
    return { stores, next: rest.length > PAGE ? (page.at(-1)?.projectId ?? null) : null };
  },
});
