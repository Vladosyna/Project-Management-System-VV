// PC AC2 (D-50): the installer names the people it sends to a job. It sends the whole list; a changed list is confirmed anew.
import { useEffect, useState } from 'react';
import { Button, Card, Form, FormMessage, StatusChip, TextField, useI18n } from '@ocs/ui';
import { loadPartnerCrew, sendCrew, type Crew, type CrewMember, type PartnerJob } from '../api.ts';

export const CREW_TONE = { waiting: 'wait', confirmed: 'ok', refused: 'risk' } as const;
const NOBODY = { firstName: '', lastName: '', phone: '', vehicle: '', passport: '' };
const FIELDS = ['firstName', 'lastName', 'phone', 'vehicle', 'passport'] as const;
const MAX: Partial<Record<(typeof FIELDS)[number], number>> = { vehicle: 20, passport: 30 };

export function CabinetCrew({ job }: { job: PartnerJob }) {
  const { t } = useI18n();
  const [crew, setCrew] = useState<Crew | null>(null);
  const [members, setMembers] = useState([NOBODY]);
  const [outcome, setOutcome] = useState<Awaited<ReturnType<typeof sendCrew>> | 'failed' | null>(null);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let active = true;
    loadPartnerCrew(job.id).then(
      (r) => {
        if (!active || !r?.crew) return;
        setCrew(r.crew);
        setMembers(
          r.crew.members.map((m) => ({ ...m, vehicle: m.vehicle ?? '', passport: m.passport ?? '' })),
        );
      },
      () => {
        if (active) setOutcome('failed');
      },
    );
    return () => {
      active = false;
    };
  }, [job.id, version]);
  const ready = members.every((m) => m.firstName.trim() && m.lastName.trim() && m.phone.trim());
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
        <Form
          onSubmit={async () => {
            const people: CrewMember[] = members.map((m) => ({
              ...m,
              vehicle: m.vehicle.trim() || null,
              passport: m.passport.trim() || null,
            }));
            const sent = await sendCrew(job.id, people).catch(() => 'failed' as const);
            setOutcome(sent);
            if (sent === 'ok') setVersion((v) => v + 1);
          }}
        >
          {members.map((member, i) => (
            <fieldset key={i} className="ocs-schedule-fields">
              <legend>{t('crew.person', { number: String(i + 1) })}</legend>
              {FIELDS.map((field) => (
                <TextField
                  key={field}
                  id={`crew-${String(i)}-${field}`}
                  label={t(`crew.${field}`)}
                  maxLength={MAX[field] ?? 100}
                  value={member[field]}
                  onChange={(e) => {
                    const { value } = e.currentTarget;
                    setMembers(members.map((m, at) => (at === i ? { ...m, [field]: value } : m)));
                  }}
                />
              ))}
              {members.length > 1 ? (
                <Button
                  variant="quiet"
                  size="sm"
                  onClick={() => {
                    setMembers(members.filter((_, at) => at !== i));
                  }}
                >
                  {t('crew.remove')}
                </Button>
              ) : null}
            </fieldset>
          ))}
          <div className="ocs-schedule-fields">
            <Button
              variant="secondary"
              disabled={members.length >= 20}
              onClick={() => {
                setMembers([...members, NOBODY]);
              }}
            >
              {t('crew.add')}
            </Button>
            <Button type="submit" disabled={!ready}>
              {t('crew.send')}
            </Button>
          </div>
        </Form>
      ) : null}
      {outcome ? (
        <FormMessage tone={outcome === 'ok' ? 'ok' : 'error'}>{t(`crew.outcome.${outcome}`)}</FormMessage>
      ) : null}
    </Card>
  );
}
