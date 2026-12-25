// D-54: the sheet the client gets on Friday, and beside it what staff should mend first, which is never printed. The sheet holds
// only what the client may read: store names, dates, gate names, client titles; never an internal title, owner, internal
// ETA or partner name.
import { Card, ReportPage, ReportSection, useI18n } from '@ocs/ui';
import type { CaseRow, ClientSummary, ProgrammeTrackerRow } from '../api.ts';
import { clientReport, clientTickets, HORIZON_DAYS, type ReportStore } from '../client-report.ts';
import { countryName, dayLabel } from '../dates.ts';

export function ClientReportSheet(props: {
  client: ClientSummary;
  rows: readonly ProgrammeTrackerRow[];
  cases: readonly CaseRow[] | undefined;
  country: string;
}) {
  const { t, language } = useI18n();
  const today = new Date().toISOString().slice(0, 10);
  const rows = props.rows.filter((r) => !props.country || r.countryCode === props.country);
  const r = clientReport(rows, today);
  const sites = props.country ? new Set(rows.map((x) => x.siteId)) : null;
  const tickets = clientTickets(props.cases ?? [], props.client.shortCode, sites);
  const day = (date: string | null) => (date ? dayLabel(date, language) : '');
  const names = (stores: readonly ReportStore[]) => stores.map((s) => s.name).join(', ');
  // A number per market: the names, with their dates, are in the table below.
  const markets = (stores: readonly ReportStore[]) =>
    r.countries
      .map((c) => ({ c, n: stores.filter((s) => s.country === c.code).length }))
      .filter((x) => x.n > 0)
      .map((x) => `${countryName(x.c.code, language)} ${String(x.n)}`)
      .join(', ');
  const stands = (s: ReportStore) =>
    s.state === 'installed' && !s.date
      ? t('clientOverview.installed')
      : t(`clientOverview.state.${s.state}`, { date: day(s.date) });
  const nothing = <p>{t('clientOverview.none')}</p>;
  const attention = (['atRisk', 'passed', 'noDate'] as const).filter((k) => r.attention[k].length > 0);
  const checks = [
    ...(r.attention.passed.length
      ? [t('clientOverview.check.passed', { stores: names(r.attention.passed) })]
      : []),
    ...(r.attention.noDate.length
      ? [t('clientOverview.check.noDate', { stores: names(r.attention.noDate) })]
      : []),
    ...(r.toConfirm.length ? [t('clientOverview.check.toConfirm', { stores: names(r.toConfirm) })] : []),
    ...(tickets.untitled.length
      ? [t('clientOverview.check.untitled', { cases: tickets.untitled.map((c) => c.number).join(', ') })]
      : []),
    ...(props.cases ? [] : [t('clientOverview.check.noCases')]),
  ];
  const head = (...labels: string[]) => (
    <thead>
      <tr>
        {labels.map((l) => (
          <th key={l} scope="col">
            {l}
          </th>
        ))}
      </tr>
    </thead>
  );
  return (
    <>
      <div className="ocs-no-print">
        <Card title={t('clientOverview.check.title')} titleId="co-check">
          {checks.length === 0 ? <p>{t('clientOverview.check.ok')}</p> : null}
          <ul>
            {checks.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </Card>
      </div>
      <ReportPage
        title={t('clientOverview.sheet')}
        client={
          props.country ? `${props.client.name}, ${countryName(props.country, language)}` : props.client.name
        }
        date={day(today)}
        foot={t('clientOverview.foot', { date: day(today) })}
      >
        <p className="ocs-sheet__lead">
          {t('clientOverview.lead', {
            installed: String(r.total.installed),
            stores: String(r.stores.length - r.total.onHold),
            week: String(r.lastWeek),
          })}{' '}
          {r.total.next
            ? t('clientOverview.leadNext', { store: r.total.next.name, date: day(r.total.next.date) })
            : null}
        </p>
        <ReportSection id="co-countries" title={t('clientOverview.byCountry')}>
          <div className="ocs-table-scroll">
            <table className="ocs-table">
              {head(
                t('clientOverview.country'),
                t('clientOverview.installed'),
                t('clientOverview.dated'),
                t('clientOverview.preparing'),
                t('clientOverview.onHold'),
                t('clientOverview.next'),
              )}
              <tbody>
                {r.countries.map((c) => (
                  <tr key={c.code}>
                    <td>{countryName(c.code, language)}</td>
                    <td>{c.installed}</td>
                    <td>{c.dated}</td>
                    <td>{c.preparing}</td>
                    <td>{c.onHold}</td>
                    <td>{day(c.next?.date ?? null) || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </ReportSection>
        <ReportSection id="co-attention" title={t('clientOverview.attention')}>
          {attention.length === 0 ? nothing : null}
          <ul>
            {attention.map((k) => (
              <li key={k}>
                {t(`clientOverview.${k}`, { count: String(r.attention[k].length) })}
                {props.country ? '' : `: ${markets(r.attention[k])}`}
              </li>
            ))}
          </ul>
        </ReportSection>
        <ReportSection id="co-upcoming" title={t('clientOverview.upcoming', { days: String(HORIZON_DAYS) })}>
          {r.upcoming.length === 0 ? nothing : null}
          <ul>
            {r.upcoming.map((s) => (
              <li key={s.id}>
                {day(s.date)}: {s.name}, {s.city}
              </li>
            ))}
          </ul>
        </ReportSection>
        {props.cases ? (
          <ReportSection id="co-tickets" title={t('clientOverview.tickets')}>
            {tickets.shown.length === 0 ? nothing : null}
            <ul>
              {tickets.shown.map((c) => (
                <li key={c.id}>
                  {c.number} · {c.clientTitle} ·{' '}
                  {c.committedClientDate
                    ? t('clientOverview.committed', { date: day(c.committedClientDate) })
                    : t('clientOverview.notCommitted')}
                </li>
              ))}
            </ul>
          </ReportSection>
        ) : null}
        <ReportSection id="co-gates" title={t('clientOverview.gates')}>
          <div className="ocs-table-scroll">
            <table className="ocs-table">
              {head(
                t('clientOverview.store'),
                t('clientOverview.city'),
                t('clientOverview.installation'),
                t('clientOverview.gate'),
              )}
              <tbody>
                {r.stores.map((s) => (
                  <tr key={s.id}>
                    <td>{s.name}</td>
                    <td>{s.city}</td>
                    <td>{stands(s)}</td>
                    <td>{s.gate ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </ReportSection>
      </ReportPage>
    </>
  );
}
