// The settings of a store as a list to read (visual audit of 25 Dec, step 3): what is true now, and one line at a time
// opens to be changed. Only a director names people; the API refuses what a role may not do.
import { SettingList, useI18n } from '@ocs/ui';
import type { SiteSummary, StaffMember } from '../api.ts';
import { AssignPm } from './assign-pm.tsx';
import { DeviceAlerts } from './device-alerts.tsx';
import { ExtraPms } from './extra-pms.tsx';
import { SiteEngineer } from './site-engineer.tsx';
import { SiteStandard } from './site-standard.tsx';
import { SiteStatus } from './site-status.tsx';

export function SiteSettings(props: {
  site: SiteSummary;
  staff: readonly StaffMember[];
  isDirector: boolean;
  onDone: () => void;
}) {
  const { t } = useI18n();
  const { site, staff, isDirector } = props;
  const none = t('site.settings.none');
  const nameOf = (id: string | null | undefined) => staff.find((s) => s.id === id)?.name;
  const status = site.status ?? 'open';
  const saved = (close: () => void) => () => {
    close();
    props.onDone();
  };
  return (
    <SettingList
      label={t('site.tab.settings')}
      settings={[
        {
          key: 'pm',
          label: t('site.pm'),
          value: nameOf(site.pmId) ?? none,
          edit: isDirector
            ? (close) => <AssignPm site={site} staff={staff} onDone={saved(close)} />
            : undefined,
        },
        {
          key: 'extra',
          label: t('site.extraPm'),
          value: (site.extraPmIds ?? []).flatMap((id) => nameOf(id) ?? []).join(', ') || none,
          note: t('site.extraPm.hint'),
          edit: isDirector
            ? (close) => <ExtraPms site={site} staff={staff} onDone={saved(close)} />
            : undefined,
        },
        {
          key: 'engineer',
          label: t('site.engineer'),
          value: nameOf(site.engineerId) ?? none,
          note: t('site.engineer.hint'),
          edit: isDirector
            ? (close) => <SiteEngineer site={site} staff={staff} onDone={saved(close)} />
            : undefined,
        },
        {
          key: 'status',
          label: t('site.status'),
          value: [t(`site.status.${status}`), status === 'open' ? null : site.statusReason]
            .filter(Boolean)
            .join(': '),
          note: t('site.status.note'),
          edit: (close) => <SiteStatus site={site} onDone={saved(close)} />,
        },
        {
          key: 'standard',
          label: t('newStore.standard'),
          value: t(`newStore.standard.${site.standard}`),
          edit: (close) => <SiteStandard site={site} onDone={saved(close)} />,
        },
        {
          key: 'mall',
          label: t('devices.mall'),
          value: site.platformRef ?? t('site.tile.notLinked'),
          note: `${t('devices.alerts')}: ${t(site.deviceAlertsEnabled ? 'site.tile.on' : 'site.tile.off')}`,
          edit: (close) => <DeviceAlerts site={site} onDone={saved(close)} />,
        },
      ]}
    />
  );
}
