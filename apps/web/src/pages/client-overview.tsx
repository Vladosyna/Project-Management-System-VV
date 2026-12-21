// /client-overview — D-54 (E11 AC1): the Friday report is the client's project overview, for one country or the whole
// client. Upcoming installations, the gate each store is at, stores at risk or missing a date, and the open tickets
// shown to the client. Staff prepare it here and send it themselves; OCS sends nothing (CLAUDE.md §3 rule 4). Only
// client-facing content: Project IDs, store names, dates, gate names, client titles — never internal titles, owners,
// internal ETAs or partner names. Print / PDF friendly. Every string is an i18n key.
import { useEffect, useState } from 'react';
import { Button, Card, PageHeader, SelectField, TextField, useI18n } from '@ocs/ui';
import {
  loadCases,
  loadPortfolio,
  loadProgrammeTracker,
  type CaseRow,
  type ClientSummary,
  type ProgrammeTrackerRow,
} from '../api.ts';
import { REPORT_TABS, SectionTabs } from '../section-tabs.tsx';

const HORIZON_DAYS = 60;
const today = () => new Date().toISOString().slice(0, 10);
const plus = (iso: string, days: number) =>
  new Date(Date.parse(iso) + days * 86_400_000).toISOString().slice(0, 10);
const installed = (r: ProgrammeTrackerRow) => r.stage === 'installed' || r.stage === 'accepted';
const currentGate = (r: ProgrammeTrackerRow) => r.gates.find((g) => g.status === 'current')?.name ?? null;

export function ClientOverviewPage() {
  const { t } = useI18n();
  const [clients, setClients] = useState<ClientSummary[]>([]);
  const [clientId, setClientId] = useState('');
  const [country, setCountry] = useState('');
  const [rows, setRows] = useState<ProgrammeTrackerRow[] | 'forbidden' | null>(null);
  const [cases, setCases] = useState<CaseRow[]>([]);
  useEffect(() => {
    void loadPortfolio().then((p) => {
      setClients(p.clients);
    });
  }, []);
  useEffect(() => {
    if (!clientId) return;
    const filter = { clientId, ...(/^[A-Z]{2}$/.test(country) ? { countryCode: country } : {}) };
    void loadProgrammeTracker(filter).then((r) => {
      setRows(r ?? 'forbidden');
    });
    void loadCases().then((c) => {
      setCases(c ?? []);
    });
  }, [clientId, country]);

  const client = clients.find((c) => c.id === clientId);
  const list = Array.isArray(rows) ? rows : [];
  const sites = new Set(list.map((r) => r.siteId));
  const end = plus(today(), HORIZON_DAYS);
  const upcoming = list
    .filter((r) => !installed(r) && r.plannedInstallationDate !== null && r.plannedInstallationDate <= end)
    .sort((a, b) => (a.plannedInstallationDate ?? '').localeCompare(b.plannedInstallationDate ?? ''));
  const attention = list.filter(
    (r) => !installed(r) && (r.readinessAtRisk || r.plannedInstallationDate === null),
  );
  const tickets = cases.filter(
    (c) =>
      c.clientCode === client?.shortCode &&
      c.visibility === 'client' &&
      c.status !== 'closed' &&
      (c.siteId === null ? country === '' : sites.has(c.siteId)),
  );
  const store = (r: ProgrammeTrackerRow) => `${r.projectId} · ${r.name}`;

  return (
    <>
      <PageHeader eyebrow={`/ ${t('clientOverview.title')}`} title={t('clientOverview.title')} />
      <SectionTabs tabs={REPORT_TABS} section="reports" />
      <Card>
        <p>{t('clientOverview.intro')}</p>
        <SelectField
          id="co-client"
          label={t('clientOverview.client')}
          value={clientId}
          options={[
            { value: '', label: t('clientOverview.pickClient') },
            ...clients.map((c) => ({ value: c.id, label: `${c.shortCode} — ${c.name}` })),
          ]}
          onChange={(e) => {
            setClientId(e.currentTarget.value);
          }}
        />
        <TextField
          id="co-country"
          label={t('clientOverview.country')}
          maxLength={2}
          value={country}
          onChange={(e) => {
            setCountry(e.currentTarget.value.trim().toUpperCase());
          }}
        />
        {rows === 'forbidden' ? <p>{t('clientOverview.noAccess')}</p> : null}
        {client ? (
          <Button
            variant="secondary"
            onClick={() => {
              window.print();
            }}
          >
            {t('clientOverview.print')}
          </Button>
        ) : null}
      </Card>
      {client && Array.isArray(rows) ? (
        <>
          <Card title={t('clientOverview.upcoming', { days: String(HORIZON_DAYS) })} titleId="co-upcoming">
            {upcoming.length === 0 ? <p>{t('clientOverview.none')}</p> : null}
            <ul>
              {upcoming.map((r) => (
                <li key={r.siteId}>
                  {t('clientOverview.upcomingLine', {
                    store: store(r),
                    city: r.cityName,
                    date: r.plannedInstallationDate ?? '',
                  })}
                </li>
              ))}
            </ul>
          </Card>
          <Card title={t('clientOverview.gates')} titleId="co-gates">
            <ul>
              {list
                .filter((r) => !installed(r))
                .map((r) => (
                  <li key={r.siteId}>
                    {t('clientOverview.gateLine', {
                      store: store(r),
                      gate: currentGate(r) ?? t('clientOverview.noGate'),
                    })}
                  </li>
                ))}
            </ul>
          </Card>
          <Card title={t('clientOverview.attention')} titleId="co-attention">
            {attention.length === 0 ? <p>{t('clientOverview.none')}</p> : null}
            <ul>
              {attention.map((r) => (
                <li key={r.siteId}>
                  {store(r)} —{' '}
                  {r.plannedInstallationDate === null
                    ? t('clientOverview.noDate')
                    : t('clientOverview.atRisk')}
                </li>
              ))}
            </ul>
          </Card>
          <Card title={t('clientOverview.tickets')} titleId="co-tickets">
            {tickets.length === 0 ? <p>{t('clientOverview.none')}</p> : null}
            <ul>
              {tickets.map((c) => (
                <li key={c.id}>
                  {c.committedClientDate
                    ? t('clientOverview.ticketLine', {
                        number: c.number,
                        title: c.clientTitle ?? '',
                        date: c.committedClientDate,
                      })
                    : t('clientOverview.ticketLineNoDate', { number: c.number, title: c.clientTitle ?? '' })}
                </li>
              ))}
            </ul>
          </Card>
        </>
      ) : null}
    </>
  );
}
