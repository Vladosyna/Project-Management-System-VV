import type { InstallationPoint, InstallationPointInput, InstallationWorkbench } from '@ocs/contracts';
import type { MessageKey } from '@ocs/i18n';
import { Link } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { Button, Card, Form, FormMessage, SelectField, TextField, useI18n } from '@ocs/ui';
import {
  archiveInstallationPoint,
  installDeviceAtPoint,
  loadInstallationPoints,
  loadInstallationSchedules,
  saveInstallationPoint,
  type SiteSummary,
} from '../api.ts';
import { InstallerCrews } from './installer-crews.tsx';
import { InstallerReadings } from './installer-readings.tsx';
import { QrScanner } from './qr-scanner.tsx';
import { SiteFiles } from './site-files.tsx';
import { SiteForms } from './site-forms.tsx';
import { InstallationZones } from './installation-zones.tsx';
import { SiteLifecycle } from './site-lifecycle.tsx';

export function SiteInstallation({ site, canSetUp }: { site: SiteSummary; canSetUp: boolean }) {
  const { t } = useI18n();
  return (
    <>
      <InstallationPoints siteId={site.id} />
      <Card title={t('site.tab.forms')} titleId="installation-market-input">
        <SiteForms siteId={site.id} canSetUp={canSetUp} />
      </Card>
      <Card title={t('workbench.acceptance')} titleId="installation-acceptance">
        <h3>{t('files.sopFolder.08')}</h3>
        <SiteFiles siteId={site.id} fixedFolder="08" />
        <h3>{t('site.tab.lifecycle')}</h3>
        <SiteLifecycle siteId={site.id} />
      </Card>
    </>
  );
}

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
  const yes = t('workbench.yes');
  return (
    <Card title={t('workbench.points')} titleId="installation-points">
      <p>
        {schedule?.date ?? '—'} · {t(`schedule.status.${schedule?.status ?? 'unscheduled'}`)} ·{' '}
        {job?.partnerLabel ?? '—'}
        {job ? ' · ' + t(`installers.status.${job.status}` as MessageKey) : ''}
      </p>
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
      {draft ? (
        <Form onSubmit={() => run(() => saveInstallationPoint(draft))}>
          <h3>{t(draft.id ? 'workbench.edit' : 'workbench.add')}</h3>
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
          <h3>{t('workbench.linkPoint', { number: String(link.pointNo) })}</h3>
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
      {points.length ? (
        <div className="ocs-table-scroll">
          <table className="ocs-table">
            <thead>
              <tr>
                {(
                  [
                    'number',
                    'model',
                    'location',
                    'device',
                    'planned',
                    'shipped',
                    'installed',
                    'online',
                    'flags',
                    'edit',
                  ] as const
                ).map((key) => (
                  <th scope="col" key={key}>
                    {t(`workbench.${key}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {points.map((point) => (
                <tr key={point.id}>
                  <th scope="row">{point.pointNo}</th>
                  <td>{point.model}</td>
                  <td>{[zoneOf(point), point.location].filter(Boolean).join(' · ') || '—'}</td>
                  <td>
                    {point.device ? (
                      <>
                        {point.device.sn} · {point.device.model}
                        <br />
                        {[point.device.ip, point.device.switchName, point.device.switchPort]
                          .filter(Boolean)
                          .join(' · ') || '—'}
                      </>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td>{yes}</td>
                  <td>{point.shipped ? yes : '—'}</td>
                  <td>{point.device ? yes : '—'}</td>
                  <td>{point.online ? yes : '—'}</td>
                  <td>{point.flags.map((flag) => t(`workbench.flag.${flag}`)).join(' · ') || '—'}</td>
                  <td>
                    {canEdit ? (
                      <>
                        <Button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            edit(point);
                          }}
                        >
                          {t('workbench.edit')}
                        </Button>
                        <Button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            attach(point);
                          }}
                        >
                          {t('workbench.link')}
                        </Button>
                        <Button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            if (
                              window.confirm(t('workbench.archiveConfirm', { number: String(point.pointNo) }))
                            )
                              void run(() => archiveInstallationPoint(point));
                          }}
                        >
                          {t('workbench.archive')}
                        </Button>
                      </>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p>{t('workbench.empty')}</p>
      )}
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
