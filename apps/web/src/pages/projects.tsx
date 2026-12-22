// /projects — E11 AC3 (D-34 C5): the programme tracker that replaces the hand-kept Excel tracker, laid out as the
// "Markets & gates" tab of the Project mockup — projects grouped by country, each with stage, planned installation,
// R9 readiness, its gates and, for roles that see commercial data, client PO and DPIA (E13). Filters: client and
// country. Each Project ID opens the project (Overview); the client summary from Portfolio sits on top (Vlad, 21 Dec); "Export CSV" downloads what is shown, for the people
// who still keep the Excel tracker until it is retired (D-19). Every string is an i18n key (ocs-ui-screen).
import { Link } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { AssignPmBulk } from './assign-pm-bulk.tsx';
import { PortfolioClients } from './portfolio.tsx';
import { Button, Card, FormMessage, PageHeader, SelectField, StatusChip, useI18n } from '@ocs/ui';
import {
  loadCommercialPortfolio,
  loadPortfolio,
  loadProgrammeTracker,
  loadStaff,
  type ClientSummary,
  type CommercialPortfolioRow,
  type ProgrammeTrackerRow,
  type SiteSummary,
  type StaffMember,
} from '../api.ts';
import { gateSummary, inView, PROJECT_VIEWS, viewCounts, type ViewFacts } from '../project-views.ts';
import { trackerCsv } from '../tracker-csv.ts';
import { useAddress } from '../use-address.ts';
import { STEP_LABELS } from './site-lifecycle.tsx';

interface Data {
  rows: ProgrammeTrackerRow[];
  clients: ClientSummary[];
  sites: SiteSummary[];
  /** Undefined when the role may not see commercial data: the PO and DPIA columns are left out. */
  commercial: Map<string, CommercialPortfolioRow> | undefined;
}

type Dpia = 'pending' | 'approved' | 'rejected';
const ALL = '';

export function ProjectsPage(props: { roles: readonly string[] }) {
  const { t } = useI18n();
  const [data, setData] = useState<Data | 'forbidden' | 'failed' | null>(null);
  // View and filters are in the address: a link opens the same rows, Back returns to them (UX audit, step 1).
  const address = useAddress();
  const clientId = address.get('client');
  const country = address.get('country');
  const pm = address.get('pm');
  const view = PROJECT_VIEWS.find((v) => v === address.get('view')) ?? 'all';
  /** The client list and commercial data do not depend on the filters: loaded once (review of #142). */
  const [lists] = useState(() => Promise.all([loadPortfolio(), loadCommercialPortfolio()]));
  useEffect(() => {
    const filter = { ...(clientId ? { clientId } : {}), ...(country ? { countryCode: country } : {}) };
    Promise.all([loadProgrammeTracker(filter), lists]).then(
      ([rows, [portfolio, commercial]]) => {
        setData(
          rows
            ? {
                rows,
                clients: portfolio.clients,
                sites: portfolio.sites,
                commercial: commercial && new Map(commercial.map((c) => [c.siteId, c])),
              }
            : 'forbidden',
        );
      },
      () => {
        setData('failed');
      },
    );
  }, [clientId, country, lists]);

  /** Who the PM of each store is: read again after an assignment (Vlad, 22 Dec). */
  const [pms, setPms] = useState<{ of: Map<string, string | null>; staff: StaffMember[] } | null>(null);
  const [pmVersion, setPmVersion] = useState(0);
  useEffect(() => {
    Promise.all([loadPortfolio(), loadStaff()]).then(
      ([p, staff]) => {
        setPms({ of: new Map(p.sites.map((s) => [s.id, s.pmId ?? null])), staff });
      },
      () => {
        setPms(null);
      },
    );
  }, [pmVersion]);
  const pmName = (siteId: string) => pms?.staff.find((s) => s.id === pms.of.get(siteId))?.name ?? '—';

  const loaded = typeof data === 'object' && data !== null ? data : null;
  /** Countries of the selected client's projects. */
  const countryOptions = [
    ...new Set(
      (loaded?.sites ?? []).filter((s) => !clientId || s.clientId === clientId).map((s) => s.countryCode),
    ),
  ].sort();
  const commercialOf = loaded?.commercial;
  const facts: ViewFacts = {
    today: new Date().toISOString().slice(0, 10),
    pmOf: pms?.of,
    hasPo: commercialOf && ((siteId) => (commercialOf.get(siteId)?.poCount ?? 0) > 0),
  };
  const filtered = (loaded?.rows ?? []).filter((r) => !pm || pms?.of.get(r.siteId) === pm);
  const shown = filtered.filter((r) => inView(r, view, facts));
  const countries = [...new Set(shown.map((r) => r.countryCode))].sort();
  const poText = (money: CommercialPortfolioRow | undefined) =>
    money && money.poCount > 0
      ? t('commercial.overview.poLine', { count: String(money.poCount), eur: money.poEur })
      : t('commercial.overview.missing');
  const dpiaText = (money: CommercialPortfolioRow | undefined) =>
    money?.dpia ? t(`commercial.status.${money.dpia as Dpia}`) : t('commercial.overview.missing');
  const lpaText = (money: CommercialPortfolioRow | undefined) =>
    money?.lpa ? t(`commercial.status.${money.lpa as Dpia}`) : t('commercial.overview.missing');
  const label = (key: string): string => {
    const [head, rest] = key.split('.') as [string, string | undefined];
    if (head === 'stage') {
      const step = rest ? STEP_LABELS[rest] : undefined;
      return step ? t(step) : (rest ?? '');
    }
    if (head === 'gate') return t(`lifecycle.gate.${rest as 'passed' | 'current' | 'not_started'}`);
    const fixed = {
      projectId: t('portfolio.col.projectId'),
      site: t('portfolio.col.site'),
      country: t('projects.filter.country'),
      city: t('portfolio.col.city'),
      standard: t('portfolio.col.standard'),
      stage: t('projects.col.stage'),
      planned: t('lifecycle.planned'),
      daysTo: t('projects.col.daysTo'),
      readiness: t('projects.col.readiness'),
      atRisk: t('lifecycle.readinessAtRisk'),
      po: t('commercial.kind.client_po'),
      dpia: t('commercial.kind.dpia'),
      lpa: t('countryCompliance.kind.lpa'),
    } as Record<string, string>;
    return fixed[key] ?? key;
  };
  const exportCsv = () => {
    const commercial = loaded?.commercial;
    const csv = trackerCsv(shown, {
      label,
      commercial:
        commercial &&
        new Map(
          shown.map((r) => [
            r.siteId,
            {
              po: poText(commercial.get(r.siteId)),
              dpia: dpiaText(commercial.get(r.siteId)),
              lpa: lpaText(commercial.get(r.siteId)),
            },
          ]),
        ),
    });
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `programme-tracker${country ? `-${country}` : ''}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <>
      <PageHeader eyebrow={`/ ${t('projects.title')}`} title={t('projects.title')} />
      <PortfolioClients />
      <Card>
        <p>{t('projects.intro')}</p>
        {data === null ? <p>{t('common.loading')}</p> : null}
        {data === 'forbidden' ? <p>{t('projects.noAccess')}</p> : null}
        {data === 'failed' ? <FormMessage tone="error">{t('projects.failed')}</FormMessage> : null}
        {loaded ? (
          <>
            <nav className="ocs-tabs" aria-label={t('projects.views')}>
              {viewCounts(filtered, facts).map((v) => (
                <Link
                  key={v.view}
                  to="/projects"
                  search={(prev: Record<string, unknown>) =>
                    ({ ...prev, view: v.view === 'all' ? undefined : v.view }) as never
                  }
                  aria-current={v.view === view ? 'page' : undefined}
                >
                  {t(`projects.view.${v.view}`)} · {v.count}
                </Link>
              ))}
            </nav>
            <div className="ocs-schedule-fields">
              <SelectField
                id="projects-client"
                label={t('projects.filter.client')}
                value={clientId}
                options={[
                  { value: ALL, label: t('projects.filter.allClients') },
                  ...loaded.clients.map((c) => ({ value: c.id, label: `${c.shortCode} — ${c.name}` })),
                ]}
                onChange={(e) => {
                  address.set({ client: e.currentTarget.value, country: ALL });
                }}
              />
              <SelectField
                id="projects-country"
                label={t('projects.filter.country')}
                value={country}
                options={[
                  { value: ALL, label: t('projects.filter.allCountries') },
                  ...countryOptions.map((cc) => ({ value: cc, label: cc })),
                ]}
                onChange={(e) => {
                  address.set({ country: e.currentTarget.value });
                }}
              />
              {pms ? (
                <SelectField
                  id="projects-pm-filter"
                  label={t('projects.filter.pm')}
                  value={pm}
                  options={[
                    { value: ALL, label: t('projects.filter.allPms') },
                    ...pms.staff
                      .filter((x) => x.id === pm || [...pms.of.values()].includes(x.id))
                      .map((x) => ({ value: x.id, label: x.name })),
                  ]}
                  onChange={(e) => {
                    address.set({ pm: e.currentTarget.value });
                  }}
                />
              ) : null}
            </div>
            {shown.length === 0 ? (
              <p>{t('projects.empty')}</p>
            ) : (
              <div className="ocs-stack">
                <Button type="button" variant="secondary" onClick={exportCsv}>
                  {t('projects.export')}
                </Button>
                {/* E11 AC3: the full tracker from the API — key dates, gates and commercial status (config). */}
                {(['csv', 'xlsx'] as const).map((ext) => (
                  <a
                    key={ext}
                    className="ocs-button ocs-button--secondary"
                    href={`/api/programme-tracker/export.${ext}?${new URLSearchParams({
                      ...(clientId ? { clientId } : {}),
                      ...(country ? { countryCode: country } : {}),
                    }).toString()}`}
                    download
                  >
                    {t(ext === 'csv' ? 'projects.exportFull' : 'projects.exportFullXlsx')}
                  </a>
                ))}
              </div>
            )}
          </>
        ) : null}
      </Card>
      {pms && filtered.length > 0 && props.roles.includes('director') ? (
        <AssignPmBulk
          siteIds={shown.map((r) => r.siteId)}
          pmOf={pms.of}
          staff={pms.staff}
          onDone={() => {
            setPmVersion((v) => v + 1);
          }}
        />
      ) : null}
      {loaded
        ? countries.map((cc) => {
            const rows = shown.filter((r) => r.countryCode === cc);
            return (
              <Card key={cc} title={t('projects.country', { country: cc, count: String(rows.length) })}>
                <table className="ocs-table">
                  <thead>
                    <tr>
                      <th scope="col">{t('portfolio.col.projectId')}</th>
                      <th scope="col">{t('portfolio.col.site')}</th>
                      <th scope="col">{t('portfolio.col.city')}</th>
                      <th scope="col">{t('portfolio.col.standard')}</th>
                      <th scope="col">{t('site.pm')}</th>
                      <th scope="col">{t('projects.col.stage')}</th>
                      <th scope="col">{t('lifecycle.planned')}</th>
                      <th scope="col">{t('projects.col.gates')}</th>
                      {loaded.commercial ? (
                        <>
                          <th scope="col">{t('commercial.kind.client_po')}</th>
                          <th scope="col">{t('commercial.kind.dpia')}</th>
                          <th scope="col">{t('countryCompliance.kind.lpa')}</th>
                        </>
                      ) : null}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => {
                      const money = loaded.commercial?.get(r.siteId);
                      const stage = r.stage ? STEP_LABELS[r.stage] : undefined;
                      return (
                        <tr key={r.siteId}>
                          <td>
                            <Link to="/sites/$siteId/$tab" params={{ siteId: r.siteId, tab: 'overview' }}>
                              {r.projectId}
                            </Link>
                          </td>
                          <td>{r.name}</td>
                          <td>{r.cityName}</td>
                          <td>{r.standard}</td>
                          <td>{pmName(r.siteId)}</td>
                          <td>{stage ? t(stage) : t('projects.notStarted')}</td>
                          <td>
                            {r.plannedInstallationDate ?? '—'}
                            {r.workingDaysToInstallation !== null && r.workingDaysToInstallation >= 0
                              ? ` · ${t('lifecycle.daysTo', { days: String(r.workingDaysToInstallation) })}`
                              : ''}
                            {r.readinessAtRisk ? (
                              <div>
                                <StatusChip tone="escalated" /> {t('lifecycle.readinessAtRisk')}
                              </div>
                            ) : null}
                          </td>
                          <td>
                            <Gates gates={r.gates} />
                          </td>
                          {loaded.commercial ? (
                            <>
                              <td>{poText(money)}</td>
                              <td>{dpiaText(money)}</td>
                              <td>{lpaText(money)}</td>
                            </>
                          ) : null}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </Card>
            );
          })
        : null}
    </>
  );
}

/** One line per store; the dates of every gate are on its Lifecycle tab and in the exports. */
function Gates(props: { gates: ProgrammeTrackerRow['gates'] }) {
  const { t } = useI18n();
  const g = gateSummary(props.gates);
  if (g.total === 0) return '—';
  const passed = t('projects.gates.passed', { passed: String(g.passed), total: String(g.total) });
  return g.current ? `${passed} · ${g.current}` : passed;
}
