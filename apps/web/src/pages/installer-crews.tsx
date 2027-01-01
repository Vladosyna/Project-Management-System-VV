// PC AC2 (D-50): the people an installer named for its job at this store, for the PM to confirm or refuse with a reason.
import { useEffect, useState } from 'react';
import { Button, FormMessage, StatusChip, TextField, useI18n } from '@ocs/ui';
import { loadSiteCrews, recordCrew, settleCrew, type SiteCrew } from '../api.ts';
import { CREW_TONE } from './cabinet-crew.tsx';
import { CrewForm } from './crew-form.tsx';

export function InstallerCrews({ siteId, canEdit }: { siteId: string; canEdit: boolean }) {
  const { t } = useI18n();
  const [crews, setCrews] = useState<readonly SiteCrew[]>([]);
  const [coming, setComing] = useState<readonly Pick<SiteCrew, 'jobId' | 'installer' | 'scheduledOn'>[]>([]);
  const [writing, setWriting] = useState<string | null>(null);
  const [invalid, setInvalid] = useState(false);
  const [reason, setReason] = useState('');
  const [failed, setFailed] = useState(false);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let active = true;
    // Undefined for a role that may not see the crews: nothing is shown then.
    loadSiteCrews(siteId).then(
      (r) => {
        if (!active) return;
        setCrews(r?.crews ?? []);
        setComing(r?.coming ?? []);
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
  const open = canEdit ? coming : [];
  if (crews.length === 0 && open.length === 0 && !failed) return null;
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
      {open.map((job) =>
        writing === job.jobId ? (
          <div key={job.jobId} className="ocs-stack">
            <CrewForm
              id="crew-of-job"
              from={crews.find((c) => c.jobId === job.jobId)?.members ?? []}
              submit={t('crew.save')}
              onSend={async (people) => {
                const saved = await recordCrew(job.jobId, people).catch(() => 'failed' as const);
                setInvalid(saved === 'invalid');
                setFailed(saved !== 'ok' && saved !== 'invalid');
                if (saved !== 'ok') return;
                setWriting(null);
                setVersion((v) => v + 1);
              }}
            />
            {invalid ? <FormMessage tone="error">{t('crew.outcome.invalid')}</FormMessage> : null}
          </div>
        ) : (
          <p key={job.jobId}>
            {job.installer} · {job.scheduledOn ?? t('cabinet.noDate')}{' '}
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setInvalid(false);
                setWriting(job.jobId);
              }}
            >
              {t('crew.write')}
            </Button>
          </p>
        ),
      )}
    </section>
  );
}
