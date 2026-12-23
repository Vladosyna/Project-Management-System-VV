// Installers tab of a project (E12, D-34 N1): each installer job with its quotes cheapest first in EUR (the quote
// comparison), Confirm for quotes an AI agent proposed, the CEO's approval of the chosen quote (P-11: reference; P-12:
// a reason when there is only one comparable quote), the job status and, once approved, its invoices
// (installer-invoices.tsx). The API decides who may do what. Staff only.
import { Link } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { Button, DataTable, Form, FormMessage, SelectField, TextField, useI18n } from '@ocs/ui';
import {
  installerWrite,
  loadInstallerJobs,
  loadInstallerPartners,
  loadMarketCosts,
  type InstallerJob,
  type MarketCosts,
} from '../api.ts';
import { FormButton } from '../form-button.tsx';
import { Day } from '../day.tsx';
import { InstallerChangesCard } from './installer-changes.tsx';
import { NewJob, NewQuote } from './installer-forms.tsx';
import { JobInvoices } from './installer-invoices.tsx';

type Outcome = 'ok' | 'forbidden' | 'invalid' | 'rule' | 'conflict' | 'failed';
const NEXT = ['scheduled', 'done', 'attended_not_ready', 'cancelled'] as const;
type Next = (typeof NEXT)[number];
type Status = 'planned' | 'quoting' | 'approved' | Next;
/** +18 % / −5 %: the sign always shown, a true minus. */
const signed = (p: number) => `${p > 0 ? '+' : p < 0 ? '−' : ''}${String(Math.abs(p))} %`;

function JobCard(props: {
  job: InstallerJob;
  partners: readonly { id: string; name: string }[];
  onDone: () => void;
}) {
  const { t } = useI18n();
  const { job } = props;
  const [picked, setQuoteId] = useState('');
  // Quotes arrive after the card first renders: until the user picks one, the cheapest confirmed quote is chosen.
  const quoteId = picked || (job.quotes.find((q) => q.confirmed)?.id ?? '');
  const [ref, setRef] = useState('');
  const [approvedOn, setApprovedOn] = useState('');
  const [reason, setReason] = useState('');
  const [next, setNext] = useState<Next>('scheduled');
  const [date, setDate] = useState('');
  const [note, setNote] = useState('');
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const run = async (path: string, body: Record<string, unknown>, close?: () => void) => {
    setOutcome(null);
    try {
      const r = await installerWrite(path, body);
      setOutcome(r);
      if (r !== 'ok') return;
      close?.();
      props.onDone();
    } catch {
      setOutcome('failed');
    }
  };
  const id = encodeURIComponent(job.id);
  return (
    <section className="ocs-stack">
      <h3>
        {t('installers.job', {
          scope: t(`installers.scope.${job.scope}`),
          sensors: String(job.sensorCount),
          status: t(`installers.status.${job.status as Status}`),
        })}
      </h3>
      {job.quotes.length === 0 ? <p>{t('installers.noQuotes')}</p> : null}
      {job.quotes.length > 0 ? (
        <DataTable
          caption={t('installers.col.installer')}
          rows={job.quotes}
          rowId={(q) => q.id}
          columns={[
            {
              key: 'installer',
              label: t('installers.col.installer'),
              phone: 'title',
              sortValue: (q) => q.installer,
              render: (q) => q.installer,
            },
            { key: 'amount', label: t('installers.col.amount'), render: (q) => `${q.amount} ${q.currency}` },
            {
              key: 'eur',
              label: t('installers.col.eur'),
              render: (q) => t('commercial.overview.eur', { eur: q.eur }),
            },
            { key: 'valid', label: t('installers.col.valid'), render: (q) => <Day on={q.validUntil} /> },
            {
              key: 'average',
              label: t('installers.col.vsAverage'),
              render: (q) =>
                q.vsAverage === null
                  ? ''
                  : q.vsAverage.labourPercent === null || q.vsAverage.totalPercent === null
                    ? t('installers.vsAverage.tooFew')
                    : t('installers.vsAverage', {
                        labour: signed(q.vsAverage.labourPercent),
                        total: signed(q.vsAverage.totalPercent),
                      }),
            },
            {
              key: 'state',
              label: t('installers.col.state'),
              render: (q) =>
                q.confirmed ? (
                  t('installers.confirmed')
                ) : (
                  <Button
                    variant="secondary"
                    aria-label={`${t('commercial.confirm')}: ${q.installer}`}
                    onClick={() => void run(`installer-quotes/${encodeURIComponent(q.id)}/confirm`, {})}
                  >
                    {t('commercial.confirm')}
                  </Button>
                ),
            },
          ]}
        />
      ) : null}
      {job.status === 'planned' || job.status === 'quoting' ? (
        <FormButton label={t('installers.newQuote')}>
          {(close) => (
            <NewQuote
              jobId={job.id}
              partners={props.partners}
              onDone={() => {
                close();
                props.onDone();
              }}
            />
          )}
        </FormButton>
      ) : null}
      {job.status === 'planned' || job.status === 'quoting' ? (
        <FormButton label={t('installers.approval')}>
          {(close) => (
            <Form
              onSubmit={() =>
                run(
                  `installer-jobs/${id}/approval`,
                  {
                    quoteId,
                    approvalRef: ref,
                    approvedOn,
                    ...(reason.trim() ? { singleQuoteReason: reason.trim() } : {}),
                  },
                  close,
                )
              }
            >
              <SelectField
                id={`approve-quote-${job.id}`}
                label={t('installers.chosen')}
                value={quoteId}
                options={job.quotes
                  .filter((q) => q.confirmed)
                  .map((q) => ({ value: q.id, label: `${q.installer} — ${q.eur} EUR` }))}
                onChange={(e) => {
                  setQuoteId(e.currentTarget.value);
                }}
              />
              <TextField
                id={`approve-ref-${job.id}`}
                label={t('installers.approvalRef')}
                value={ref}
                onChange={(e) => {
                  setRef(e.currentTarget.value);
                }}
              />
              <TextField
                id={`approve-date-${job.id}`}
                type="date"
                label={t('installers.approvedOn')}
                value={approvedOn}
                onChange={(e) => {
                  setApprovedOn(e.currentTarget.value);
                }}
              />
              <TextField
                id={`approve-reason-${job.id}`}
                label={t('installers.singleReason')}
                value={reason}
                onChange={(e) => {
                  setReason(e.currentTarget.value);
                }}
              />
              <div>
                <Button type="submit">{t('installers.recordApproval')}</Button>
              </div>
            </Form>
          )}
        </FormButton>
      ) : null}
      {job.status !== 'done' && job.status !== 'cancelled' && job.status !== 'attended_not_ready' ? (
        <FormButton label={t('installers.moveOn')}>
          {(close) => (
            <Form
              onSubmit={() =>
                run(
                  `installer-jobs/${id}/status`,
                  {
                    status: next,
                    ...(date ? { scheduledOn: date } : {}),
                    ...(note.trim() ? { note: note.trim() } : {}),
                  },
                  close,
                )
              }
            >
              <SelectField
                id={`status-${job.id}`}
                label={t('installers.newStatus')}
                value={next}
                options={NEXT.map((s) => ({ value: s, label: t(`installers.status.${s}`) }))}
                onChange={(e) => {
                  setNext(e.currentTarget.value as Next);
                }}
              />
              {next === 'scheduled' ? (
                <TextField
                  id={`status-date-${job.id}`}
                  type="date"
                  label={t('installers.scheduledOn')}
                  value={date}
                  onChange={(e) => {
                    setDate(e.currentTarget.value);
                  }}
                />
              ) : (
                <TextField
                  id={`status-note-${job.id}`}
                  label={t('installers.note')}
                  value={note}
                  onChange={(e) => {
                    setNote(e.currentTarget.value);
                  }}
                />
              )}
              <div>
                <Button type="submit">{t('installers.saveStatus')}</Button>
              </div>
            </Form>
          )}
        </FormButton>
      ) : null}
      {job.status !== 'planned' && job.status !== 'quoting' ? (
        <JobInvoices jobId={job.id} invoices={job.invoices} partners={props.partners} onDone={props.onDone} />
      ) : null}
      {outcome ? (
        <FormMessage tone={outcome === 'ok' ? 'ok' : 'error'}>
          {t(`installers.outcome.${outcome}`)}
        </FormMessage>
      ) : null}
    </section>
  );
}

/** D-66 (5): this store's share of the market's installer quotes and invoices, in EUR, with R42. Hidden without access. */
function StoreShare(props: { siteId: string; clientId: string; countryCode: string }) {
  const { t } = useI18n();
  const [row, setRow] = useState<MarketCosts['stores'][number] | 'none' | null>(null);
  useEffect(() => {
    loadMarketCosts(props.clientId, props.countryCode).then(
      (c) => {
        setRow(c?.stores.find((s) => s.siteId === props.siteId) ?? (c ? 'none' : null));
      },
      () => {
        setRow(null);
      },
    );
  }, [props.siteId, props.clientId, props.countryCode]);
  if (row === null) return null;
  return (
    <section aria-label={t('installationCosts.store.title')}>
      <h3>{t('installationCosts.store.title')}</h3>
      {row === 'none' ? (
        <p>{t('installationCosts.none')}</p>
      ) : (
        <p>
          {t('installationCosts.store.line', {
            quoted: row.quotedEur ?? '—',
            invoiced: row.invoicedEur ?? '—',
            difference: row.differenceEur ?? '—',
          })}
          {row.outcome ? ` · ${t(`installationCosts.outcome.${row.outcome}`)}` : ''}
          {row.aboveQuote ? <strong> · {t('installationCosts.aboveQuote')}</strong> : null}
        </p>
      )}
      <Link to="/installation-costs">{t('installationCosts.title')}</Link>
    </section>
  );
}

export function SiteInstallers(props: { siteId: string; clientId: string; countryCode: string }) {
  const { t } = useI18n();
  const [jobs, setJobs] = useState<InstallerJob[] | 'forbidden' | null>(null);
  const [version, setVersion] = useState(0);
  const [partners, setPartners] = useState<{ id: string; name: string }[]>([]);
  useEffect(() => {
    loadInstallerPartners().then(setPartners, () => {
      setPartners([]);
    });
  }, []);
  useEffect(() => {
    loadInstallerJobs(props.siteId).then(
      (j) => {
        setJobs(j ?? 'forbidden');
      },
      () => {
        setJobs([]);
      },
    );
  }, [props.siteId, version]);
  if (jobs === null) return <p>{t('common.loading')}</p>;
  if (jobs === 'forbidden') return <p>{t('commercial.noAccess')}</p>;
  const reload = () => {
    setVersion((v) => v + 1);
  };
  return (
    <>
      <StoreShare siteId={props.siteId} clientId={props.clientId} countryCode={props.countryCode} />
      {jobs.length === 0 ? <p>{t('installers.none')}</p> : null}
      {jobs.map((j) => (
        <JobCard key={j.id} job={j} partners={partners} onDone={reload} />
      ))}
      <p>
        <Link to="/installer-page/$siteId" params={{ siteId: props.siteId }}>
          {t('installerPage.open')}
        </Link>
      </p>
      <FormButton label={t('installers.newJob')}>
        {(close) => (
          <NewJob
            siteId={props.siteId}
            onDone={() => {
              close();
              reload();
            }}
          />
        )}
      </FormButton>
      <InstallerChangesCard siteId={props.siteId} partners={partners} />
    </>
  );
}
