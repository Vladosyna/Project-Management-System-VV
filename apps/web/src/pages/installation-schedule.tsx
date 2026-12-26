// /installation-schedule on the design system (D-69): four weeks by market, or the same stores as a list; a store is planned
// in a panel beside it. "Ready to plan" = the Site Information Card is complete and there is no date (SOP-DEL-04 §1).
import { installationStatuses, type InstallationScheduleInput } from '@ocs/contracts';
import { Link, useNavigate } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import {
  Button,
  Card,
  DataTable,
  FilterBar,
  Form,
  FormMessage,
  PageHeader,
  SelectField,
  SidePanel,
  StatusChip,
  TextArea,
  TextField,
  useI18n,
  WeekBoard,
  type Column,
} from '@ocs/ui';
import {
  loadCommercialPortfolio,
  loadInstallationSchedules,
  loadPortfolio,
  loadProgrammeTracker,
  saveInstallationSchedule,
  type ProgrammeTrackerRow,
  type ScheduledStore,
  type SiteSummary,
} from '../api.ts';
import { countryName, dayLabel } from '../dates.ts';
import { isDone, quotedWithoutDate } from '../project-views.ts';
import { loadPart } from '../load-part.ts';
import { addDays, BOARD_DAYS, isDate, marketRows, mondayOf } from '../schedule-board.ts';
import { useAddress } from '../use-address.ts';
import { BoardHolidays, DayWarning, useHolidays } from './schedule-holidays.tsx';

const blank: InstallationScheduleInput = {
  siteId: '',
  revision: null,
  status: 'unscheduled',
  date: null,
  localTime: null,
  owner: null,
  installer: null,
  nextStep: null,
  source: null,
};
type Outcome = Awaited<ReturnType<typeof saveInstallationSchedule>>;
type ScheduleData = Awaited<ReturnType<typeof loadInstallationSchedules>> & {
  sites: SiteSummary[];
  /** Stores with a complete card; empty when the role may not see the tracker. */
  complete: ReadonlySet<string>;
  atRisk: ReadonlySet<string>;
  /** Open stores that are not installed yet. */
  waiting: ReadonlySet<string>;
  /** Not installed, no date, yet quoted or ordered (true); empty when the role may not see commercial data. */
  quoted: ReadonlyMap<string, boolean>;
};
const TONE = { confirmed: 'ok', tentative: 'progress', unscheduled: 'wait', blocked: 'breach' } as const;

export function InstallationSchedulePage() {
  const { t, language } = useI18n();
  const [data, setData] = useState<ScheduleData | null>(null);
  const [failed, setFailed] = useState(false);
  // The view, the filters and the week are in the address: a link opens the same screen (UX audit, step 1).
  const address = useAddress();
  const navigate = useNavigate();
  /** On a phone the list comes first: the board of four weeks needs the width (visual audit of 25 Dec). */
  const [phone] = useState(() => window.matchMedia('(max-width: 800px)').matches);
  const list = (address.get('view') || (phone ? 'list' : 'board')) === 'list';
  const market = address.get('market');
  const status = address.get('status');
  const from = address.get('from');
  const through = address.get('through');
  const today = new Date().toISOString().slice(0, 10);
  const week = address.get('week');
  const start = mondayOf(isDate(week) ? week : today);
  const [query, setQuery] = useState('');
  const [draft, setDraft] = useState<InstallationScheduleInput | null>(null);
  const [editing, setEditing] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    void Promise.all([
      loadInstallationSchedules(),
      loadPortfolio(),
      loadPart(loadProgrammeTracker(), []),
      loadPart(loadCommercialPortfolio(), []),
    ]).then(
      ([schedule, portfolio, tracker, commercial]) => {
        const ids = (keep: (r: ProgrammeTrackerRow) => boolean) =>
          new Set(tracker.value.filter(keep).map((r) => r.siteId));
        if (active)
          setData({
            ...schedule,
            sites: portfolio.sites.filter((s) => (s.status ?? 'open') === 'open'),
            complete: ids((r) => r.stage === 'card_complete'),
            atRisk: ids((r) => r.readinessAtRisk),
            waiting: ids((r) => r.status === 'open' && !isDone(r)),
            quoted: quotedWithoutDate(tracker.value, commercial.value),
          });
      },
      () => {
        if (active) setFailed(true);
      },
    );
    return () => {
      active = false;
    };
  }, []);

  const label = (value: ScheduledStore['status']) => t(`schedule.status.${value}`);
  const all = data?.rows ?? [];
  /** Installed stores are no longer planned: they stand on the board only, on their real day. */
  const rows = all.filter((row) => row.installedOn === null);
  const countries = [...new Set(data?.sites.map((site) => site.countryCode))].sort();
  const withSchedule = new Set(all.map((row) => row.siteId));
  const availableSites = data?.sites.filter((site) => !withSchedule.has(site.id)) ?? [];
  const siteOptions = availableSites.map((site) => ({
    value: site.id,
    label: `${site.projectId} · ${site.name}`,
  }));
  const byMarket = rows.filter((row) => !market || row.countryCode === market);
  // Ready stores have their own card; here are those with a quotation or order that still wait for something else.
  const quoted = (data?.sites ?? [])
    .filter(
      (s) =>
        data?.quoted.has(s.id) &&
        !data.complete.has(s.id) &&
        !withSchedule.has(s.id) &&
        (!market || s.countryCode === market),
    )
    .sort((a, b) => Number(data?.quoted.get(b.id)) - Number(data?.quoted.get(a.id)));
  const followUps = byMarket.filter((row) => row.status === 'blocked' || row.status === 'unscheduled');
  const term = query.trim().toLocaleLowerCase();
  const displayed = byMarket
    .filter(
      (row) =>
        (!status || row.status === status) &&
        ((!from && !through) ||
          (row.status !== 'blocked' &&
            row.date !== null &&
            (!from || row.date >= from) &&
            (!through || row.date <= through))) &&
        (!term ||
          [row.name, row.projectId, row.owner, row.installer].some((value) =>
            value?.toLocaleLowerCase().includes(term),
          )),
    )
    .sort(
      (a, b) =>
        (a.date ?? '\uffff').localeCompare(b.date ?? '\uffff') ||
        (a.localTime ?? '\uffff').localeCompare(b.localTime ?? '\uffff') ||
        a.projectId.localeCompare(b.projectId),
    );
  const draftCountry = data?.sites.find((site) => site.id === draft?.siteId)?.countryCode;
  const statusOptions = installationStatuses.map((value) => ({ value, label: label(value) }));
  const open = (row?: ScheduledStore, siteId = '') => {
    setEditing(row !== undefined);
    setOutcome(null);
    setDraft(row ?? { ...blank, siteId });
  };
  const edit = <K extends keyof InstallationScheduleInput>(key: K, value: InstallationScheduleInput[K]) => {
    setDraft((current) => current && { ...current, [key]: value });
  };
  const submit = async () => {
    if (!draft || busy) return;
    setBusy(true);
    setOutcome(null);
    try {
      const result = await saveInstallationSchedule(draft);
      if (result === 'ok' || result === 'conflict') {
        const fresh = await loadInstallationSchedules();
        setData((current) => current && { ...current, ...fresh });
      }
      if (result === 'ok' || result === 'conflict') setDraft(null);
      setOutcome(result);
    } catch {
      setOutcome('failed');
    } finally {
      setBusy(false);
    }
  };
  const field = (
    key: 'date' | 'localTime' | 'owner' | 'installer' | 'nextStep' | 'source',
    type?: string,
  ) => (
    <TextField
      key={key}
      id={`schedule-${key}`}
      label={t(`schedule.${key}`)}
      type={type}
      value={draft?.[key] ?? ''}
      onChange={(e) => {
        edit(key, e.currentTarget.value || null);
      }}
    />
  );
  const editButton = (row: ScheduledStore) =>
    data?.canEdit ? (
      <Button
        type="button"
        size="sm"
        disabled={busy}
        onClick={() => {
          open(row);
        }}
      >
        {t('schedule.edit')}
      </Button>
    ) : null;

  const planned = byMarket.filter((row) => row.status === 'confirmed' || row.status === 'tentative');
  const free = useHolidays(market ? [market] : countries, start, BOARD_DAYS);
  const board = marketRows(
    all.filter((row) => !market || row.countryCode === market),
    start,
    data?.atRisk ?? new Set(),
    free.holidays,
  );
  // A date that is gone stays in sight, whatever weeks are on the screen (visual audit, 23 Dec, item 5).
  const passed = planned.filter((r) => r.date !== null && r.date < today && data?.waiting.has(r.siteId));
  const ready = (data?.sites ?? []).filter(
    (site) =>
      data?.complete.has(site.id) &&
      (!market || site.countryCode === market) &&
      !rows.some((row) => row.siteId === site.id && row.status !== 'unscheduled'),
  );
  const planSite = (siteId: string) => {
    open(
      rows.find((row) => row.siteId === siteId),
      siteId,
    );
  };
  const days = Array.from({ length: BOARD_DAYS }, (_, i) => {
    const date = addDays(start, i);
    return {
      label: String(Number(date.slice(8))),
      off: i % 7 > 4,
      ...(i % 7 === 0 ? { week: dayLabel(date, language).replace(/^\S+ /, '') } : {}),
    };
  });
  const now = Math.round((Date.parse(today) - Date.parse(start)) / 86_400_000);
  const turn = (weeks: number) => () => {
    address.set({ week: weeks === 0 ? '' : addDays(start, weeks * 7) });
  };
  const text = (key: 'owner' | 'installer' | 'nextStep'): Column<ScheduledStore> => ({
    key,
    label: t(`schedule.${key}`),
    sortValue: (row) => row[key] ?? '',
    render: (row) => row[key] ?? '—',
  });
  const columns: Column<ScheduledStore>[] = [
    {
      key: 'date',
      label: t('schedule.date'),
      sortValue: (row) => `${row.date ?? '9'} ${row.localTime ?? ''}`,
      render: (row) =>
        `${row.date ? dayLabel(row.date, language) : '—'} ${row.localTime ?? ''}${
          row.status === 'blocked' && row.date ? ` · ${t('schedule.original')}` : ''
        }`,
    },
    {
      key: 'site',
      label: t('schedule.site'),
      sortValue: (row) => row.projectId,
      phone: 'title',
      render: (row) => (
        <>
          <Link className="ui-code" to="/sites/$siteId" params={{ siteId: row.siteId }}>
            {row.projectId}
          </Link>{' '}
          {row.name}, {countryName(row.countryCode, language)}
        </>
      ),
    },
    {
      key: 'status',
      label: t('schedule.status'),
      sortValue: (row) => row.status,
      render: (row) => <StatusChip tone={TONE[row.status]}>{label(row.status)}</StatusChip>,
    },
    ...(['owner', 'installer', 'nextStep'] as const).map(text),
    ...(data?.canEdit
      ? [{ key: 'edit', label: t('schedule.edit'), align: 'end' as const, render: editButton }]
      : []),
  ];

  return (
    <>
      <PageHeader
        eyebrow={
          data
            ? t('schedule.summary', {
                planned: String(planned.length),
                confirmed: String(planned.filter((row) => row.status === 'confirmed').length),
              })
            : ''
        }
        title={t('schedule.title')}
        actions={
          <>
            <Button
              onClick={() => {
                address.set({ view: list ? 'board' : 'list', status: '', from: '', through: '' });
              }}
            >
              {t(list ? 'schedule.board' : 'schedule.list')}
            </Button>
            {data?.canEdit && availableSites.length ? (
              <Button
                variant="primary"
                disabled={busy}
                onClick={() => {
                  open();
                }}
              >
                {t('schedule.add')}
              </Button>
            ) : null}
          </>
        }
      />
      {failed ? <FormMessage tone="error">{t('schedule.outcome.failed')}</FormMessage> : null}
      {!data && !failed ? <p>{t('common.loading')}</p> : null}
      {data ? (
        <div className={draft ? 'ocs-split ocs-split--panel' : undefined}>
          <div className="ocs-stack">
            <FilterBar
              value={{ market, status }}
              onChange={address.set}
              filters={[
                {
                  key: 'market',
                  label: t('schedule.market'),
                  options: countries.map((value) => ({ value, label: countryName(value, language) })),
                },
                ...(list ? [{ key: 'status', label: t('schedule.status'), options: statusOptions }] : []),
              ]}
              actions={
                list ? null : (
                  <>
                    <Button size="sm" onClick={turn(-4)}>
                      {t('schedule.earlier')}
                    </Button>
                    <Button size="sm" onClick={turn(0)}>
                      {t('nav.today')}
                    </Button>
                    <Button size="sm" onClick={turn(4)}>
                      {t('schedule.later')}
                    </Button>
                  </>
                )
              }
            />
            {outcome && !draft ? (
              <FormMessage tone={outcome === 'ok' ? 'ok' : 'error'}>
                {t(`schedule.outcome.${outcome}`)}
              </FormMessage>
            ) : null}
            {passed.length ? (
              <div className="ocs-form-message ocs-form-message--error">
                {t('schedule.passed')}
                <ul className="ocs-board__list">
                  {passed.map((r) => (
                    <li key={r.siteId}>
                      <Link to="/sites/$siteId" params={{ siteId: r.siteId }}>
                        {r.name}
                      </Link>
                      , {dayLabel(r.date ?? '', language)} {editButton(r)}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            {list ? (
              <>
                <div className="ocs-schedule-fields">
                  <TextField
                    id="schedule-search"
                    label={t('schedule.search')}
                    type="search"
                    value={query}
                    onChange={(e) => {
                      setQuery(e.currentTarget.value);
                    }}
                  />
                  {(['from', 'through'] as const).map((key) => (
                    <TextField
                      key={key}
                      id={`schedule-${key}`}
                      label={t(`schedule.${key}`)}
                      type="date"
                      value={address.get(key)}
                      onChange={(e) => {
                        address.set({ [key]: e.currentTarget.value });
                      }}
                    />
                  ))}
                </div>
                {displayed.length ? (
                  <DataTable
                    caption={t('schedule.table')}
                    columns={draft ? columns.filter((c) => !['owner', 'installer'].includes(c.key)) : columns}
                    rows={displayed}
                    rowId={(row) => row.siteId}
                    currentId={draft?.siteId}
                  />
                ) : (
                  <p>{t('schedule.empty')}</p>
                )}
              </>
            ) : board.length ? (
              <WeekBoard
                label={t('schedule.table')}
                days={days}
                {...(now >= 0 && now < BOARD_DAYS ? { today: now } : {})}
                rows={board.map((m) => ({
                  key: m.country,
                  market: countryName(m.country, language),
                  crew: m.installers.join(', ') || t('schedule.noInstaller'),
                  holidays: m.holidays,
                  jobs: m.jobs.map(({ status: s, ...job }) => ({
                    ...job,
                    note:
                      s === 'atRisk'
                        ? t('store.block.atRisk')
                        : s === 'holiday'
                          ? t('schedule.onHolidayShort')
                          : s === 'installed'
                            ? t('projects.installed')
                            : label(s),
                  })),
                }))}
                onOpen={(siteId) => {
                  if (data.canEdit && rows.some((row) => row.siteId === siteId)) planSite(siteId);
                  else void navigate({ to: '/sites/$siteId', params: { siteId } });
                }}
              />
            ) : (
              <p>{t('schedule.boardEmpty')}</p>
            )}
            {list ? null : <BoardHolidays {...free} />}
            {ready.length ? (
              <Card title={t('schedule.ready')} titleId="schedule-ready" aside={t('schedule.readyNote')}>
                <div className="ocs-row">
                  {ready.map((site) => (
                    <Button
                      key={site.id}
                      size="sm"
                      disabled={!data.canEdit || busy}
                      onClick={() => {
                        planSite(site.id);
                      }}
                    >
                      {site.name}
                    </Button>
                  ))}
                </div>
              </Card>
            ) : null}
            {quoted.length ? (
              <Card title={t('schedule.quoted')} titleId="schedule-quoted" aside={t('schedule.quotedNote')}>
                <ul className="ocs-facts ui-table">
                  {quoted.map((site) => (
                    <li key={site.id}>
                      <Link to="/sites/$siteId/$tab" params={{ siteId: site.id, tab: 'lifecycle' }}>
                        {site.name}
                      </Link>
                      <span>
                        {countryName(site.countryCode, language)}
                        {' · '}
                        {t(data.quoted.get(site.id) ? 'schedule.ordered' : 'schedule.quotedOnly')}
                      </span>
                    </li>
                  ))}
                </ul>
              </Card>
            ) : null}
            {followUps.length ? (
              <Card title={t('schedule.followUp')} titleId="schedule-follow-up">
                <ul className="ocs-facts ui-table">
                  {followUps.map((row) => (
                    <li key={row.siteId}>
                      <span>
                        {row.name}
                        {row.nextStep ? `: ${row.nextStep}` : ''}
                      </span>
                      <span className="ocs-row">
                        <StatusChip tone={TONE[row.status]}>{label(row.status)}</StatusChip>
                        {editButton(row)}
                      </span>
                    </li>
                  ))}
                </ul>
              </Card>
            ) : null}
          </div>
          {draft ? (
            <SidePanel
              title={t(editing ? 'schedule.edit' : 'schedule.add')}
              onClose={() => {
                setOutcome(null);
                setDraft(null);
              }}
            >
              {editing ? (
                <p>
                  <Link className="ui-code" to="/sites/$siteId" params={{ siteId: draft.siteId }}>
                    {rows.find((row) => row.siteId === draft.siteId)?.projectId}
                  </Link>
                </p>
              ) : null}
              <Form onSubmit={submit}>
                <SelectField
                  id="schedule-site"
                  label={t('schedule.site')}
                  value={draft.siteId}
                  disabled={editing}
                  options={
                    editing
                      ? rows
                          .filter((row) => row.siteId === draft.siteId)
                          .map((row) => ({ value: row.siteId, label: `${row.projectId} · ${row.name}` }))
                      : [{ value: '', label: '—' }, ...siteOptions]
                  }
                  onChange={(e) => {
                    edit('siteId', e.currentTarget.value);
                  }}
                />
                <div className="ocs-schedule-fields">
                  <SelectField
                    id="schedule-state"
                    label={t('schedule.status')}
                    value={draft.status}
                    options={statusOptions}
                    onChange={(e) => {
                      edit(
                        'status',
                        installationStatuses.find((value) => value === e.currentTarget.value) ??
                          'unscheduled',
                      );
                    }}
                  />
                  {field('date', 'date')}
                  {field('localTime', 'time')}
                  {field('owner')}
                  {field('installer')}
                </div>
                {draft.date && draftCountry ? <DayWarning country={draftCountry} date={draft.date} /> : null}
                <TextArea
                  id="schedule-next"
                  label={t('schedule.nextStep')}
                  value={draft.nextStep ?? ''}
                  onChange={(e) => {
                    edit('nextStep', e.currentTarget.value || null);
                  }}
                />
                {field('source')}
                <div className="ocs-schedule-fields">
                  <Button type="submit" disabled={busy || !draft.siteId}>
                    {t('schedule.save')}
                  </Button>
                  <Button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setOutcome(null);
                      setDraft(null);
                    }}
                  >
                    {t('schedule.cancel')}
                  </Button>
                </div>
              </Form>
              {outcome ? (
                <FormMessage tone={outcome === 'ok' ? 'ok' : 'error'}>
                  {t(`schedule.outcome.${outcome}`)}
                </FormMessage>
              ) : null}
            </SidePanel>
          ) : null}
        </div>
      ) : null}
    </>
  );
}
