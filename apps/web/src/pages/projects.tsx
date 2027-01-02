// /projects — E11 AC3 (D-34 C5): the programme tracker that replaces the hand-kept Excel tracker, laid out as the
// "Markets & gates" tab of the Project mockup — projects grouped by country, each with stage, planned installation,
// R9 readiness, its gates and next step; client PO, DPIA and LPA are in the export, for roles that see them (E13). Filters: client and
// country. Each Project ID opens the project (Overview); the client summary from Portfolio sits on top (Vlad, 21 Dec); "Export CSV" downloads what is shown, for the people
// who still keep the Excel tracker until it is retired (D-19). Every string is an i18n key (ocs-ui-screen).
import { Link, useNavigate } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { AssignPmBulk } from './assign-pm-bulk.tsx';
import { CalibrationClients } from './calibration-clients.tsx';
import { CalibrationBulkForm } from './calibration-bulk-form.tsx';
import { MarkInstalledForm } from './mark-installed-form.tsx';
import { NewStore } from './new-store.tsx';
import { PortfolioClients } from './portfolio.tsx';
import {
  Button,
  MenuButton,
  Card,
  DataTable,
  FilterBar,
  FormMessage,
  GateTrack,
  PageHeader,
  StatusChip,
  useI18n,
  type Column,
} from '@ocs/ui';
import {
  loadActions,
  loadCalibrationQueue,
  loadCommercialPortfolio,
  loadDeviceGaps,
  loadPortfolio,
  loadProgrammeTracker,
  loadStaff,
  type CalibrationQueueRow,
  type ClientSummary,
  type CommercialPortfolioRow,
  type DeviceGapsRow,
  type ProgrammeTrackerRow,
  type SiteSummary,
  type StaffMember,
} from '../api.ts';
import { WithPanel } from '../with-panel.tsx';
import { canRecord, hoursLeft, stateOfRank, stateRank, type CalibrationStep } from '../calibration-view.ts';
import { countryName, dayLabel, momentLabel } from '../dates.ts';
import { nextSteps } from '../next-step.ts';
import {
  datePassed,
  gateMarks,
  inView,
  isDone,
  MISSING_VIEWS,
  PROJECT_VIEWS,
  storeCounts,
  viewCounts,
  type ViewFacts,
} from '../project-views.ts';
import { trackerCsv } from '../tracker-csv.ts';
import { useAddress } from '../use-address.ts';
import { STEP_LABELS } from './site-lifecycle.tsx';
import { withBase } from '../base-path.ts';

interface Data {
  rows: ProgrammeTrackerRow[];
  clients: ClientSummary[];
  sites: SiteSummary[];
  /** Undefined when the role may not see commercial data: they are left out of the export and there is no "No client PO" view. */
  commercial: Map<string, CommercialPortfolioRow> | undefined;
}

type Dpia = 'pending' | 'approved' | 'rejected';
const ALL = '';

export function ProjectsPage(props: { roles: readonly string[] }) {
  const { t, language } = useI18n();
  const navigate = useNavigate();
  const [data, setData] = useState<Data | 'forbidden' | 'failed' | null>(null);
  // View and filters are in the address: a link opens the same rows, Back returns to them (UX audit, step 1).
  const address = useAddress();
  const clientId = address.get('client');
  const country = address.get('country');
  const pm = address.get('pm');
  const engineer = address.get('engineer');
  const view = PROJECT_VIEWS.find((v) => v === address.get('view')) ?? PROJECT_VIEWS[0];
  /** The client list and commercial data do not depend on the filters: loaded once (review of #142), again after an archive. */
  const readLists = () => Promise.all([loadPortfolio(), loadCommercialPortfolio()]);
  const [lists, setLists] = useState(readLists);
  /** Read again after stores were marked as installed. */
  const [version, setVersion] = useState(0);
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
  }, [clientId, country, lists, version]);

  /** Who the PM of each store is: read again after an assignment (Vlad, 22 Dec). */
  const [pms, setPms] = useState<{
    of: Map<string, string | null>;
    beside: Map<string, readonly string[]>;
    engineer: Map<string, string | null>;
    staff: StaffMember[];
  } | null>(null);
  const [pmVersion, setPmVersion] = useState(0);
  useEffect(() => {
    Promise.all([loadPortfolio(), loadStaff()]).then(
      ([p, staff]) => {
        setPms({
          of: new Map(p.sites.map((s) => [s.id, s.pmId ?? null])),
          beside: new Map(p.sites.map((s) => [s.id, s.extraPmIds ?? []])),
          engineer: new Map(p.sites.map((s) => [s.id, s.engineerId ?? null])),
          staff,
        });
      },
      () => {
        setPms(null);
      },
    );
  }, [pmVersion]);
  /** The next step of each store (D-69); null while not loaded or not allowed. */
  const [steps, setSteps] = useState<ReturnType<typeof nextSteps> | null>(null);
  useEffect(() => {
    loadActions(false).then(
      (actions) => {
        setSteps(nextSteps(actions));
      },
      () => {
        setSteps(null);
      },
    );
  }, []);
  /** The stores waiting for their calibration (Vlad, 25 Dec); null while not loaded or not allowed. */
  const [calibration, setCalibration] = useState<ReadonlyMap<string, CalibrationQueueRow> | null>(null);
  useEffect(() => {
    loadCalibrationQueue().then(
      (queue) => {
        setCalibration(queue ? new Map(queue.map((c) => [c.siteId, c])) : null);
      },
      () => {
        setCalibration(null);
      },
    );
  }, [version]);
  /** The stores whose cameras need a look (D-98); null while not loaded or not allowed. */
  const [gaps, setGaps] = useState<ReadonlyMap<string, DeviceGapsRow> | null>(null);
  useEffect(() => {
    loadDeviceGaps().then(
      (rows) => {
        setGaps(rows ? new Map(rows.map((g) => [g.siteId, g])) : null);
      },
      () => {
        setGaps(null);
      },
    );
  }, []);
  const pmsOf = (siteId: string) => [pms?.of.get(siteId) ?? null, ...(pms?.beside.get(siteId) ?? [])];
  const pmName = (siteId: string) =>
    pmsOf(siteId)
      .flatMap((id) => pms?.staff.find((s) => s.id === id)?.name ?? [])
      .join(', ') || '—';

  const engineerName = (siteId: string) =>
    pms?.staff.find((s) => s.id === pms.engineer.get(siteId))?.name ?? '—';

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
    hasStep: steps ? (projectId) => steps.has(projectId) : undefined,
    hasPo: commercialOf && ((siteId) => (commercialOf.get(siteId)?.poCount ?? 0) > 0),
    toCalibrate: calibration ? (siteId) => calibration.has(siteId) : undefined,
    camerasToCheck: gaps ? (siteId) => gaps.has(siteId) : undefined,
  };
  const filtered = (loaded?.rows ?? []).filter(
    (r) => (!pm || pmsOf(r.siteId).includes(pm)) && (!engineer || pms?.engineer.get(r.siteId) === engineer),
  );
  const shown = filtered.filter((r) => inView(r, view, facts));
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
    if (head === 'status') return t(`site.status.${rest as 'on_hold' | 'closed'}`);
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

  const columns: Column<ProgrammeTrackerRow>[] = [
    {
      key: 'store',
      label: t('portfolio.col.site'),
      sortValue: (r) => r.name,
      phone: 'title',
      clip: 'wide',
      render: (r) => (
        <Link to="/sites/$siteId/$tab" params={{ siteId: r.siteId, tab: 'overview' }}>
          {r.name}
        </Link>
      ),
    },
    {
      key: 'city',
      label: t('portfolio.col.city'),
      phone: 'hide',
      clip: true,
      priority: 2,
      sortValue: (r) => r.cityName,
      render: (r) => r.cityName,
    },
    {
      key: 'id',
      phone: 'bare',
      label: t('portfolio.col.projectId'),
      sortValue: (r) => r.projectId,
      render: (r) => (
        <Link className="ui-code" to="/sites/$siteId/$tab" params={{ siteId: r.siteId, tab: 'overview' }}>
          {r.projectId}
        </Link>
      ),
    },
    {
      key: 'gates',
      phone: 'hide',
      label: t('projects.col.gates'),
      clip: true,
      sortValue: (r) => r.gates.filter((g) => g.status === 'passed').length,
      filter: false,
      render: (r) => <GateTrack gates={gateMarks(r.gates, r.readinessAtRisk)} />,
    },
    {
      key: 'stage',
      phone: 'hide',
      label: t('projects.col.stage'),
      sortValue: (r) => r.stage ?? '',
      clip: true,
      priority: 3,
      render: (r) => {
        if (r.status !== 'open') return <StatusChip tone="wait">{t(`site.status.${r.status}`)}</StatusChip>;
        if (r.camerasToRecord) return <StatusChip tone="wait">{t('lifecycle.toRecord')}</StatusChip>;
        const stage = r.stage ? STEP_LABELS[r.stage] : undefined;
        return stage ? t(stage) : <span className="ocs-muted">{t('projects.notStarted')}</span>;
      },
    },
    {
      key: 'date',
      phone: 'bare',
      label: t('lifecycle.planned'),
      sortValue: (r) => (isDone(r) ? r.stepDates?.installed : r.plannedInstallationDate) ?? '9999',
      filter: (r) => {
        const on = isDone(r) ? r.stepDates?.installed : r.plannedInstallationDate;
        return on ? dayLabel(on, language) : '';
      },
      render: (r) => <Installation row={r} today={facts.today} />,
    },
    {
      key: 'pm',
      phone: 'hide',
      label: t('site.pm'),
      clip: true,
      priority: 3,
      sortValue: (r) => pmName(r.siteId),
      render: (r) => pmName(r.siteId),
    },
    ...(steps
      ? [
          {
            key: 'step',
            phone: 'bare' as const,
            label: t('store.nextStep'),
            clip: true as const,
            sortValue: (r: ProgrammeTrackerRow) => steps.get(r.projectId)?.due ?? '9999',
            render: (r: ProgrammeTrackerRow) => {
              const step = steps.get(r.projectId);
              return step ? (
                <>
                  {step.title} <span className="ocs-muted">{dayLabel(step.due, language)}</span>
                </>
              ) : (
                <span className="ocs-muted">{t('store.nextStep.missing')}</span>
              );
            },
          },
        ]
      : []),
  ];
  const day = (on: string | null | undefined) => (on ? dayLabel(on, language) : '—');
  /** In this view the gates, the stage and the next step give way to the calibration. */
  const calibrationColumns: Column<ProgrammeTrackerRow>[] = [
    ...columns.filter((c) => ['store', 'city', 'id', 'date'].includes(c.key)),
    {
      key: 'dpia',
      label: t('commercial.kind.dpia'),
      sortValue: (r) => calibration?.get(r.siteId)?.dpiaOn ?? '9999',
      render: (r) => day(calibration?.get(r.siteId)?.dpiaOn),
    },
    {
      key: 'requested',
      label: t('calibration.date'),
      sortValue: (r) => calibration?.get(r.siteId)?.requestedOn ?? '9999',
      render: (r) => day(calibration?.get(r.siteId)?.requestedOn),
    },
    {
      key: 'access',
      label: t('calibration.queue.access'),
      phone: 'bare',
      sortValue: (r) => calibration?.get(r.siteId)?.accessFrom ?? '9999',
      filter: false,
      render: (r) => <CalibrationAccess row={calibration?.get(r.siteId)} />,
    },
    ...columns.filter((c) => c.key === 'pm'),
  ];
  /** In this view the cameras take the place of the gates, the date and the next step (D-98). */
  const cameraColumns: Column<ProgrammeTrackerRow>[] = [
    ...columns.filter((c) => ['store', 'city', 'id'].includes(c.key)),
    {
      key: 'offline',
      label: t('cameras.offline'),
      phone: 'bare',
      sortValue: (r) => gaps?.get(r.siteId)?.offlineSince ?? '9999',
      filter: false,
      render: (r) => <CamerasOffline row={gaps?.get(r.siteId)} />,
    },
    {
      key: 'differ',
      label: t('cameras.differ'),
      sortValue: (r) => {
        const g = gaps?.get(r.siteId);
        return g ? g.notInOcs + g.notOnPlatform : 0;
      },
      filter: false,
      render: (r) => <CamerasDiffer row={gaps?.get(r.siteId)} />,
    },
    {
      key: 'read',
      label: t('cameras.read'),
      priority: 3,
      sortValue: (r) => gaps?.get(r.siteId)?.readAt ?? '',
      filter: false,
      render: (r) => {
        const at = gaps?.get(r.siteId)?.readAt;
        return at ? momentLabel(at, language) : '—';
      },
    },
    {
      key: 'engineer',
      label: t('site.engineer'),
      clip: true,
      sortValue: (r) => engineerName(r.siteId),
      render: (r) => engineerName(r.siteId),
    },
    ...columns.filter((c) => c.key === 'pm'),
  ];
  const counts = storeCounts(filtered, facts.today);
  const views = viewCounts(filtered, facts, view);
  /** A store that lacks something is one to install: that view stays marked while the filter is on. */
  const tab = MISSING_VIEWS.includes(view) ? PROJECT_VIEWS[0] : view;
  const [showClients, setShowClients] = useState(false);
  const [adding, setAdding] = useState(false);
  const mayAssign = pms !== null && props.roles.includes('director');
  /** The stores being marked as installed; null: the panel is closed. */
  const [marking, setMarking] = useState<readonly string[] | null>(null);
  const toMark = (ids: readonly string[]) =>
    (loaded?.rows ?? []).filter((r) => ids.includes(r.siteId) && !isDone(r));
  /** The calibration step being recorded for the ticked stores. */
  const [chosen, setCalibrating] = useState<{ step: CalibrationStep; ids: readonly string[] } | null>(null);
  const toRecord = (step: CalibrationStep, ids: readonly string[]) =>
    (loaded?.rows ?? []).filter((r) => ids.includes(r.siteId) && canRecord(calibration?.get(r.siteId), step));
  const mayCalibrate = props.roles.some((r) => r === 'director' || r === 'pm' || r === 'rnd');
  const inCalibration = view === 'calibration';
  const inCameras = view === 'cameras';
  const calibrating = inCalibration ? chosen : null;
  const mayMark = !inCalibration && !inCameras && props.roles.some((r) => r === 'director' || r === 'pm');

  return (
    <>
      <PageHeader
        eyebrow={
          loaded
            ? t('projects.meta', {
                installed: String(counts.installed),
                dated: String(counts.dated),
                passed: String(counts.passed),
                undated: String(counts.undated),
              })
            : ''
        }
        title={t('projects.title')}
        {...(loaded ? { count: counts.all } : {})}
        actions={
          <>
            <Button
              aria-expanded={showClients}
              onClick={() => {
                setShowClients(!showClients);
              }}
            >
              {t('portfolio.clients')}
            </Button>
            {loaded && props.roles.some((r) => r === 'director' || r === 'admin') ? (
              <Button
                variant="primary"
                onClick={() => {
                  setMarking(null);
                  setCalibrating(null);
                  setAdding(true);
                }}
              >
                {t('newStore.title')}
              </Button>
            ) : null}
          </>
        }
      />
      {data === null ? <p>{t('common.loading')}</p> : null}
      {data === 'forbidden' ? <p>{t('projects.noAccess')}</p> : null}
      {data === 'failed' ? <FormMessage tone="error">{t('projects.failed')}</FormMessage> : null}
      {showClients ? (
        <PortfolioClients
          mayArchive={props.roles.includes('director')}
          onChanged={() => {
            setLists(readLists());
            address.set({ client: ALL, country: ALL });
          }}
        />
      ) : null}
      {loaded ? (
        <>
          <nav className="ocs-tabs" aria-label={t('projects.views')}>
            {views
              .filter((v) => !MISSING_VIEWS.includes(v.view))
              .map((v) => (
                <Link
                  key={v.view}
                  to="/projects"
                  search={(prev: Record<string, unknown>) =>
                    ({ ...prev, view: v.view === PROJECT_VIEWS[0] ? undefined : v.view }) as never
                  }
                  activeOptions={{ includeSearch: true, explicitUndefined: true }}
                  aria-current={v.view === tab ? 'page' : undefined}
                >
                  {t(`projects.view.${v.view}`)} <span className="ocs-tabs__count">{v.count}</span>
                </Link>
              ))}
          </nav>
          {inCalibration && props.roles.includes('director') ? (
            <CalibrationClients
              clients={loaded.clients}
              onDone={() => {
                setVersion((v) => v + 1);
              }}
            />
          ) : null}
          <FilterBar
            value={{
              ...{ client: clientId, country, pm, engineer },
              view: MISSING_VIEWS.includes(view) ? view : ALL,
            }}
            onChange={(change) => {
              address.set('client' in change ? { ...change, country: ALL } : change);
            }}
            filters={[
              {
                key: 'client',
                label: t('projects.filter.client'),
                options: loaded.clients.map((c) => ({ value: c.id, label: `${c.shortCode} — ${c.name}` })),
              },
              {
                key: 'country',
                label: t('projects.filter.country'),
                options: countryOptions.map((cc) => ({ value: cc, label: countryName(cc, language) })),
              },
              ...(pms
                ? [
                    {
                      key: 'pm',
                      label: t('projects.filter.pm'),
                      options: pms.staff
                        .filter(
                          (x) =>
                            x.id === pm ||
                            [...pms.of.values(), ...[...pms.beside.values()].flat()].includes(x.id),
                        )
                        .map((x) => ({ value: x.id, label: x.name })),
                    },
                    {
                      key: 'engineer',
                      label: t('site.engineer'),
                      options: pms.staff
                        .filter((x) => x.id === engineer || [...pms.engineer.values()].includes(x.id))
                        .map((x) => ({ value: x.id, label: x.name })),
                    },
                  ]
                : []),
              {
                key: 'view',
                label: t('projects.missing'),
                options: views
                  .filter((v) => MISSING_VIEWS.includes(v.view))
                  .map((v) => ({
                    value: v.view,
                    label: `${t(`projects.view.${v.view}`)} · ${String(v.count)}`,
                  })),
              },
            ]}
            actions={
              shown.length > 0 ? (
                <MenuButton label={t('projects.exportMenu')}>
                  <Button size="sm" variant="quiet" onClick={exportCsv}>
                    {t('projects.export')}
                  </Button>
                  {/* E11 AC3: the full tracker from the API — key dates, gates and commercial status (config). */}
                  {(['csv', 'xlsx'] as const).map((ext) => (
                    <a
                      key={ext}
                      className="ocs-button ocs-button--quiet ocs-button--sm"
                      href={withBase(
                        `/api/programme-tracker/export.${ext}?${new URLSearchParams({
                          ...(clientId ? { clientId } : {}),
                          ...(country ? { countryCode: country } : {}),
                        }).toString()}`,
                      )}
                      download
                    >
                      {t(ext === 'csv' ? 'projects.exportFull' : 'projects.exportFullXlsx')}
                    </a>
                  ))}
                </MenuButton>
              ) : null
            }
          />
          {/* The panel says what was recorded, so it stays when the last store has left the list. */}
          {shown.length === 0 && marking === null && calibrating === null && !adding ? (
            <Card>
              <p>{t('projects.empty')}</p>
            </Card>
          ) : (
            <WithPanel
              open={adding || marking !== null || calibrating !== null}
              title={t(
                adding
                  ? 'newStore.title'
                  : calibrating
                    ? 'projects.view.calibration'
                    : 'projects.installed.title',
              )}
              onClose={() => {
                setAdding(false);
                setMarking(null);
                setCalibrating(null);
              }}
              panel={
                adding ? (
                  <NewStore clients={loaded.clients} />
                ) : calibrating ? (
                  <CalibrationBulkForm
                    key={`${calibrating.step}-${calibrating.ids.join()}`}
                    step={calibrating.step}
                    stores={toRecord(calibrating.step, calibrating.ids)}
                    today={facts.today}
                    onDone={() => {
                      setVersion((v) => v + 1);
                    }}
                  />
                ) : (
                  <MarkInstalledForm
                    stores={toMark(marking ?? [])}
                    today={facts.today}
                    onDone={() => {
                      setVersion((v) => v + 1);
                    }}
                  />
                )
              }
            >
              <DataTable
                caption={t('projects.table')}
                columns={inCalibration ? calibrationColumns : inCameras ? cameraColumns : columns}
                rows={shown}
                rowId={(r) => r.siteId}
                rowLabel={(r) => r.projectId}
                groupOf={(r) =>
                  inCalibration ? stateRank(calibration?.get(r.siteId)?.state ?? 'to_request') : r.countryCode
                }
                groupLabel={(g) =>
                  inCalibration ? t(`calibration.queue.state.${stateOfRank(g)}`) : countryName(g, language)
                }
                groupNote={(rows) =>
                  inCalibration || inCameras
                    ? String(rows.length)
                    : t('projects.groupNote', {
                        count: String(rows.length),
                        undated: String(storeCounts(rows, facts.today).undated),
                      })
                }
                onOpen={(r) => {
                  void navigate({
                    to: '/sites/$siteId/$tab',
                    params: { siteId: r.siteId, tab: inCalibration || inCameras ? 'technical' : 'overview' },
                  });
                }}
                {...(mayAssign || mayMark || (inCalibration && mayCalibrate)
                  ? {
                      batch: (ids: readonly string[]) => (
                        <>
                          {mayAssign ? (
                            <AssignPmBulk
                              siteIds={ids}
                              pmOf={pms.of}
                              besideOf={pms.beside}
                              engineerOf={pms.engineer}
                              staff={pms.staff}
                              onDone={() => {
                                setPmVersion((v) => v + 1);
                              }}
                            />
                          ) : null}
                          {inCalibration && mayCalibrate
                            ? (['request', 'access', 'complete'] as const).map((step) => (
                                <Button
                                  key={step}
                                  size="sm"
                                  variant="secondary"
                                  disabled={toRecord(step, ids).length === 0}
                                  onClick={() => {
                                    setAdding(false);
                                    setMarking(null);
                                    setCalibrating({ step, ids });
                                  }}
                                >
                                  {t(`calibration.bulk.${step}`, {
                                    count: String(toRecord(step, ids).length),
                                  })}
                                </Button>
                              ))
                            : null}
                          {mayMark ? (
                            <Button
                              size="sm"
                              variant="secondary"
                              disabled={toMark(ids).length === 0}
                              onClick={() => {
                                setAdding(false);
                                setMarking(ids);
                              }}
                            >
                              {t('projects.installed.open', { count: String(toMark(ids).length) })}
                            </Button>
                          ) : null}
                        </>
                      ),
                    }
                  : {})}
              />
            </WithPanel>
          )}
        </>
      ) : null}
    </>
  );
}

/** How many of the store's cameras are offline, and since when the first of them. */
function CamerasOffline(props: { row: DeviceGapsRow | undefined }) {
  const { t, language } = useI18n();
  const g = props.row;
  if (!g || g.offline === 0) return <>—</>;
  return (
    <>
      <StatusChip tone="breach">
        {t('cameras.offlineOf', { count: String(g.offline), all: String(g.cameras) })}
      </StatusChip>{' '}
      {g.offlineSince ? (
        <span className="ocs-muted">{t('devices.since', { at: momentLabel(g.offlineSince, language) })}</span>
      ) : null}
    </>
  );
}

/** Cameras only the platform or only OCS knows. */
function CamerasDiffer(props: { row: DeviceGapsRow | undefined }) {
  const { t } = useI18n();
  const g = props.row;
  const parts = [
    ...(g?.notInOcs ? [t('cameras.notInOcs', { count: String(g.notInOcs) })] : []),
    ...(g?.notOnPlatform ? [t('cameras.notOnPlatform', { count: String(g.notOnPlatform) })] : []),
  ];
  return <>{parts.join(', ') || '—'}</>;
}

/** When the client's access opens and ends, in the reader's own time, and the hours left. */
function CalibrationAccess(props: { row: CalibrationQueueRow | undefined }) {
  const { t, language } = useI18n();
  const { accessFrom, accessUntil, state } = props.row ?? {};
  if (!accessFrom || !accessUntil)
    return props.row?.partsDone ? (
      <>{t('calibration.partsDone', { count: String(props.row.partsDone) })}</>
    ) : props.row?.openingSoon ? (
      <>{t('calibration.queue.opening')}</>
    ) : (
      <>—</>
    );
  const at = (iso: string) => {
    const on = new Date(iso);
    const time = on.toLocaleTimeString(language, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
    return `${dayLabel(on.toLocaleDateString('sv'), language)} ${time}`;
  };
  if (state === 'access_open')
    return (
      <>
        {t('calibration.queue.until', { until: at(accessUntil) })}{' '}
        <span className="ocs-muted">
          {t('calibration.queue.left', { hours: String(hoursLeft(accessUntil, new Date())) })}
        </span>
      </>
    );
  return <>{t('calibration.queue.window', { from: at(accessFrom), until: at(accessUntil) })}</>;
}

function Installation(props: { row: ProgrammeTrackerRow; today: string }) {
  const { t, language } = useI18n();
  const { plannedInstallationDate: date, workingDaysToInstallation: days, readinessAtRisk } = props.row;
  if (isDone(props.row)) {
    const on = props.row.stepDates?.installed;
    return on ? t('projects.installedOn', { date: dayLabel(on, language) }) : t('projects.installed');
  }
  if (date === null) return <span className="ocs-muted">{t('projects.noDate')}</span>;
  return (
    <>
      {dayLabel(date, language)}{' '}
      {datePassed(props.row, props.today) ? (
        <StatusChip tone="breach">{t('projects.datePassed')}</StatusChip>
      ) : readinessAtRisk ? (
        <StatusChip tone="risk">{t('lifecycle.readinessAtRisk')}</StatusChip>
      ) : days !== null && days >= 0 ? (
        <span className="ocs-muted">{t('projects.daysLeft', { days: String(days) })}</span>
      ) : null}
    </>
  );
}
