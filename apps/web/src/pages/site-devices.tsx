// The Devices list of a project (Site mockup, "Sensors"): platform status, offline since, whether it was
// registered in OCS by SN, and the gate each channel counts. Offline first; R15 is offline over 24 h.
import { useEffect, useState } from 'react';
import { FormMessage, StatusChip, useI18n } from '@ocs/ui';
import { loadSiteDevices, type SiteDevice } from '../api.ts';
import { DeviceLink } from './device-log.tsx';
import { DeviceImport } from './device-import.tsx';
import { FirmwareIssueForm, RegisterDeviceForm, SolvedIssue, VersionsForm } from './device-versions.tsx';

const DAY = 86_400_000;
const rank = (d: SiteDevice) => (d.platformStatus === 'offline' ? 0 : d.platformStatus === null ? 1 : 2);

export function SiteDevices(props: { siteId: string; now?: Date; canArchive?: boolean }) {
  const { t } = useI18n();
  const [devices, setDevices] = useState<SiteDevice[] | 'forbidden' | 'failed' | null>(null);
  const [version, setVersion] = useState(0);
  const reload = () => {
    setVersion((v) => v + 1);
  };
  useEffect(() => {
    loadSiteDevices(props.siteId).then(
      (list) => {
        setDevices(list ?? 'forbidden');
      },
      () => {
        setDevices('failed');
      },
    );
  }, [props.siteId, version]);

  if (devices === null) return <p>{t('common.loading')}</p>;
  if (devices === 'forbidden') return null;
  if (devices === 'failed') return <FormMessage tone="error">{t('devices.listFailed')}</FormMessage>;
  const now = (props.now ?? new Date()).getTime();
  const sorted = [...devices].sort((a, b) => rank(a) - rank(b) || a.sn.localeCompare(b.sn));
  return (
    <div className="ocs-stack">
      {devices.length === 0 ? <p>{t('devices.none')}</p> : null}
      {devices.length > 0 ? (
        <table className="ocs-table">
          <thead>
            <tr>
              <th scope="col">{t('devices.col.sn')}</th>
              <th scope="col">{t('devices.col.model')}</th>
              <th scope="col">{t('devices.col.platform')}</th>
              <th scope="col">{t('devices.col.offlineSince')}</th>
              <th scope="col">{t('devices.col.gates')}</th>
              <th scope="col">{t('devices.col.registered')}</th>
              <th scope="col">{t('devices.col.firmware')}</th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((d) => {
              const overDay = d.offlineSince !== null && now - Date.parse(d.offlineSince) > DAY;
              return (
                <tr key={d.id}>
                  <td>
                    <DeviceLink siteId={props.siteId} sn={d.sn} />
                  </td>
                  <td>{d.model}</td>
                  <td>
                    {t(`devices.platform.${d.platformStatus ?? 'unknown'}`)}
                    {overDay ? (
                      <>
                        {' '}
                        <StatusChip tone="escalated" />
                      </>
                    ) : null}
                  </td>
                  <td>{d.offlineSince ? d.offlineSince.slice(0, 16).replace('T', ' ') : ''}</td>
                  <td>
                    {d.channels.map((c) => `${String(c.no)}: ${c.gate ?? t('devices.unbound')}`).join(' · ')}
                  </td>
                  <td>{d.registered ? t('devices.yes') : t('devices.platformOnly')}</td>
                  <td>
                    {[d.firmware, d.algorithmVersion].filter(Boolean).join(' · ')}
                    {d.firmwareIssues.map((x) => (
                      <div key={x.id} className="ocs-board__meta">
                        <StatusChip
                          tone={
                            x.severity === 'critical'
                              ? 'escalated'
                              : x.severity === 'degraded'
                                ? 'risk'
                                : 'wait'
                          }
                        />{' '}
                        {x.summary}
                        {x.source ? ` (${x.source})` : ''}
                        {props.canArchive ? <SolvedIssue issueId={x.id} onDone={reload} /> : null}
                      </div>
                    ))}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      ) : null}
      <RegisterDeviceForm
        siteId={props.siteId}
        onDone={() => {
          setVersion((v) => v + 1);
        }}
      />
      <DeviceImport
        siteId={props.siteId}
        onDone={() => {
          setVersion((v) => v + 1);
        }}
      />
      {devices.length > 0 ? (
        <VersionsForm
          siteId={props.siteId}
          devices={sorted}
          onDone={() => {
            setVersion((v) => v + 1);
          }}
        />
      ) : null}
      <FirmwareIssueForm />
    </div>
  );
}
