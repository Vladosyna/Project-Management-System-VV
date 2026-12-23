// The Devices list of a project (Site mockup, "Sensors"; D-69): platform status, offline since, whether it was registered in
// OCS by SN, and the gate each channel counts. Offline first; R15 is offline over 24 h. The forms open beside the list.
import { useEffect, useState } from 'react';
import { Button, DataTable, LoadFailed, SidePanel, StatusChip, useI18n } from '@ocs/ui';
import { loadSiteDevices, type SiteDevice } from '../api.ts';
import { PlatformState } from './platform-state.tsx';
import { DeviceLink } from './device-log.tsx';
import { DeviceImport } from './device-import.tsx';
import { FirmwareIssueForm, RegisterDeviceForm, SolvedIssue, VersionsForm } from './device-versions.tsx';

const rank = (d: SiteDevice) => (d.platformStatus === 'offline' ? 0 : d.platformStatus === null ? 1 : 2);

const TOOLS = ['register', 'deviceImport', 'versions', 'issue'] as const;

export function SiteDevices(props: { siteId: string; now?: Date; canArchive?: boolean }) {
  const { t } = useI18n();
  const [devices, setDevices] = useState<SiteDevice[] | 'forbidden' | 'failed' | null>(null);
  const [version, setVersion] = useState(0);
  const [tool, setTool] = useState<(typeof TOOLS)[number] | null>(null);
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
  if (devices === 'failed') return <LoadFailed onRetry={reload} />;
  const now = (props.now ?? new Date()).getTime();
  const sorted = [...devices].sort((a, b) => rank(a) - rank(b) || a.sn.localeCompare(b.sn));
  return (
    <div className="ocs-stack">
      <div className="ocs-row">
        {TOOLS.filter((x) => x !== 'versions' || devices.length > 0).map((x) => (
          <Button
            key={x}
            size="sm"
            aria-expanded={tool === x}
            onClick={() => {
              setTool(tool === x ? null : x);
            }}
          >
            {t(`${x}.title`)}
          </Button>
        ))}
      </div>
      <div className={tool ? 'ocs-split ocs-split--panel' : undefined}>
        {devices.length === 0 ? (
          <p>{t('devices.none')}</p>
        ) : (
          <DataTable
            caption={t('site.devices')}
            rows={sorted}
            rowId={(d) => d.id}
            columns={[
              {
                key: 'sn',
                label: t('devices.col.sn'),
                phone: 'title',
                sortValue: (d) => d.sn,
                render: (d) => <DeviceLink siteId={props.siteId} sn={d.sn} />,
              },
              {
                key: 'platform',
                label: t('devices.col.platform'),
                sortValue: rank,
                render: (d) => <PlatformState device={d} now={now} />,
              },
              { key: 'model', label: t('devices.col.model'), render: (d) => d.model },
              {
                key: 'gates',
                label: t('devices.col.gates'),
                render: (d) =>
                  d.channels.map((c) => `${String(c.no)}: ${c.gate ?? t('devices.unbound')}`).join(' · '),
              },
              {
                key: 'registered',
                label: t('devices.col.registered'),
                render: (d) => (d.registered ? t('devices.yes') : t('devices.platformOnly')),
              },
              {
                key: 'firmware',
                label: t('devices.col.firmware'),
                render: (d) => [d.firmware, d.algorithmVersion].filter(Boolean).join(' · '),
              },
            ]}
          />
        )}
        {tool ? (
          <SidePanel
            title={t(`${tool}.title`)}
            onClose={() => {
              setTool(null);
            }}
          >
            {tool === 'register' ? <RegisterDeviceForm siteId={props.siteId} onDone={reload} /> : null}
            {tool === 'deviceImport' ? <DeviceImport siteId={props.siteId} onDone={reload} /> : null}
            {tool === 'versions' ? (
              <VersionsForm siteId={props.siteId} devices={sorted} onDone={reload} />
            ) : null}
            {tool === 'issue' ? <FirmwareIssueForm /> : null}
          </SidePanel>
        ) : null}
      </div>
      <KnownProblems devices={sorted} {...(props.canArchive ? { onSolved: reload } : {})} />
    </div>
  );
}

/** Each known problem once, with the devices it concerns; it stood in the table once per device. */
function KnownProblems(props: { devices: readonly SiteDevice[]; onSolved?: () => void }) {
  const { t } = useI18n();
  const problems = new Map(props.devices.flatMap((d) => d.firmwareIssues).map((x) => [x.id, x]));
  if (problems.size === 0) return null;
  return (
    <section aria-label={t('devices.problems')}>
      <h3>{t('devices.problems')}</h3>
      <ul className="ocs-board__list">
        {[...problems.values()].map((x) => (
          <li key={x.id}>
            <StatusChip
              tone={x.severity === 'critical' ? 'escalated' : x.severity === 'degraded' ? 'risk' : 'wait'}
            >
              {t(`issue.severity.${x.severity}`)}
            </StatusChip>{' '}
            {x.summary}
            {x.source ? ` (${x.source})` : ''}{' '}
            <span className="ocs-muted">
              {props.devices
                .filter((d) => d.firmwareIssues.some((y) => y.id === x.id))
                .map((d) => d.sn)
                .join(', ')}
            </span>
            {props.onSolved ? <SolvedIssue issueId={x.id} onDone={props.onSolved} /> : null}
          </li>
        ))}
      </ul>
    </section>
  );
}
