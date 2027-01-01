// PC AC2 (D-50): the people an installer named for its job at this store, for the PM to confirm or refuse with a reason.
import { useEffect, useState } from 'react';
import { Button, FormMessage, StatusChip, TextField, useI18n } from '@ocs/ui';
import { loadSiteCrews, settleCrew, type SiteCrew } from '../api.ts';
import { CREW_TONE } from './cabinet-crew.tsx';

export function InstallerCrews({ siteId, canEdit }: { siteId: string; canEdit: boolean }) {
  const { t } = useI18n();
  const [crews, setCrews] = useState<readonly SiteCrew[]>([]);
  const [reason, setReason] = useState('');
  const [failed, setFailed] = useState(false);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let active = true;
    // Undefined for a role that may not see the crews: nothing is shown then.
    loadSiteCrews(siteId).then(
      (r) => {
        if (active) setCrews(r?.crews ?? []);
      },
      () => {
        if (active) setFailed(true);
      },
    );
    return () => {
      active = false;
    };
  }, [siteId, version]);
  const settle = async (crew: SiteCrew, input: { outcome: 'confirmed' | 'refused'; reason?: string }) => {
    setFailed((await settleCrew(crew.jobId, crew.id, input).catch(() => 'failed')) !== 'ok');
    setReason('');
    setVersion((v) => v + 1);
  };
  if (crews.length === 0 && !failed) return null;
  return (
    <section className="ocs-stack" aria-labelledby="installer-crews">
      <h3 id="installer-crews">{t('crew.staffTitle')}</h3>
      <p>{t('crew.seenByMarket')}</p>
      {failed ? <FormMessage tone="error">{t('crew.settleFailed')}</FormMessage> : null}
      {crews.map((crew) => (
        <div key={crew.id}>
          <p>
            <strong>{crew.installer}</strong> · {crew.scheduledOn ?? t('cabinet.noDate')}{' '}
            <StatusChip tone={CREW_TONE[crew.state]}>{t(`crew.state.${crew.state}`)}</StatusChip>{' '}
            {crew.reason}
          </p>
          <ul className="ocs-board__list">
            {crew.members.map((m, i) => (
              <li key={i}>
                {[
                  `${m.firstName} ${m.lastName}`,
                  m.phone,
                  m.vehicle,
                  m.passport ? t('crew.passportOf', { number: m.passport }) : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </li>
            ))}
          </ul>
          {canEdit && crew.state === 'waiting' ? (
            <>
              <Button onClick={() => void settle(crew, { outcome: 'confirmed' })}>{t('crew.confirm')}</Button>
              <TextField
                id={`crew-reason-${crew.id}`}
                label={t('readings.reason')}
                maxLength={500}
                value={reason}
                onChange={(e) => {
                  setReason(e.currentTarget.value);
                }}
              />
              <Button
                variant="secondary"
                disabled={!reason.trim()}
                onClick={() => void settle(crew, { outcome: 'refused', reason: reason.trim() })}
              >
                {t('readings.refuseSend')}
              </Button>
            </>
          ) : null}
        </div>
      ))}
    </section>
  );
}
