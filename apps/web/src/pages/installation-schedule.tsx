import {
  installationStatuses,
  type InstallationScheduleInput,
  type InstallationScheduleRow,
} from '@ocs/contracts';
import { Link } from '@tanstack/react-router';
import { useEffect, useRef, useState } from 'react';
import {
  Button,
  Card,
  Form,
  FormMessage,
  PageHeader,
  SelectField,
  TextArea,
  TextField,
  useI18n,
} from '@ocs/ui';
import {
  loadInstallationSchedules,
  loadPortfolio,
  saveInstallationSchedule,
  type SiteSummary,
} from '../api.ts';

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
type ScheduleData = Awaited<ReturnType<typeof loadInstallationSchedules>> & { sites: SiteSummary[] };

export function InstallationSchedulePage() {
  return <InstallationSchedule />;
}

export function InstallationSchedule({ site }: { site?: SiteSummary }) {
  const { t } = useI18n();
  const [data, setData] = useState<ScheduleData | null>(null);
  const [failed, setFailed] = useState(false);
  const [market, setMarket] = useState('');
  const [status, setStatus] = useState('');
  const [from, setFrom] = useState('');
  const [through, setThrough] = useState('');
  const [query, setQuery] = useState('');
  const [draft, setDraft] = useState<InstallationScheduleInput | null>(null);
  const [editing, setEditing] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [busy, setBusy] = useState(false);
  const formHeading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    let active = true;
    void Promise.all([
      loadInstallationSchedules(site?.id),
      site ? Promise.resolve({ sites: [site] }) : loadPortfolio(),
    ]).then(
      ([schedule, portfolio]) => {
        if (active) setData({ ...schedule, sites: portfolio.sites });
      },
      () => {
        if (active) setFailed(true);
      },
    );
    return () => {
      active = false;
    };
  }, [site]);
  const editorOpen = draft !== null;
  useEffect(() => {
    if (editorOpen) formHeading.current?.focus();
  }, [editorOpen]);

  const label = (value: InstallationScheduleRow['status']) => t(`schedule.status.${value}`);
  const rows = data?.rows ?? [];
  const countries = [...new Set(data?.sites.map((site) => site.countryCode))].sort();
  const withSchedule = new Set(rows.map((row) => row.siteId));
  const availableSites = data?.sites.filter((site) => !withSchedule.has(site.id)) ?? [];
  const siteOptions = availableSites.map((site) => ({
    value: site.id,
    label: `${site.projectId} · ${site.name}`,
  }));
  const byMarket = rows.filter((row) => !market || row.countryCode === market);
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
  const statusOptions = installationStatuses.map((value) => ({ value, label: label(value) }));
  const open = (row?: InstallationScheduleRow) => {
    setEditing(row !== undefined);
    setOutcome(null);
    setDraft(row ?? { ...blank, siteId: site?.id ?? '' });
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
        const fresh = await loadInstallationSchedules(site?.id);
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
  const editButton = (row: InstallationScheduleRow) =>
    data?.canEdit ? (
      <Button
        type="button"
        disabled={busy}
        onClick={() => {
          open(row);
        }}
      >
        {t('schedule.edit')}
      </Button>
    ) : null;

  return (
    <div className="ocs-stack">
      {site ? null : <PageHeader eyebrow={`/ ${t('nav.projects')}`} title={t('schedule.title')} />}
      {failed ? <FormMessage tone="error">{t('schedule.outcome.failed')}</FormMessage> : null}
      {!data && !failed ? <p>{t('common.loading')}</p> : null}
      {data ? (
        <>
          <Card title={t('schedule.table')} titleId="installation-schedule-table">
            <div className={site ? undefined : 'ocs-schedule-fields'} hidden={site !== undefined}>
              <TextField
                id="schedule-search"
                label={t('schedule.search')}
                type="search"
                value={query}
                onChange={(e) => {
                  setQuery(e.currentTarget.value);
                }}
              />
              <SelectField
                id="schedule-market"
                label={t('schedule.market')}
                value={market}
                options={[
                  { value: '', label: t('schedule.all') },
                  ...countries.map((value) => ({ value, label: value })),
                ]}
                onChange={(e) => {
                  setMarket(e.currentTarget.value);
                }}
              />
              <SelectField
                id="schedule-filter"
                label={t('schedule.status')}
                value={status}
                options={[{ value: '', label: t('schedule.all') }, ...statusOptions]}
                onChange={(e) => {
                  setStatus(e.currentTarget.value);
                }}
              />
              <TextField
                id="schedule-from"
                label={t('schedule.from')}
                type="date"
                value={from}
                onChange={(e) => {
                  setFrom(e.currentTarget.value);
                }}
              />
              <TextField
                id="schedule-through"
                label={t('schedule.through')}
                type="date"
                value={through}
                onChange={(e) => {
                  setThrough(e.currentTarget.value);
                }}
              />
            </div>
            {data.canEdit && availableSites.length ? (
              <Button
                type="button"
                disabled={busy}
                onClick={() => {
                  open();
                }}
              >
                {t('schedule.add')}
              </Button>
            ) : null}
            {outcome ? (
              <FormMessage tone={outcome === 'ok' ? 'ok' : 'error'}>
                {t(`schedule.outcome.${outcome}`)}
              </FormMessage>
            ) : null}
            {draft ? (
              <Form onSubmit={submit}>
                <h3 ref={formHeading} tabIndex={-1}>
                  {t(editing ? 'schedule.edit' : 'schedule.add')}
                </h3>
                <SelectField
                  id="schedule-site"
                  label={t('schedule.site')}
                  value={draft.siteId}
                  disabled={editing || site !== undefined}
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
            ) : null}
            {!displayed.length ? (
              <p>{t('schedule.empty')}</p>
            ) : (
              <table className="ocs-table">
                <thead>
                  <tr>
                    {(['date', 'site', 'status', 'owner', 'installer', 'nextStep', 'edit'] as const).map(
                      (key) => (
                        <th scope="col" key={key}>
                          {t(`schedule.${key}`)}
                        </th>
                      ),
                    )}
                  </tr>
                </thead>
                <tbody>
                  {displayed.map((row) => (
                    <tr key={row.siteId}>
                      <td>
                        {row.date ?? '—'} {row.localTime ?? ''}
                        {row.status === 'blocked' && row.date ? ` · ${t('schedule.original')}` : ''}
                      </td>
                      <td>
                        <Link to="/sites/$siteId" params={{ siteId: row.siteId }}>
                          {row.projectId}
                        </Link>{' '}
                        · {row.name} · {row.countryCode}
                      </td>
                      <td>{label(row.status)}</td>
                      <td>{row.owner ?? '—'}</td>
                      <td>{row.installer ?? '—'}</td>
                      <td>{row.nextStep ?? '—'}</td>
                      <td>{editButton(row)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>
          {site ? null : (
            <Card title={t('schedule.followUp')} titleId="schedule-follow-up">
              {followUps.length ? (
                <ul>
                  {followUps.map((row) => (
                    <li key={row.siteId}>
                      {row.name} · {label(row.status)} · {row.nextStep ?? '—'} {editButton(row)}
                    </li>
                  ))}
                </ul>
              ) : (
                <p>{t('schedule.empty')}</p>
              )}
            </Card>
          )}
        </>
      ) : null}
    </div>
  );
}
