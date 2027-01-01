// PC AC2 (D-50): the installer names the people it sends to a job. It sends the whole list; a changed list is confirmed anew.
import { useEffect, useState } from 'react';
import { Card, FormMessage, StatusChip, useI18n } from '@ocs/ui';
import { loadPartnerCrew, sendCrew, type Crew, type PartnerJob } from '../api.ts';
import { CrewForm } from './crew-form.tsx';

export const CREW_TONE = { waiting: 'wait', confirmed: 'ok', refused: 'risk' } as const;
export function CabinetCrew({ job }: { job: PartnerJob }) {
  const { t } = useI18n();
  const [crew, setCrew] = useState<Crew | null>(null);
  const [outcome, setOutcome] = useState<Awaited<ReturnType<typeof sendCrew>> | 'failed' | null>(null);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let active = true;
    loadPartnerCrew(job.id).then(
      (r) => {
        if (!active || !r?.crew) return;
        setCrew(r.crew);
      },
      () => {
        if (active) setOutcome('failed');
      },
    );
    return () => {
      active = false;
    };
  }, [job.id, version]);
  return (
    <Card title={t('crew.title')} titleId="cabinet-crew">
      <p>
        {t('crew.intro')} {t('crew.seenByStore')}
      </p>
      {crew ? (
        <p>
          <StatusChip tone={CREW_TONE[crew.state]}>{t(`crew.state.${crew.state}`)}</StatusChip> {crew.reason}
        </p>
      ) : null}
      {['approved', 'scheduled'].includes(job.status) ? (
        <CrewForm
          key={crew?.id}
          id="crew"
          from={crew?.members ?? []}
          submit={t('crew.send')}
          onSend={async (people) => {
            const sent = await sendCrew(job.id, people).catch(() => 'failed' as const);
            setOutcome(sent);
            if (sent === 'ok') setVersion((v) => v + 1);
          }}
        />
      ) : null}
      {outcome ? (
        <FormMessage tone={outcome === 'ok' ? 'ok' : 'error'}>{t(`crew.outcome.${outcome}`)}</FormMessage>
      ) : null}
    </Card>
  );
}
