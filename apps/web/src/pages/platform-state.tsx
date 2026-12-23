// What the device platform says about a device, on the devices and the network of a store (E4, D-69).
import { StatusChip, useI18n } from '@ocs/ui';
import type { SiteDevice } from '../api.ts';
import { momentLabel } from '../dates.ts';

const DAY = 86_400_000;

/** Online, offline and since when; offline for more than a day is escalated (R15). */
export function PlatformState({ device: d, now }: { device: SiteDevice; now: number }) {
  const { t, language } = useI18n();
  const status = d.platformStatus ?? 'unknown';
  const overDay = d.offlineSince !== null && now - Date.parse(d.offlineSince) > DAY;
  const tone = overDay ? 'escalated' : status === 'offline' ? 'breach' : status === 'online' ? 'ok' : 'wait';
  return (
    <>
      <StatusChip tone={tone}>{t(`devices.platform.${status}`)}</StatusChip>
      {d.offlineSince ? (
        <span className="ocs-muted">
          {' '}
          {t('devices.since', { at: momentLabel(d.offlineSince, language) })}
        </span>
      ) : null}
    </>
  );
}
