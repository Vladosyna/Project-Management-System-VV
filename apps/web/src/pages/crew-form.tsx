// D-50, D-101: the people of a visit, for the installer in its cabinet and for the PM who writes them down.
import { useState } from 'react';
import { Button, Form, TextField, useI18n } from '@ocs/ui';
import type { CrewMember } from '../api.ts';

const NOBODY = { firstName: '', lastName: '', phone: '', vehicle: '', passport: '' };
const FIELDS = ['firstName', 'lastName', 'phone', 'vehicle', 'passport'] as const;
const MAX: Partial<Record<(typeof FIELDS)[number], number>> = { vehicle: 20, passport: 30 };

export function CrewForm(props: {
  id: string;
  from: readonly CrewMember[];
  submit: string;
  onSend: (members: CrewMember[]) => Promise<void>;
}) {
  const { t } = useI18n();
  const [members, setMembers] = useState(
    props.from.length > 0
      ? props.from.map((m) => ({ ...m, vehicle: m.vehicle ?? '', passport: m.passport ?? '' }))
      : [NOBODY],
  );
  const ready = members.every((m) => m.firstName.trim() && m.lastName.trim() && m.phone.trim());
  return (
    <Form
      onSubmit={() =>
        props.onSend(
          members.map((m) => ({
            ...m,
            vehicle: m.vehicle.trim() || null,
            passport: m.passport.trim() || null,
          })),
        )
      }
    >
      {members.map((member, i) => (
        <fieldset key={i} className="ocs-schedule-fields">
          <legend>{t('crew.person', { number: String(i + 1) })}</legend>
          {FIELDS.map((field) => (
            <TextField
              key={field}
              id={`${props.id}-${String(i)}-${field}`}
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
          {props.submit}
        </Button>
      </div>
    </Form>
  );
}
