// /portfolio — the Portfolio mockup (docs/ocs/reference/mockups/Portfolio.dc.html): one row per client, its whole
// programme at a glance — countries, stores and how far they are, the next installation, readiness at risk and open
// actions. The store list itself is on Sites; Projects has the per-store tracker (Vlad, 9 Dec: no copies). i18n only.
import { useEffect, useState } from 'react';
import { Card, FormMessage, useI18n } from '@ocs/ui';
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

/** Clients at a glance, on top of Projects (interface revision, Vlad 21 Dec). */
export function PortfolioClients() {
  const { t, language } = useI18n();
  const [data, setData] = useState<Data | 'failed' | null>(null);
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
  }, []);
  const today = new Date().toISOString().slice(0, 10);
  return (
    <>
      {data === null ? <p>{t('common.loading')}</p> : null}
      {data === 'failed' ? <FormMessage tone="error">{t('portfolio.failed')}</FormMessage> : null}
      {data && data !== 'failed' ? (
        <Card title={t('portfolio.clients')} titleId="portfolio-clients">
          {data.clients.length === 0 ? <p>{t('portfolio.empty')}</p> : null}
          <p>{t('portfolio.intro')}</p>
          <table className="ocs-table">
            <thead>
              <tr>
                <th scope="col">{t('portfolio.col.client')}</th>
                <th scope="col">{t('portfolio.col.countries')}</th>
                <th scope="col">{t('portfolio.col.stores')}</th>
                {data.tracker ? <th scope="col">{t('portfolio.col.next')}</th> : null}
                {data.tracker ? <th scope="col">{t('portfolio.col.atRisk')}</th> : null}
                {data.actions ? <th scope="col">{t('portfolio.col.actions')}</th> : null}
              </tr>
            </thead>
            <tbody>
              {data.clients.map((c) => {
                const r = clientRow(c, data, today);
                return (
                  <tr key={c.id}>
                    <th scope="row">
                      {c.name} · {c.shortCode}
                    </th>
                    <td>{r.countries.join(', ') || '—'}</td>
                    <td>
                      {data.tracker
                        ? t('portfolio.storesProgress', {
                            count: String(r.stores),
                            installed: String(r.installed),
                            notStarted: String(r.notStarted),
                          })
                        : String(r.stores)}
                    </td>
                    {data.tracker ? (
                      <td>{r.next ? `${dayLabel(r.next.date, language)} · ${r.next.projectId}` : '—'}</td>
                    ) : null}
                    {data.tracker ? <td>{String(r.atRisk)}</td> : null}
                    {data.actions ? (
                      <td>
                        {t('portfolio.actionsCount', { open: String(r.open), overdue: String(r.overdue) })}
                      </td>
                    ) : null}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      ) : null}
    </>
  );
}
