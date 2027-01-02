// One AI proposal to decide (D-58, on the design system of D-69): what is proposed, where it was read, and Accept, Edit or
// Reject with a reason. Used in the Decisions inbox and on the store.
import { Link } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { Button, FormMessage, SourceTag, TextField, useI18n } from '@ocs/ui';
import type { MessageKey } from '@ocs/i18n';
import {
  loadActions,
  loadCases,
  loadInstallerPartners,
  loadNotes,
  loadPortfolio,
  loadShipments,
  loadCommercial,
  loadConfirmations,
  loadFeed,
  loadInstallerJobs,
  loadStaff,
  loadTickets,
  type AiProposal,
  type CaseRow,
} from '../api.ts';
import { datesInWords, dayLabel } from '../dates.ts';
import { agentName } from '../record-words.ts';
import { loadPart } from '../load-part.ts';
import { inWords, isPlain, proposalLines, proposalTitle } from '../proposal-text.ts';
import { loadQuotations } from '../quotations-api.ts';
import { sourceIcon } from '../work-row.tsx';

type Fields = Record<string, unknown>;
/** Field names a person reads; one without a label keeps its own name, spaced. */
const FIELDS = [
  'title',
  'owner',
  'ownerId',
  'due',
  'visibility',
  'type',
  'priority',
  'description',
  'clientId',
  'model',
  'firmware',
  'summary',
  'severity',
  'status',
  'scope',
  'sensorCount',
  'partnerId',
  'proposalRef',
  'items',
  'devices',
  'evidence',
  'appliesTo',
  'item',
  'labelEn',
  'setting',
  'requirement',
  'reason',
  'body',
  'caseId',
  'ticketId',
  'recordId',
  'documentId',
  'declared',
  'siteIds',
  'quotationId',
  'shipmentId',
  'deliveredOn',
  'code',
  'purpose',
  'noteId',
  'itemId',
  'codes',
  'name',
  'version',
  'fields',
  'countryCode',
  'needed',
  'months',
  'startsAt',
  'userId',
  'leftOn',
  'successorId',
  'handoverNote',
  'fromUserId',
  'toUserId',
  'field',
  'rows',
  'jobId',
  'quoteId',
  'invoiceId',
  'approvalRef',
  'approvedOn',
  'singleQuoteReason',
  'outcome',
  'note',
  'paymentRef',
  'letterRef',
  'poDue',
  'kind',
  'amount',
  'currency',
  'fxRate',
  'fxDate',
  'step',
  'doneOn',
  'evidenceKind',
  'withEarlier',
  'waitingOn',
  'actionId',
  'team',
  'sn',
  'mac',
  'ip',
] as const;
const spaced = (k: string) => k.replace(/([A-Z])/g, ' $1').toLowerCase();

export type Decision =
  | { readonly decision: 'accept' }
  | { readonly decision: 'edit'; readonly input: Fields }
  | { readonly decision: 'reject'; readonly reason: string };
export type DecisionOutcome = 'ok' | 'forbidden' | 'invalid' | 'conflict' | 'failed';
const REASONS = ['recorded', 'wrongStore', 'outdated'] as const;

const ids = (joined: string) => joined.split(',').filter(Boolean);

/** Names for the ids in proposals, read only when there is something to show. */
export function useProposalNames(list: readonly AiProposal[]): ReadonlyMap<string, string> {
  const { t } = useI18n();
  const needed = list.length > 0;
  /** The stores whose commercial records, or installer jobs and invoices, a proposal names. */
  const storesWith = (keys: readonly string[]) =>
    [...new Set(list.flatMap((p) => (p.siteId && keys.some((k) => k in p.input) ? [p.siteId] : [])))]
      .sort()
      .join();
  const recordStores = storesWith(['recordId']);
  const jobStores = storesWith(['jobId', 'invoiceId']);
  const noteStores = storesWith(['noteId']);
  const feedStores = storesWith(['itemId']);
  const shipped = list.some((p) => 'shipmentId' in p.input);
  const cased = list.some((p) => 'caseId' in p.input);
  const acted = list.some((p) => 'actionId' in p.input);
  const confirming = list.some((p) => p.targetCommand.endsWith('.confirm'));
  const quoted = list.some((p) => 'quotationId' in p.input);
  const [names, setNames] = useState<ReadonlyMap<string, string>>(new Map());
  useEffect(() => {
    if (!needed) return;
    void Promise.all([
      loadPart(loadStaff(), []),
      loadPart(loadPortfolio(), { clients: [], sites: [] }),
      loadPart(loadInstallerPartners(), []),
      loadPart(loadTickets(), null),
      Promise.all(ids(recordStores).map((id) => loadPart(loadCommercial(id), []))),
      Promise.all(ids(jobStores).map((id) => loadPart(loadInstallerJobs(id), []))),
      quoted ? loadPart(loadQuotations(), []) : null,
      shipped ? loadPart(loadShipments(), []) : null,
      Promise.all(ids(noteStores).map((id) => loadPart(loadNotes(id), []))),
      Promise.all(ids(feedStores).map((id) => loadPart(loadFeed(id), null))),
      cased ? loadPart(loadCases(), [] as CaseRow[]) : null,
      acted ? loadPart(loadActions(false), []) : null,
      confirming ? loadPart(loadConfirmations(), []) : null,
    ]).then(
      ([
        staff,
        p,
        partners,
        tickets,
        records,
        jobs,
        quotations,
        shipments,
        notes,
        feeds,
        cases,
        actions,
        waiting,
      ]) => {
        const work = jobs.flatMap((j) => j.value);
        setNames(
          new Map([
            // First, so that the fuller name of a record wins.
            ...(waiting?.value ?? []).map((x) => [x.id, x.label] as const),
            ...staff.value.map((x) => [x.id, x.name] as const),
            ...p.value.clients.map((x) => [x.id, x.name] as const),
            ...p.value.sites.map((x) => [x.id, x.projectId] as const),
            ...partners.value.map((x) => [x.id, x.name] as const),
            ...(tickets.value?.tickets ?? []).map((x) => [x.id, `${x.number} ${x.title}`] as const),
            ...records
              .flatMap((r) => r.value)
              .map(
                (x) => [x.id, `${t(`commercial.kind.${x.kind}`)} ${x.reference ?? x.recordDate}`] as const,
              ),
            ...(shipments?.value ?? []).map((x) => [x.id, `${x.carrier} ${x.awb}`] as const),
            ...feeds.flatMap((f) => f.value?.items ?? []).map((x) => [x.id, x.text] as const),
            ...(cases?.value ?? []).map((x) => [x.id, `${x.number} ${x.title}`] as const),
            ...(actions?.value ?? []).map((x) => [x.id, x.title] as const),
            ...notes.flatMap((n) => n.value).map((x) => [x.id, x.body] as const),
            ...work.map(
              (j) => [j.id, `${t(`installers.scope.${j.scope}`)}, ${String(j.sensorCount)}`] as const,
            ),
            ...work.flatMap((j) => [
              ...j.quotes.map((q) => [q.id, `${q.installer}, ${q.amount} ${q.currency}`] as const),
              ...j.invoices.map(
                (v) => [v.id, `${v.reference}, ${v.installer}, ${v.amount} ${v.currency}`] as const,
              ),
            ]),
            ...(Array.isArray(quotations?.value) ? quotations.value : []).map(
              (q) => [q.id, `${q.number}, ${q.total} ${q.currency}`] as const,
            ),
          ]),
        );
      },
    );
  }, [needed, recordStores, jobStores, noteStores, feedStores, quoted, shipped, cased, acted, confirming, t]);
  return names;
}

export function DecisionCard(props: {
  p: AiProposal;
  names: ReadonlyMap<string, string>;
  showStore: boolean;
  /** The keys A, E, R are shown on the buttons; the inbox presses them. */
  keys?: boolean;
  /** What went wrong with the last attempt. */
  error?: DecisionOutcome | undefined;
  decide: (d: Decision) => Promise<DecisionOutcome>;
}) {
  const { t, language } = useI18n();
  const { p } = props;
  const label = (k: string) =>
    (FIELDS as readonly string[]).includes(k)
      ? t(`aiProposals.field.${k as (typeof FIELDS)[number]}`)
      : spaced(k);
  const [mode, setMode] = useState<'view' | 'edit' | 'reject'>('view');
  const [fields, setFields] = useState<Fields>(p.input);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<MessageKey | null>(
    props.error && props.error !== 'ok' ? `aiProposals.outcome.${props.error}` : null,
  );
  const what = t(`aiProposals.target.${p.targetCommand}` as MessageKey);
  const input = inWords(p.targetCommand, p.input, t);
  const title = proposalTitle(input, props.names, t('aiProposals.unknown'));
  // The title is the heading already.
  const lines = proposalLines(input, props.names, t('aiProposals.unknown')).filter(
    (l) => !(['title', 'summary', 'body'].includes(l.key) && l.value === title),
  );
  const decide = async (d: Decision) => {
    setError(null);
    const r = await props.decide(d);
    if (r !== 'ok') setError(`aiProposals.outcome.${r}`);
  };
  const edited = (): Fields =>
    Object.fromEntries(
      Object.entries(fields).map(([k, v]) => [
        k,
        typeof p.input[k] === 'number' && typeof v === 'string' ? Number(v) : v,
      ]),
    );
  const button = (key: 'accept' | 'edit' | 'reject', act: () => void) => (
    <Button
      variant={key === 'accept' ? 'primary' : key === 'edit' ? 'secondary' : 'quiet'}
      aria-label={`${t(`aiProposals.${key}`)}: ${what}`}
      data-key={key.charAt(0)}
      onClick={act}
    >
      {t(`aiProposals.${key}`)}{' '}
      {props.keys ? (
        <kbd className="ocs-kbd" aria-hidden="true">
          {key.charAt(0).toUpperCase()}
        </kbd>
      ) : null}
    </Button>
  );
  const back = (
    <Button
      variant="quiet"
      onClick={() => {
        setMode('view');
        setFields(p.input);
        setError(null);
      }}
    >
      {t('commercial.cancel')}
    </Button>
  );
  return (
    <article className="ocs-decision">
      <header>
        <p className="ui-caption ocs-muted">
          {what}
          {props.showStore && p.siteId ? (
            <>
              {', '}
              <Link to="/sites/$siteId" params={{ siteId: p.siteId }}>
                {p.projectId}
              </Link>
            </>
          ) : null}
        </p>
        <h3 className="ui-heading">{title}</h3>
      </header>
      {mode === 'edit' ? (
        Object.entries(fields)
          .filter(([k, v]) => k !== 'siteId' && isPlain(v))
          .map(([k, v]) => (
            <TextField
              key={k}
              id={`aip-${p.id}-${k}`}
              label={label(k)}
              value={String(v)}
              onChange={(e) => {
                setFields({ ...fields, [k]: e.currentTarget.value });
              }}
            />
          ))
      ) : (
        <table className="ocs-diff ui-table">
          <tbody>
            {lines.map((l) => (
              <tr key={l.key}>
                <th scope="row">{label(l.key)}</th>
                <td>{datesInWords(l.value, language)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <div className="ocs-decision__source">
        <SourceTag kind={sourceIcon(p.source.kind)}>
          {t('aiProposals.from', { agent: agentName(p.agent), source: p.source.label ?? p.source.ref })}
        </SourceTag>
        <span className="ui-caption ocs-muted">{dayLabel(p.proposedAt.slice(0, 10), language)}</span>
      </div>
      {mode === 'view' ? (
        <div className="ocs-row">
          {button('accept', () => void decide({ decision: 'accept' }))}
          {button('edit', () => {
            setMode('edit');
          })}
          {button('reject', () => {
            setMode('reject');
          })}
        </div>
      ) : null}
      {mode === 'edit' ? (
        <div className="ocs-row">
          <Button variant="primary" onClick={() => void decide({ decision: 'edit', input: edited() })}>
            {t('aiProposals.saveAccept')}
          </Button>
          {back}
        </div>
      ) : null}
      {mode === 'reject' ? (
        <div className="ocs-decision__reject">
          <TextField
            id={`aip-${p.id}-reason`}
            label={t('aiProposals.reason')}
            value={reason}
            autoFocus
            onChange={(e) => {
              setReason(e.currentTarget.value);
            }}
          />
          <div className="ocs-row">
            {REASONS.map((r) => (
              <Button
                key={r}
                size="sm"
                onClick={() => {
                  setReason(t(`aiProposals.reason.${r}`));
                }}
              >
                {t(`aiProposals.reason.${r}`)}
              </Button>
            ))}
          </div>
          <div className="ocs-row">
            <Button
              variant="danger"
              onClick={() => {
                if (reason.trim()) void decide({ decision: 'reject', reason: reason.trim() });
                else setError('aiProposals.reasonNeeded');
              }}
            >
              {t('aiProposals.reject')}
            </Button>
            {back}
          </div>
        </div>
      ) : null}
      {error ? <FormMessage tone="error">{t(error)}</FormMessage> : null}
    </article>
  );
}
