// /portfolio — the Portfolio mockup (docs/ocs/reference/mockups/Portfolio.dc.html): one row per client, its whole
// programme at a glance — countries, stores and how far they are, the next installation, readiness at risk and open
// actions. The store list itself is on Sites; Projects has the per-store tracker (Vlad, 9 Dec: no copies). i18n only.
import { useEffect, useState } from 'react';
import { Card, DataTable, FormMessage, useI18n } from '@ocs/ui';
import {
  loadActions,
  loadPortfolio,
  loadProgrammeTracker,
  type ClientSummary,
  type OpenAction,
  type ProgrammeTrackerRow,
  type SiteSummary,
} from '../api.ts';
import { dayLabel } from '../dates.ts';
import { ClientArchive } from './client-archive.tsx';

interface Data {
  clients: ClientSummary[];
  sites: SiteSummary[];
  /** Undefined when the role may not see the tracker or the actions. */
  tracker: ProgrammeTrackerRow[] | undefined;
  actions: OpenAction[] | undefined;
}

/** The row of one client, from what the user may see. */
export function clientRow(client: ClientSummary, d: Data, today: string) {
  const sites = d.sites.filter((s) => s.clientId === client.id);
  const ids = new Set(sites.map((s) => s.projectId));
  const tracked = (d.tracker ?? []).filter((r) => r.clientId === client.id);
  const next = tracked
    .filter((r) => r.plannedInstallationDate !== null && r.plannedInstallationDate >= today)
    .sort((a, b) => (a.plannedInstallationDate ?? '').localeCompare(b.plannedInstallationDate ?? ''))[0];
  const actions = (d.actions ?? []).filter((a) => a.projectId !== null && ids.has(a.projectId));
  return {
    countries: [...new Set(sites.map((s) => s.countryCode))].sort(),
    stores: sites.length,
    installed: tracked.filter((r) => r.stage === 'installed' || r.stage === 'accepted').length,
    notStarted: tracked.filter((r) => r.stage === null).length,
    atRisk: tracked.filter((r) => r.readinessAtRisk).length,
    next: next ? { date: next.plannedInstallationDate ?? '', projectId: next.projectId } : null,
    open: actions.length,
    overdue: actions.filter((a) => a.overdue).length,
  };
}

type Row = ReturnType<typeof clientRow>;

/** Clients at a glance, on top of Projects (interface revision, Vlad 21 Dec). */
export function PortfolioClients(props: { mayArchive: boolean; onChanged: () => void }) {
  const { t, language } = useI18n();
  const [data, setData] = useState<Data | 'failed' | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    Promise.all([
      loadPortfolio(),
      loadProgrammeTracker().catch(() => undefined),
      loadActions(false).catch(() => undefined),
    ]).then(
      ([p, tracker, actions]) => {
        setData({ ...p, tracker, actions });
      },
      () => {
        setData('failed');
      },
    );
  }, [attempt]);
  const today = new Date().toISOString().slice(0, 10);
  return (
    <>
      {data === null ? <p>{t('common.loading')}</p> : null}
      {data === 'failed' ? <FormMessage tone="error">{t('portfolio.failed')}</FormMessage> : null}
      {data && data !== 'failed' ? (
        <Card title={t('portfolio.clients')} titleId="portfolio-clients">
          {data.clients.length === 0 ? <p>{t('portfolio.empty')}</p> : null}
          <p>{t('portfolio.intro')}</p>
          <DataTable
            caption={t('portfolio.clients')}
            rows={data.clients.map((client) => ({ client, ...clientRow(client, data, today) }))}
            rowId={(r) => r.client.id}
            columns={[
              {
                key: 'client',
                label: t('portfolio.col.client'),
                render: (r) => `${r.client.name} · ${r.client.shortCode}`,
                sortValue: (r) => r.client.name,
                phone: 'title',
              },
              {
                key: 'countries',
                label: t('portfolio.col.countries'),
                render: (r) => r.countries.join(', ') || '—',
              },
              {
                key: 'stores',
                label: t('portfolio.col.stores'),
                render: (r) =>
                  data.tracker
                    ? t('portfolio.storesProgress', {
                        count: String(r.stores),
                        installed: String(r.installed),
                        notStarted: String(r.notStarted),
                      })
                    : String(r.stores),
                sortValue: (r) => r.stores,
              },
              ...(data.tracker
                ? [
                    {
                      key: 'next',
                      label: t('portfolio.col.next'),
                      render: (r: Row) =>
                        r.next ? `${dayLabel(r.next.date, language)} · ${r.next.projectId}` : '—',
                      sortValue: (r: Row) => r.next?.date ?? '9999',
                    },
                    {
                      key: 'atRisk',
                      label: t('portfolio.col.atRisk'),
                      render: (r: Row) => String(r.atRisk),
                      sortValue: (r: Row) => r.atRisk,
                      align: 'end' as const,
                    },
                  ]
                : []),
              ...(data.actions
                ? [
                    {
                      key: 'actions',
                      label: t('portfolio.col.actions'),
                      render: (r: Row) =>
                        t('portfolio.actionsCount', { open: String(r.open), overdue: String(r.overdue) }),
                      sortValue: (r: Row) => r.overdue,
                    },
                  ]
                : []),
            ]}
          />
          {props.mayArchive ? (
            <ClientArchive
              clients={data.clients}
              onDone={() => {
                setAttempt((n) => n + 1);
                props.onChanged();
              }}
            />
          ) : null}
        </Card>
      ) : null}
    </>
  );
}
