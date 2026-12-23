// /proposals, "Decisions" in the menu (D-69) — issue 295 (D-58 steps 3–4): one place for everything that waits for a
// person, in three tabs. The open AI proposals of every store the person may see; every other record not yet confirmed (commercial records, country
// DPIA/LPA, installer quotes, invoices and documents, files, shipments, suggested form answers), one line each,
// confirmed here with the same command as on its own page, or opened there; what was decided in the last seven days, proposals and records together. Every string is an i18n key.
import { Link } from '@tanstack/react-router';
import { useEffect, useState, type ReactNode } from 'react';
import {
  Button,
  Card,
  DataTable,
  FilterBar,
  LoadFailed,
  PageHeader,
  StatusChip,
  useI18n,
  type Column,
} from '@ocs/ui';
import type { MessageKey } from '@ocs/i18n';
import {
  canConfirmHere,
  confirmPending,
  loadAiProposals,
  loadConfirmations,
  loadDecidedProposals,
  loadDecidedRecords,
  loadPortfolio,
  loadStaff,
  type AiProposal,
  type ClientSummary,
  type Confirmation,
  type SiteSummary,
  type StaffMember,
} from '../api.ts';
import { dayLabel } from '../dates.ts';
import { loadPart } from '../load-part.ts';
import { proposalTitle } from '../proposal-text.ts';
import { useAddress } from '../use-address.ts';
import { DecisionQuestions } from './decision-questions.tsx';
import { DecisionInbox } from './decision-inbox.tsx';
import { ProposalReview } from './proposal-review.tsx';
import { StoreProposalReview } from './store-proposal.tsx';

const TABS = ['ai', 'records', 'questions', 'decided'] as const;

/** Where each kind lives: a store tab when the record has a store, otherwise a list page. */
const STORE_TAB: Record<string, string> = {
  commercial: 'commercial',
  poLetter: 'commercial',
  supplierInvoice: 'technical',
  file: 'files',
  formAnswer: 'forms',
  formReview: 'forms',
};
const PAGE: Record<string, string> = {
  countryCompliance: '/country-compliance',
  installerQuote: '/installation-costs',
  installerDocument: '/installation-costs',
  shipment: '/shipments',
};

/** Suggested form answers are decided field by field on the Forms tab: one line per store, with their number. */
export function grouped(rows: readonly Confirmation[]): { r: Confirmation; n: number }[] {
  const out: { r: Confirmation; n: number }[] = [];
  const forms = new Map<string, { r: Confirmation; n: number }>();
  for (const r of rows) {
    if (r.kind !== 'formAnswer') out.push({ r, n: 1 });
    else {
      const key = r.siteId ?? r.clientId;
      const g = forms.get(key) ?? { r, n: 0 };
      g.n += 1;
      if (!forms.has(key)) {
        forms.set(key, g);
        out.push(g);
      }
    }
  }
  return out;
}

/** Accepted form answers come by the hundred: one line per store, person and day, with their number. */
export function groupedDecided(rows: readonly Confirmation[]): { r: Confirmation; n: number }[] {
  const lines = new Map<string, { r: Confirmation; n: number }>();
  for (const r of rows) {
    const d = r.decided;
    const many = r.kind === 'formAnswer' && d?.decision === 'accepted';
    const key = many
      ? `${r.siteId ?? r.clientId}:${d.by}:${d.at.slice(0, 10)}`
      : `${r.kind}:${r.id}:${d?.at ?? ''}`;
    const line = lines.get(key);
    if (line) line.n += 1;
    else lines.set(key, { r, n: 1 });
  }
  return [...lines.values()];
}

/** One line of the Decided tab: a decided AI proposal or a record that was confirmed or decided. */
interface Past {
  readonly id: string;
  readonly what: string;
  readonly type: string;
  readonly typeLabel: string;
  readonly store: ReactNode;
  readonly storeSort: string;
  readonly status: 'open' | 'accepted' | 'edited' | 'rejected' | 'confirmed' | 'returned';
  readonly reason: string | null;
  readonly by: string | null;
  readonly at: string | null;
}

export function ProposalsPage() {
  const { t, language } = useI18n();
  const [version, setVersion] = useState(0);
  const [rows, setRows] = useState<Confirmation[] | 'failed' | null>(null);
  const [names, setNames] = useState<{ clients: ClientSummary[]; sites: SiteSummary[] }>({
    clients: [],
    sites: [],
  });
  const [open, setOpen] = useState<AiProposal[] | 'failed' | null>(null);
  const [decided, setDecided] = useState<AiProposal[] | 'failed'>([]);
  const [doneRecords, setDoneRecords] = useState<Confirmation[]>([]);
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const address = useAddress();
  const tab = TABS.find((x) => x === address.get('tab')) ?? 'ai';
  const clientId = address.get('client');
  const type = address.get('type');
  /** These tabs have no type to filter by. */
  const untyped = tab === 'records' || tab === 'questions';
  const reload = () => {
    setVersion((n) => n + 1);
  };
  const [failed, setFailed] = useState<Record<string, MessageKey>>({});
  const [picked, setPicked] = useState<readonly string[]>([]);
  const [sending, setSending] = useState(false);
  useEffect(() => {
    void Promise.all([
      loadPart(loadConfirmations(), []),
      loadPart(loadPortfolio(), { clients: [], sites: [] }),
      loadPart(loadAiProposals(), []),
      loadPart(loadDecidedProposals(), []),
      loadPart(loadStaff(), []),
      loadPart(loadDecidedRecords(), []),
    ]).then(([c, p, ai, done, people, records]) => {
      setOpen(ai.failed ? 'failed' : ai.value);
      setDecided(done.failed || records.failed ? 'failed' : done.value);
      setDoneRecords(records.value);
      setStaff(people.value);
      setRows(c.failed || p.failed ? 'failed' : c.value);
      setNames(p.value);
    });
  }, [version]);
  const client = (id: string) => names.clients.find((c) => c.id === id)?.shortCode ?? '';
  const target = (r: Confirmation) => {
    const s = names.sites.find((x) => x.id === r.siteId);
    const tab = STORE_TAB[r.kind];
    if (s && tab) {
      return (
        <Link to="/sites/$siteId/$tab" params={{ siteId: s.id, tab }}>
          {s.projectId}
        </Link>
      );
    }
    return <Link to={PAGE[r.kind] ?? '/'}>{client(r.clientId)}</Link>;
  };
  /** One confirmation per record, one after the other: each keeps its own rules and its own line in the audit log. */
  const confirm = async (list: readonly Confirmation[]) => {
    setSending(true);
    const refused: Record<string, MessageKey> = {};
    for (const r of list) {
      const outcome = await confirmPending(r.kind, r.id).catch(() => 'refused' as const);
      if (outcome !== 'ok')
        refused[r.id] = outcome === 'forbidden' ? 'proposals.forbidden' : 'proposals.refused';
    }
    setFailed(refused);
    setPicked([]);
    setSending(false);
    if (Object.keys(refused).length < list.length) reload();
  };
  const siteOf = new Map(names.sites.map((x) => [x.id, x]));
  const ofClient = (siteId: string | null) =>
    !clientId || (siteId !== null && siteOf.get(siteId)?.clientId === clientId);
  const ofType = (p: AiProposal) => !type || p.targetCommand === type;
  const all = Array.isArray(open) ? open : [];
  const shown = all.filter((p) => ofClient(p.siteId) && ofType(p));
  const records = grouped(Array.isArray(rows) ? rows : []).filter(
    ({ r }) => !clientId || r.clientId === clientId,
  );
  const here = records.flatMap(({ r }) => (canConfirmHere(r.kind) ? [r] : []));
  const chosen = here.filter((r) => picked.includes(r.id));
  const kind = (command: string) => t(`aiProposals.target.${command}` as MessageKey);
  const byId = new Map(staff.map((x) => [x.id, x.name]));
  const everyPast: Past[] = [
    ...(Array.isArray(decided) ? decided : [])
      .filter((p) => ofClient(p.siteId))
      .map((p) => ({
        id: p.id,
        what: proposalTitle(p.input, byId, t('aiProposals.unknown')),
        type: p.targetCommand,
        typeLabel: kind(p.targetCommand),
        store: p.siteId ? (
          <Link className="ui-code" to="/sites/$siteId" params={{ siteId: p.siteId }}>
            {p.projectId}
          </Link>
        ) : (
          '—'
        ),
        storeSort: p.projectId ?? '',
        status: p.status,
        reason: p.rejectReason,
        by: p.decidedBy,
        at: p.decidedAt,
      })),
    ...groupedDecided(doneRecords).flatMap(({ r, n }) =>
      r.decided && (!clientId || r.clientId === clientId)
        ? [
            {
              id: `${r.kind}:${r.id}:${r.decided.at}`,
              what: n > 1 ? t('proposals.answers', { n: String(n) }) : r.label,
              type: r.kind,
              typeLabel: t(`proposals.kind.${r.kind}` as MessageKey),
              store: target(r),
              storeSort: siteOf.get(r.siteId ?? '')?.projectId ?? client(r.clientId),
              status: r.decided.decision,
              reason: r.decided.reason,
              by: r.decided.by,
              at: r.decided.at,
            },
          ]
        : [],
    ),
  ].sort((a, b) => (b.at ?? '').localeCompare(a.at ?? ''));
  const past = everyPast.filter((p) => !type || p.type === type);
  const types = new Map(
    tab === 'decided'
      ? everyPast.map((p) => [p.type, p.typeLabel])
      : all.map((p) => [p.targetCommand, kind(p.targetCommand)]),
  );
  const columns: Column<Past>[] = [
    { key: 'title', label: t('decisions.col.what'), phone: 'title', render: (p) => p.what },
    { key: 'type', label: t('decisions.type'), render: (p) => p.typeLabel },
    {
      key: 'store',
      label: t('decisions.col.store'),
      sortValue: (p) => p.storeSort,
      render: (p) => p.store,
    },
    {
      key: 'status',
      label: t('decisions.col.decision'),
      sortValue: (p) => p.status,
      render: (p) => (
        <>
          <StatusChip tone={p.status === 'rejected' || p.status === 'returned' ? 'breach' : 'ok'}>
            {t(`decisions.status.${p.status}`)}
          </StatusChip>{' '}
          {p.reason}
        </>
      ),
    },
    {
      key: 'by',
      label: t('decisions.col.by'),
      render: (p) => (p.by ? (byId.get(p.by) ?? '—') : '—'),
    },
    {
      key: 'at',
      label: t('decisions.col.at'),
      sortValue: (p) => p.at ?? '',
      render: (p) => (p.at ? dayLabel(p.at.slice(0, 10), language) : '—'),
    },
  ];
  /** What waits, whatever the client filter: the same number as in the menu. */
  const waiting = all.length + grouped(Array.isArray(rows) ? rows : []).length;
  // A number that could not be read is left out, never shown as zero.
  const counts = {
    ai: Array.isArray(open) ? shown.length : null,
    records: Array.isArray(rows) ? records.length : null,
    questions: null,
    decided: Array.isArray(decided) ? past.length : null,
  };
  return (
    <>
      <PageHeader
        eyebrow={t('proposals.intro')}
        title={t('proposals.title')}
        {...(Array.isArray(open) && Array.isArray(rows) ? { count: waiting } : {})}
      />
      <nav className="ocs-tabs" aria-label={t('decisions.tabs')}>
        {TABS.map((x) => (
          <Link
            key={x}
            to="/proposals"
            search={(prev: Record<string, unknown>) =>
              ({ ...prev, type: undefined, tab: x === 'ai' ? undefined : x }) as never
            }
            activeOptions={{ exact: true, includeSearch: true, explicitUndefined: true }}
            aria-current={x === tab ? 'page' : undefined}
          >
            {t(`decisions.tab.${x}`)} <span className="ocs-tabs__count">{counts[x]}</span>
          </Link>
        ))}
      </nav>
      <FilterBar
        value={{ client: clientId, type: untyped ? '' : type }}
        onChange={address.set}
        filters={[
          {
            key: 'client',
            label: t('cases.col.client'),
            options: names.clients.map((c) => ({ value: c.id, label: `${c.shortCode} — ${c.name}` })),
          },
          ...(untyped
            ? []
            : [
                {
                  key: 'type',
                  label: t('decisions.type'),
                  options: [...types]
                    .sort(([, a], [, b]) => a.localeCompare(b))
                    .map(([value, label]) => ({ value, label })),
                },
              ]),
        ]}
      />
      {tab === 'questions' ? <DecisionQuestions {...names} staff={staff} code={client(clientId)} /> : null}
      {tab === 'ai' ? (
        open === 'failed' ? (
          <LoadFailed onRetry={reload} />
        ) : open === null ? (
          <p>{t('common.loading')}</p>
        ) : (
          <>
            <DecisionInbox proposals={shown} onSent={reload} />
            <p className="ocs-keys ui-caption ocs-muted">{t('decisions.keys')}</p>
          </>
        )
      ) : null}
      {tab === 'decided' ? (
        decided === 'failed' ? (
          <LoadFailed onRetry={reload} />
        ) : past.length === 0 ? (
          <p>{t('decisions.noneDecided')}</p>
        ) : (
          <DataTable caption={t('decisions.tab.decided')} columns={columns} rows={past} rowId={(p) => p.id} />
        )
      ) : null}
      {tab === 'records' ? (
        <Card title={t('proposals.confirm')} titleId="proposals-confirm">
          {rows === null ? <p>{t('common.loading')}</p> : null}
          {rows === 'failed' ? <LoadFailed onRetry={reload} /> : null}
          {Array.isArray(rows) && rows.length === 0 ? <p>{t('proposals.none')}</p> : null}
          {here.length > 1 ? (
            <label className="ui-table">
              <input
                type="checkbox"
                checked={chosen.length === here.length}
                onChange={(e) => {
                  setPicked(e.currentTarget.checked ? here.map((r) => r.id) : []);
                }}
              />{' '}
              {t('proposals.selectAll', { count: String(here.length) })}
            </label>
          ) : null}
          <ul className="ocs-facts ui-table" aria-label={t('proposals.confirm')}>
            {records.map(({ r, n }) => {
              const what = t(`proposals.kind.${r.kind}` as MessageKey);
              const error = failed[r.id];
              return (
                <li key={`${r.kind}:${r.id}`}>
                  <span>
                    {canConfirmHere(r.kind) ? (
                      <input
                        type="checkbox"
                        aria-label={t('table.select', { name: r.label })}
                        checked={picked.includes(r.id)}
                        onChange={(e) => {
                          const on = e.currentTarget.checked;
                          setPicked((p) => (on ? [...p, r.id] : p.filter((id) => id !== r.id)));
                        }}
                      />
                    ) : null}{' '}
                    {target(r)} — {what}:{' '}
                    {r.kind === 'formAnswer' ? t('proposals.answers', { n: String(n) }) : r.label}
                  </span>
                  {canConfirmHere(r.kind) ? (
                    <Button
                      size="sm"
                      aria-label={`${t('proposals.confirmOne')}: ${r.label}`}
                      disabled={sending}
                      onClick={() => void confirm([r])}
                    >
                      {t('proposals.confirmOne')}
                    </Button>
                  ) : r.kind === 'formReview' || r.kind === 'poLetter' ? null : r.kind === 'marketStore' ? (
                    <StoreProposalReview proposalId={r.id} label={r.label} onDone={reload} />
                  ) : (
                    <ProposalReview
                      requestId={r.label}
                      onDone={() => {
                        setVersion((v) => v + 1);
                      }}
                    />
                  )}
                  {error ? <span role="alert"> {t(error)}</span> : null}
                </li>
              );
            })}
          </ul>
          {chosen.length > 0 ? (
            <div className="ocs-batch ui-table" role="region" aria-label={t('table.selected')}>
              <strong>{t('table.count', { count: String(chosen.length) })}</strong>
              <Button size="sm" variant="primary" disabled={sending} onClick={() => void confirm(chosen)}>
                {t('proposals.confirmChosen')}
              </Button>
              <Button
                size="sm"
                variant="quiet"
                onClick={() => {
                  setPicked([]);
                }}
              >
                {t('table.cancel')}
              </Button>
            </div>
          ) : null}
        </Card>
      ) : null}
    </>
  );
}
