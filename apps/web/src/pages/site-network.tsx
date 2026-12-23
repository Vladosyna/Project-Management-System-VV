// Network tab (Site mockup, "Switches with offline sensors"): the project's devices grouped by switch, offline
// first, with the port, IP and how long each has been down. Switch and port come from registration or import;
// devices without a switch are listed together.
import { useEffect, useState } from 'react';
import { DataTable, FormMessage, useI18n } from '@ocs/ui';
import { loadSiteDevices, type SiteDevice } from '../api.ts';
import { PlatformState } from './platform-state.tsx';

export function SiteNetwork(props: { siteId: string; now?: Date }) {
  const { t } = useI18n();
  const [devices, setDevices] = useState<SiteDevice[] | 'forbidden' | 'failed' | null>(null);
  useEffect(() => {
    loadSiteDevices(props.siteId).then(
      (list) => {
        setDevices(list ?? 'forbidden');
      },
      () => {
        setDevices('failed');
      },
    );
  }, [props.siteId]);

  if (devices === null) return <p>{t('common.loading')}</p>;
  if (devices === 'forbidden') return <p>{t('site.tile.noAccess')}</p>;
  if (devices === 'failed') return <FormMessage tone="error">{t('devices.listFailed')}</FormMessage>;
  if (devices.length === 0) return <p>{t('devices.none')}</p>;
  const now = (props.now ?? new Date()).getTime();
  const bySwitch = new Map<string, SiteDevice[]>();
  for (const d of devices) {
    const key = d.switchName ?? '';
    bySwitch.set(key, [...(bySwitch.get(key) ?? []), d]);
  }
  const offlineOf = (list: SiteDevice[]) => list.filter((d) => d.platformStatus === 'offline').length;
  const all = [...bySwitch.entries()].sort(
    ([a, la], [b, lb]) =>
      offlineOf(lb) - offlineOf(la) || (a === '' ? 1 : b === '' ? -1 : a.localeCompare(b)),
  );
  // Vlad, 14 Nov: skip what has nothing to show — switches with every device online fold into one line.
  const groups = all.filter(([, list]) => offlineOf(list) > 0);
  const quiet = all.length - groups.length;
  return (
    <div className="ocs-stack">
      {groups.length === 0 ? <p>{t('network.allOnline')}</p> : null}
      {groups.length > 0 && quiet > 0 ? <p>{t('network.quiet', { count: String(quiet) })}</p> : null}
      {groups.map(([name, list]) => (
        <section key={name || 'none'} aria-label={name || t('network.noSwitch')}>
          <h3>
            {name || t('network.noSwitch')} ·{' '}
            {t('network.summary', { total: String(list.length), offline: String(offlineOf(list)) })}
          </h3>
          <DataTable
            caption={name || t('network.noSwitch')}
            rows={[...list].sort((a, b) =>
              (a.switchPort ?? '').localeCompare(b.switchPort ?? '', undefined, { numeric: true }),
            )}
            rowId={(d) => d.id}
            columns={[
              { key: 'port', label: t('network.col.port'), render: (d) => d.switchPort ?? '—' },
              { key: 'sn', label: t('devices.col.sn'), phone: 'title', render: (d) => d.sn },
              { key: 'ip', label: t('network.col.ip'), render: (d) => d.ip ?? '—' },
              {
                key: 'platform',
                label: t('devices.col.platform'),
                render: (d) => <PlatformState device={d} now={now} />,
              },
            ]}
          />
        </section>
      ))}
    </div>
  );
}
