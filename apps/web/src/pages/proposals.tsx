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
  TextField,
  useI18n,
  type Column,
} from '@ocs/ui';
import type { MessageKey } from '@ocs/i18n';
import {
  canConfirmHere,
  loadAiProposals,
  loadCommercialPortfolio,
  loadConfirmations,
  loadDecidedProposals,
  loadDecidedRecords,
  loadPortfolio,
  loadStaff,
  type AiProposal,
  type ClientSummary,
  type CommercialPortfolioRow,
  type Confirmation,
  type SiteSummary,
  type StaffMember,
} from '../api.ts';
import { acceptForm } from '../accept-suggestions.ts';
import { changeText, grouped, groupedDecided, onlyValue } from '../confirmation-lines.ts';
import { dayLabel } from '../dates.ts';
import { loadPart } from '../load-part.ts';
import { recordWords } from '../record-words.ts';
import { refreshNavCounts } from '../nav-counts.ts';
import { answerText } from '../market-input.ts';
import { inWords, proposalTitle } from '../proposal-text.ts';
import { confirmStated, openTypes, SensorModelField, sensorsText, type Picks } from '../stated-value.tsx';
import { useAddress } from '../use-address.ts';
import { ConfirmRecords } from './confirm-records.tsx';
import { DecisionQuestions } from './decision-questions.tsx';
import { DecisionInbox } from './decision-inbox.tsx';
import { ProposalReview } from './proposal-review.tsx';
import { StoreProposalReview } from './store-proposal.tsx';

/** Ticked for one press: the suggested answers of a form, and the only value stated for a store. */
const canPick = (r: Confirmation) => r.kind === 'formAnswer' || onlyValue(r) !== undefined;

/** What a person still chooses for the sensors of a record. */
const asksOf = (r: Confirmation) => (r.stated?.fact === 'sensor_count' ? openTypes(r.stated.sensors) : []);
/** The only number stated, with every sensor named: nothing is left to choose, so one press confirms it. */
const complete = (r: Confirmation) =>
  r.stated?.fact === 'sensor_count' && onlyValue(r) !== undefined && asksOf(r).length === 0;

const TABS = ['ai', 'records', 'questions', 'decided'] as const;

/** Where each kind lives: a store tab when the record has a store, otherwise a list page. */
const STORE_TAB: Record<string, string> = {
  commercial: 'commercial',
  poLetter: 'commercial',
  supplierInvoice: 'technical',
  file: 'files',
  formAnswer: 'forms',
  formReview: 'forms',
  storeFact: 'overview',
};
const PAGE: Record<string, string> = {
  countryCompliance: '/country-compliance',
  installerQuote: '/installation-costs',
  installerDocument: '/installation-costs',
  shipment: '/shipments',
};

/** One line of the Decided tab: a decided AI proposal or a record that was confirmed or decided. */
interface Past {
  readonly id: string;
  readonly what: string;
  /** Several answers of one form, one line each. */
  readonly lines?: readonly string[];
  readonly type: string;
  readonly typeLabel: string;
  readonly store: ReactNode;
  readonly storeSort: string;
  readonly status: 'open' | 'accepted' | 'edited' | 'rejected' | 'confirmed' | 'returned';
  readonly reason: string | null;
  readonly by: string | null;
  readonly at: string | null;
}

/** A note or a comment may be a page long: its beginning, the whole of it on hover, so one row never widens the list. */
const LINE = 160;
const ShortText = ({ text }: { text: string }) =>
  text.length > LINE ? <span title={text}>{text.slice(0, LINE).trimEnd()}…</span> : <>{text}</>;

/** The first answers at once, the others on a press. */
const FIRST = 3;
function Answers({ lines, more }: { lines: readonly string[]; more: string }) {
  const list = (part: readonly string[]) => (
    <ul className="ocs-lines">
      {part.map((l, n) => (
        <li key={n}>
          <ShortText text={l} />
        </li>
      ))}
    </ul>
  );
  // One more than the first three is shown, not hidden behind a press.
  if (lines.length <= FIRST + 1) return list(lines);
  return (
    <>
      {list(lines.slice(0, FIRST))}
      <details className="ocs-more">
        <summary>{more}</summary>
        {list(lines.slice(FIRST))}
      </details>
    </>
  );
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
  /** The reason typed for the ticked records, and what it is for; null while nobody is asked for one. */
  const [reason, setReason] = useState<string | null>(null);
  /** What the sources leave open about the sensors of the ticked stores: a colour, or the model. */
  const [picks, setPicks] = useState<Picks>({});
  const [money, setMoney] = useState<CommercialPortfolioRow[] | undefined>();
  const ask = () => {
    setReason('');
    setPicks({});
  };
  const clear = () => {
    setPicked([]);
    setReason(null);
  };
  useEffect(() => {
    if (version > 0) refreshNavCounts();
    void Promise.all([
      loadPart(loadConfirmations(), []),
      loadPart(loadPortfolio(), { clients: [], sites: [] }),
      loadPart(loadAiProposals(), []),
      loadPart(loadDecidedProposals(), []),
      loadPart(loadStaff(), []),
      loadPart(loadDecidedRecords(), []),
      loadPart(loadCommercialPortfolio(), undefined),
    ]).then(([c, p, ai, done, people, records, amounts]) => {
      setMoney(amounts.value);
      setOpen(ai.failed ? 'failed' : ai.value);
      setDecided(done.failed || records.failed ? 'failed' : done.value);
      setDoneRecords(records.value);
      setStaff(people.value);
      setRows(c.failed || p.failed ? 'failed' : c.value);
      setNames(p.value);
    });
  }, [version]);
  const client = (id: string) => names.clients.find((c) => c.id === id)?.shortCode ?? '';
  const target = (r: Confirmation, text?: string) => {
    const s = names.sites.find((x) => x.id === r.siteId);
    const tab = STORE_TAB[r.kind];
    if (s && tab) {
      return (
        <Link to="/sites/$siteId/$tab" params={{ siteId: s.id, tab }}>
          {text ?? s.projectId}
        </Link>
      );
    }
    return <Link to={PAGE[r.kind] ?? '/'}>{text ?? client(r.clientId)}</Link>;
  };
  /** One confirmation per record, one after the other: each keeps its own rules and its own line in the audit log. */
  const confirm = async (list: readonly Confirmation[], why = '') => {
    setSending(true);
    const refused: Record<string, MessageKey> = {};
    let accepted = false;
    for (const r of list) {
      const form = records.find((x) => x.r.id === r.id && r.kind === 'formAnswer');
      if (form) {
        const left = await acceptForm(r.label, new Set(form.ids)).catch(() => form.n);
        if (left > 0) refused[r.label] = 'proposals.someLeft';
        accepted = accepted || left < form.n;
        continue;
      }
      const value = onlyValue(r);
      if (!r.siteId || !r.stated || value === undefined) continue;
      const { fact, source, sensors } = r.stated;
      const reasonOf = why || t('facts.asStated', { source }).slice(0, 500);
      const said = { fact, value, reason: reasonOf, source, sensors, picks };
      const outcome = await confirmStated(r.siteId, said).catch(() => 'refused' as const);
      if (outcome !== 'ok')
        refused[r.id] =
          outcome === 'forbidden'
            ? 'proposals.forbidden'
            : outcome === 'notWritten'
              ? 'proposals.notWritten'
              : 'proposals.refused';
    }
    setFailed(refused);
    clear();
    setSending(false);
    if (accepted || Object.keys(refused).length < list.length) reload();
  };
  const siteOf = new Map(names.sites.map((x) => [x.id, x]));
  const ofClient = (p: AiProposal) => !clientId || p.clientId === clientId;
  const ofType = (p: AiProposal) => !type || p.targetCommand === type;
  const all = Array.isArray(open) ? open : [];
  const shown = all.filter((p) => ofClient(p) && ofType(p));
  const records = grouped(Array.isArray(rows) ? rows : []).filter(
    ({ r }) => !clientId || r.clientId === clientId,
  );
  const documents = records.flatMap(({ r }) => (canConfirmHere(r.kind) ? [r] : []));
  const others = records.filter(({ r }) => !canConfirmHere(r.kind));
  const here = others.flatMap(({ r }) => (canPick(r) ? [r] : []));
  const chosen = here.filter((r) => picked.includes(r.id));
  const asks = [...new Set(chosen.flatMap(asksOf))];
  const catalogueOf = chosen.find((r) => asksOf(r).length > 0)?.siteId;
  const kind = (command: string) => t(`aiProposals.target.${command}` as MessageKey);
  const byId = new Map(staff.map((x) => [x.id, x.name]));
  /** A value of a store as "Sensors: No value yet → 3"; everything else by its own label. */
  const labelOf = (r: Confirmation) => {
    if (!r.stated) return recordWords({ t, language }, r.label);
    const { fact, used, values, sensors } = r.stated;
    const said = (v: string) => (fact === 'installation_date' ? dayLabel(v, language) : v);
    const after = values.map(said).join(' / ');
    const types = sensors
      ? ` (${sensorsText(t, sensors)})`
      : fact === 'sensor_count' && !r.decided
        ? `, ${t('facts.noTypes')}`
        : '';
    const before = used === null ? t('facts.noValue') : said(used);
    return `${t(`facts.fact.${fact}`)}: ${before === after ? '' : `${before} → `}${after}${types}`;
  };
  const wordsOf = (many: readonly Confirmation[]) => {
    const lines = many.map((r) =>
      r.stated || !r.change ? labelOf(r) : changeText(r, language, (k, v) => answerText(k, v, t)),
    );
    const [only = ''] = lines;
    return lines.length > 1
      ? { what: t('proposals.answers', { n: String(lines.length) }), lines }
      : { what: only };
  };
  const everyPast: Past[] = [
    ...(Array.isArray(decided) ? decided : [])
      .filter((p) => ofClient(p))
      .map((p) => ({
        id: p.id,
        what: proposalTitle(inWords(p.targetCommand, p.input, t), byId, t('aiProposals.unknown')),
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
    ...groupedDecided(doneRecords).flatMap(({ r, all: many }) =>
      r.decided && (!clientId || r.clientId === clientId)
        ? [
            {
              id: `${r.kind}:${r.id}:${r.decided.at}`,
              ...wordsOf(many),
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
    {
      key: 'title',
      label: t('decisions.col.what'),
      phone: 'title',
      wrap: true,
      filter: (p) => p.what,
      render: (p) =>
        p.lines ? (
          <Answers lines={p.lines} more={t('proposals.moreAnswers', { n: String(p.lines.length - FIRST) })} />
        ) : (
          <ShortText text={p.what} />
        ),
    },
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
      wrap: true,
      // Not the reason: it differs from line to line.
      filter: (p) => t(`decisions.status.${p.status}`),
      sortValue: (p) => p.status,
      render: (p) => (
        <>
          <StatusChip tone={p.status === 'rejected' || p.status === 'returned' ? 'breach' : 'ok'}>
            {t(`decisions.status.${p.status}`)}
          </StatusChip>{' '}
          {p.reason ? <ShortText text={p.reason} /> : null}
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
        eyebrow=""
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
      <p className="ocs-page-note">{t('proposals.intro')}</p>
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
        <div className="ocs-stack">
          {rows === null ? <p>{t('common.loading')}</p> : null}
          {rows === 'failed' ? <LoadFailed onRetry={reload} /> : null}
          {Array.isArray(rows) && rows.length === 0 ? <p>{t('proposals.none')}</p> : null}
          {documents.length > 0 ? (
            <ConfirmRecords
              records={documents}
              sites={siteOf}
              money={money}
              target={target}
              onDone={reload}
            />
          ) : null}
          {others.length > 0 ? (
            <Card title={t('proposals.others')} titleId="proposals-others">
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
              <ul className="ocs-facts ui-table" aria-label={t('proposals.others')}>
                {others.map(({ r, n }) => {
                  const what = t(`proposals.kind.${r.kind}` as MessageKey);
                  // A form keeps its line and its message while its answers go one by one.
                  const lineId = r.kind === 'formAnswer' ? r.label : r.id;
                  const error = failed[lineId];
                  return (
                    <li
                      key={`${r.kind}:${lineId}`}
                      className={r.kind === 'formAnswer' ? 'ocs-facts__form' : undefined}
                    >
                      <span>
                        {canPick(r) ? (
                          <input
                            type="checkbox"
                            aria-label={t('table.select', {
                              name:
                                r.kind === 'formAnswer'
                                  ? (siteOf.get(r.siteId ?? '')?.projectId ?? client(r.clientId))
                                  : labelOf(r),
                            })}
                            checked={picked.includes(r.id)}
                            onChange={(e) => {
                              const on = e.currentTarget.checked;
                              setPicked((p) => (on ? [...p, r.id] : p.filter((id) => id !== r.id)));
                            }}
                          />
                        ) : null}{' '}
                        {target(r)} — {what}:{' '}
                        {r.kind === 'formAnswer' ? t('proposals.answers', { n: String(n) }) : labelOf(r)}
                        {r.stated ? <span className="ocs-muted"> ({r.stated.source})</span> : null}
                      </span>
                      {r.stated ? (
                        onlyValue(r) !== undefined ? (
                          <Button
                            size="sm"
                            aria-label={`${t('proposals.confirmOne')}: ${labelOf(r)}`}
                            disabled={sending}
                            onClick={() => {
                              if (complete(r)) {
                                void confirm([r]);
                                return;
                              }
                              setPicked([r.id]);
                              ask();
                            }}
                          >
                            {t('proposals.confirmOne')}
                          </Button>
                        ) : r.siteId ? (
                          <Link to="/sites/$siteId/$tab" params={{ siteId: r.siteId, tab: 'overview' }}>
                            {t('proposals.chooseValue')}
                          </Link>
                        ) : null
                      ) : r.kind === 'formReview' || r.kind === 'poLetter' ? null : r.kind ===
                        'marketStore' ? (
                        <StoreProposalReview proposalId={r.id} label={r.label} onDone={reload} />
                      ) : (
                        <ProposalReview
                          requestId={r.label}
                          version={version}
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
                  {reason === null ? null : (
                    <TextField
                      id="proposals-reason"
                      label={t('facts.reason')}
                      value={reason}
                      autoFocus
                      maxLength={500}
                      onChange={(e) => {
                        setReason(e.currentTarget.value);
                      }}
                    />
                  )}
                  {reason !== null && catalogueOf
                    ? asks.map((type) => (
                        <SensorModelField
                          key={type}
                          id={`proposals-model-${type}`}
                          siteId={catalogueOf}
                          type={type}
                          value={picks[type] ?? ''}
                          onChange={(code) => {
                            setPicks({ ...picks, [type]: code });
                          }}
                        />
                      ))
                    : null}
                  <Button
                    size="sm"
                    variant="primary"
                    disabled={
                      sending ||
                      reason?.trim() === '' ||
                      (reason !== null && asks.some((type) => !picks[type]))
                    }
                    onClick={() => {
                      // Which value of a store is right is settled with a reason (D-85).
                      if (reason === null && chosen.some((r) => r.stated && !complete(r))) ask();
                      else void confirm(chosen, reason?.trim());
                    }}
                  >
                    {t('proposals.confirmChosen')}
                  </Button>
                  <Button size="sm" variant="quiet" onClick={clear}>
                    {t('table.cancel')}
                  </Button>
                </div>
              ) : null}
            </Card>
          ) : null}
        </div>
      ) : null}
    </>
  );
}
