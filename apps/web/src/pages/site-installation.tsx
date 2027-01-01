import type { InstallationPoint, InstallationPointInput, InstallationWorkbench } from '@ocs/contracts';
import type { MessageKey } from '@ocs/i18n';
import { Link } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import {
  Button,
  Card,
  DataTable,
  Form,
  FormMessage,
  SelectField,
  StatusChip,
  TextField,
  useI18n,
} from '@ocs/ui';
import {
  archiveInstallationPoint,
  installDeviceAtPoint,
  loadInstallationPoints,
  loadInstallationSchedules,
  saveInstallationPoint,
  type SiteSummary,
} from '../api.ts';
import { withBase } from '../base-path.ts';
import { Day } from '../day.tsx';
import { WithPanel } from '../with-panel.tsx';
import { DeviceLink } from './device-log.tsx';
import { InstallerCrews } from './installer-crews.tsx';
import { InstallerReadings } from './installer-readings.tsx';
import { QrScanner } from './qr-scanner.tsx';
import { SiteFiles } from './site-files.tsx';
import { InstallationZones } from './installation-zones.tsx';

export function SiteInstallation({ site }: { site: SiteSummary }) {
  const { t } = useI18n();
  return (
    <>
      <InstallationPoints siteId={site.id} />
      <Card title={t('workbench.acceptance')} titleId="installation-acceptance">
        <p className="ocs-muted">{t('files.sopFolder.08')}</p>
        <SiteFiles siteId={site.id} fixedFolder="08" />
      </Card>
    </>
  );
}

/** How far a point has come; one state instead of a column for each (D-69). */
const stateOf = (point: InstallationPoint) =>
  point.online ? 'online' : point.device ? 'installed' : point.shipped ? 'shipped' : 'planned';
const STATE_TONE = { online: 'ok', installed: 'progress', shipped: 'wait', planned: 'wait' } as const;

type Status = Awaited<ReturnType<typeof saveInstallationPoint>>;
type Schedule = Awaited<ReturnType<typeof loadInstallationSchedules>>['rows'][number];
interface View {
  workbench: InstallationWorkbench;
  schedule: Schedule | undefined;
}

function InstallationPoints({ siteId }: { siteId: string }) {
  const { t } = useI18n();
  const [view, setView] = useState<View | 'forbidden' | 'failed' | null>(null);
  const [draft, setDraft] = useState<InstallationPointInput | null>(null);
  const [link, setLink] = useState<InstallationPoint | null>(null);
  const [deviceId, setDevice] = useState('');
  const [code, setCode] = useState('');
  const [note, setNote] = useState('');
  const [status, setStatus] = useState<Status | null>(null);
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let active = true;
    void Promise.all([loadInstallationPoints(siteId), loadInstallationSchedules(siteId)]).then(
      ([workbench, schedule]) => {
        if (active) setView(workbench ? { workbench, schedule: schedule.rows[0] } : 'forbidden');
      },
      () => {
        if (active) setView('failed');
      },
    );
    return () => {
      active = false;
    };
  }, [siteId, version]);

  if (view === null) return <p>{t('common.loading')}</p>;
  if (typeof view === 'string') return <FormMessage tone="error">{t(`workbench.${view}`)}</FormMessage>;
  const { workbench, schedule } = view;
  const { proposal, points, zones, devices, job, canEdit } = workbench;
  /** An archived zone keeps its id on the point; its name is no longer listed. */
  const zoneOf = (point: InstallationPoint) => zones.find((zone) => zone.id === point.zoneId)?.name;
  const close = () => {
    setDraft(null);
    setLink(null);
  };
  const run = async (write: () => Promise<Status>) => {
    if (busy) return;
    setBusy(true);
    setStatus(null);
    try {
      const outcome = await write();
      setStatus(outcome);
      if (outcome === 'ok' || outcome === 'conflict') {
        close();
        setVersion((value) => value + 1);
      }
    } catch {
      setStatus('failed');
    } finally {
      setBusy(false);
    }
  };
  const edit = (point?: InstallationPoint) => {
    if (!proposal) return;
    close();
    setStatus(null);
    setDraft(
      point ?? {
        id: null,
        revision: null,
        siteId,
        proposalId: proposal.id,
        pointNo: Math.max(0, ...points.map(({ pointNo }) => pointNo)) + 1,
        location: null,
        zoneId: null,
        model: proposal.models[0] ?? '',
      },
    );
  };
  const attach = (point: InstallationPoint) => {
    close();
    setStatus(null);
    setDevice(point.device?.id ?? '');
    setCode('');
    setNote('');
    setLink(point);
  };
  const update = (patch: Partial<InstallationPointInput>) => {
    setDraft((current) => current && { ...current, ...patch });
  };
  return (
    <Card title={t('workbench.points')} titleId="installation-points">
      <p>
        <Day on={schedule?.installedOn ?? schedule?.date ?? null} /> ·{' '}
        {schedule?.installedOn
          ? t('store.installedOn')
          : t(`schedule.status.${schedule?.status ?? 'unscheduled'}`)}{' '}
        · {job?.partnerLabel ?? '—'}
        {job ? ' · ' + t(`installers.status.${job.status}` as MessageKey) : ''}
      </p>
      {canEdit && schedule?.date && schedule.status !== 'unscheduled' && !schedule.installedOn ? (
        <p>
          <a href={withBase(`/api/sites/${siteId}/visit-notice.eml`)} download>
            {t('workbench.visitNotice')}
          </a>{' '}
          <span className="ocs-muted">{t('workbench.visitNoticeHint')}</span>
        </p>
      ) : null}
      <Link to="/installation-schedule">{t('schedule.title')}</Link>
      {proposal ? (
        <p>{t('workbench.proposal', { version: String(proposal.version) })}</p>
      ) : (
        <p>{t('workbench.noProposal')}</p>
      )}
      <InstallerCrews siteId={siteId} canEdit={canEdit} />
      <InstallerReadings
        siteId={siteId}
        canEdit={canEdit}
        onChange={() => {
          setVersion((value) => value + 1);
        }}
      />
      {canEdit && proposal?.models.length ? (
        <Button
          type="button"
          disabled={busy}
          onClick={() => {
            edit();
          }}
        >
          {t('workbench.add')}
        </Button>
      ) : null}
      {status ? (
        <FormMessage tone={status === 'ok' ? 'ok' : 'error'}>{t(`workbench.${status}`)}</FormMessage>
      ) : null}
      <WithPanel
        open={draft !== null || link !== null}
        title={
          link
            ? t('workbench.linkPoint', { number: String(link.pointNo) })
            : t(draft?.id ? 'workbench.edit' : 'workbench.add')
        }
        onClose={close}
        panel={
          <>
            {' '}
            {draft ? (
              <Form onSubmit={() => run(() => saveInstallationPoint(draft))}>
                <div className="ocs-schedule-fields">
                  <TextField
                    id="point-number"
                    label={t('workbench.number')}
                    type="number"
                    min={1}
                    max={10000}
                    required
                    value={draft.pointNo || ''}
                    onChange={(event) => {
                      update({ pointNo: Number(event.currentTarget.value) });
                    }}
                  />
                  <SelectField
                    id="point-model"
                    label={t('workbench.model')}
                    value={draft.model}
                    options={(proposal?.models ?? []).map((model) => ({ value: model, label: model }))}
                    onChange={(event) => {
                      update({ model: event.currentTarget.value });
                    }}
                  />
                  {zones.length > 0 ? (
                    <SelectField
                      id="point-zone"
                      label={t('zones.zone')}
                      value={draft.zoneId ?? ''}
                      options={[
                        { value: '', label: '—' },
                        ...zones.map((zone) => ({ value: zone.id, label: zone.name })),
                      ]}
                      onChange={(event) => {
                        update({ zoneId: event.currentTarget.value || null });
                      }}
                    />
                  ) : null}
                  <TextField
                    id="point-location"
                    label={t('workbench.location')}
                    maxLength={200}
                    value={draft.location ?? ''}
                    onChange={(event) => {
                      update({ location: event.currentTarget.value || null });
                    }}
                  />
                </div>
                <div className="ocs-schedule-fields">
                  <Button type="submit" disabled={busy}>
                    {t('workbench.save')}
                  </Button>
                  <Button type="button" disabled={busy} onClick={close}>
                    {t('schedule.cancel')}
                  </Button>
                </div>
              </Form>
            ) : null}
            {link ? (
              <Form
                onSubmit={() =>
                  run(() =>
                    installDeviceAtPoint({
                      ...link,
                      ...(code.trim() ? { code: code.trim(), deviceId: null } : { code: null, deviceId }),
                      note: note.trim() || null,
                    }),
                  )
                }
              >
                <p>{t('workbench.byCode')}</p>
                <QrScanner
                  count={code ? 1 : 0}
                  onCode={(read) => {
                    setCode(read);
                    return read !== code;
                  }}
                />
                <TextField
                  id="point-code"
                  label={t('workbench.code')}
                  maxLength={500}
                  value={code}
                  onChange={(event) => {
                    setCode(event.currentTarget.value);
                  }}
                />
                <SelectField
                  id="point-device"
                  label={t('workbench.device')}
                  disabled={code.trim() !== ''}
                  value={deviceId}
                  options={[
                    { value: '', label: '—' },
                    ...devices.map((item) => ({ value: item.id, label: `${item.sn} · ${item.model}` })),
                  ]}
                  onChange={(event) => {
                    setDevice(event.currentTarget.value);
                  }}
                />
                <TextField
                  id="point-note"
                  label={t('workbench.exception')}
                  maxLength={500}
                  value={note}
                  onChange={(event) => {
                    setNote(event.currentTarget.value);
                  }}
                />
                <div className="ocs-schedule-fields">
                  <Button type="submit" disabled={busy || (!deviceId && !code.trim())}>
                    {t('workbench.save')}
                  </Button>
                  <Button type="button" disabled={busy} onClick={close}>
                    {t('schedule.cancel')}
                  </Button>
                </div>
              </Form>
            ) : null}
          </>
        }
      >
        {points.length ? (
          <DataTable
            caption={t('workbench.points')}
            rows={points}
            rowId={(point) => point.id}
            columns={[
              { key: 'number', label: t('workbench.number'), align: 'end', render: (point) => point.pointNo },
              {
                key: 'location',
                label: t('workbench.location'),
                phone: 'title',
                render: (point) => [zoneOf(point), point.location].filter(Boolean).join(' · ') || '—',
              },
              {
                key: 'state',
                label: t('workbench.state'),
                render: (point) => {
                  const state = stateOf(point);
                  return (
                    <>
                      <StatusChip tone={STATE_TONE[state]}>{t(`workbench.${state}`)}</StatusChip>
                      {point.flags.map((flag) => (
                        <div key={flag}>
                          <StatusChip tone="risk">{t(`workbench.flag.${flag}`)}</StatusChip>
                        </div>
                      ))}
                    </>
                  );
                },
              },
              { key: 'model', label: t('workbench.model'), render: (point) => point.model },
              {
                key: 'device',
                label: t('workbench.device'),
                render: (point) =>
                  point.device ? (
                    <>
                      <DeviceLink siteId={siteId} sn={point.device.sn} /> · {point.device.model}
                      <div className="ocs-muted">
                        {[point.device.ip, point.device.switchName, point.device.switchPort]
                          .filter(Boolean)
                          .join(' · ')}
                      </div>
                    </>
                  ) : (
                    '—'
                  ),
              },
              ...(canEdit
                ? [
                    {
                      key: 'edit',
                      label: t('workbench.edit'),
                      render: (point: InstallationPoint) => (
                        <div className="ocs-row">
                          <Button
                            size="sm"
                            disabled={busy}
                            onClick={() => {
                              attach(point);
                            }}
                          >
                            {t('workbench.link')}
                          </Button>
                          <Button
                            size="sm"
                            variant="quiet"
                            disabled={busy}
                            onClick={() => {
                              edit(point);
                            }}
                          >
                            {t('workbench.edit')}
                          </Button>
                          <Button
                            size="sm"
                            variant="quiet"
                            disabled={busy}
                            onClick={() => {
                              if (
                                window.confirm(
                                  t('workbench.archiveConfirm', { number: String(point.pointNo) }),
                                )
                              )
                                void run(() => archiveInstallationPoint(point));
                            }}
                          >
                            {t('workbench.archive')}
                          </Button>
                        </div>
                      ),
                    },
                  ]
                : []),
            ]}
          />
        ) : (
          <p>{t('workbench.empty')}</p>
        )}
      </WithPanel>
      <InstallationZones
        siteId={siteId}
        zones={zones}
        canEdit={canEdit}
        onChange={() => {
          setVersion((value) => value + 1);
        }}
      />
    </Card>
  );
}
