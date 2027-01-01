// E12 AC2 (Vlad, 1 Jan 2027): a director or PM lets the installer see this page in its cabinet, sees when it says something else
// by now, and takes it back. While installers have no access there is only the PDF.
import { useState } from 'react';
import { Button, FormMessage, StatusChip, useI18n } from '@ocs/ui';
import { installerWrite, type InstallerPage } from '../api.ts';
import { dayLabel } from '../dates.ts';

export function ShowToInstaller(props: { siteId: string; page: InstallerPage; onDone: () => void }) {
  const { t, language } = useI18n();
  const [failed, setFailed] = useState<'forbidden' | 'failed'>();
  const { shown, cabinetOpen } = props.page;
  if (!cabinetOpen) return <p>{t('installerPage.cabinetClosed')}</p>;
  const write = async (step: 'show' | 'withdraw') => {
    const path = `sites/${encodeURIComponent(props.siteId)}/installer-page/${step}`;
    const r = await installerWrite(path, {}).catch(() => 'failed' as const);
    setFailed(r === 'ok' ? undefined : r === 'forbidden' ? r : 'failed');
    if (r === 'ok') props.onDone();
  };
  return (
    <>
      <p>
        {shown ? (
          <StatusChip tone={shown.changed ? 'risk' : 'ok'}>
            {t(shown.changed ? 'installerPage.shownChanged' : 'installerPage.shown', {
              date: dayLabel(shown.at.slice(0, 10), language),
            })}
          </StatusChip>
        ) : (
          t('installerPage.notShown')
        )}
      </p>
      <div className="ocs-schedule-fields">
        {!shown || shown.changed ? (
          <Button onClick={() => void write('show')}>
            {t(shown ? 'installerPage.showAgain' : 'installerPage.show')}
          </Button>
        ) : null}
        {shown ? <Button onClick={() => void write('withdraw')}>{t('installerPage.withdraw')}</Button> : null}
      </div>
      {failed ? <FormMessage tone="error">{t(`installerPage.show.${failed}`)}</FormMessage> : null}
    </>
  );
}
