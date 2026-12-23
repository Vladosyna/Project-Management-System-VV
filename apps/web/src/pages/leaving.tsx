// Admin → Users & roles: who is leaving and what they still own (D-34 C8, E13 AC3). A director flags the person with a
// date, a successor and a note, then moves everything in one step. Ending the account itself is the admin's (ADR-002).
import { useEffect, useState } from 'react';
import { Button, Card, Form, FormMessage, SelectField, TextArea, TextField, useI18n } from '@ocs/ui';
import {
  flagLeaver,
  loadLeavers,
  loadStaff,
  transferOwner,
  withdrawLeaver,
  type Leaver,
  type StaffMember,
} from '../api.ts';
import { dayLabel } from '../dates.ts';

const EMPTY = { userId: '', leftOn: '', successorId: '', handoverNote: '' };

export function LeavingCard() {
  const { t, language } = useI18n();
  const [people, setPeople] = useState<readonly Leaver[] | null>(null);
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [form, setForm] = useState(EMPTY);
  const [version, setVersion] = useState(0);
  const [outcome, setOutcome] = useState<'saved' | 'failed' | null>(null);
  useEffect(() => {
    // Not a director: the card is not shown.
    void loadLeavers().then(
      (l) => {
        setPeople(l ?? null);
      },
      () => {
        setPeople(null);
      },
    );
    void loadStaff().then(setStaff, () => {
      setStaff([]);
    });
  }, [version]);
  if (people === null) return null;
  const run = async (work: () => Promise<string>) => {
    const ok = (await work().catch(() => 'failed')) === 'ok';
    setOutcome(ok ? 'saved' : 'failed');
    if (ok) setVersion((v) => v + 1);
    return ok;
  };
  const name = (id: string | null) => staff.find((s) => s.id === id)?.name ?? '—';
  const options = (without: readonly string[]) => [
    { value: '', label: '—' },
    ...staff.filter((s) => !without.includes(s.id)).map((s) => ({ value: s.id, label: s.name })),
  ];
  const leaving = people.map((p) => p.userId);
  const set = (key: keyof typeof EMPTY) => (e: { currentTarget: { value: string } }) => {
    setForm({ ...form, [key]: e.currentTarget.value });
  };
  return (
    <Card title={t('leaving.title')} titleId="admin-leaving">
      <p>{t('leaving.intro')}</p>
      <ul>
        {people.map((p) => {
          const left = p.owns.actions + p.owns.sites + p.owns.cases + p.owns.workItems;
          return (
            <li key={p.userId}>
              <strong>{p.name}</strong>{' '}
              {t('leaving.line', { date: dayLabel(p.leftOn, language), successor: name(p.successorId) })}
              <div>
                {left === 0
                  ? t('leaving.nothingLeft')
                  : t('leaving.owns', {
                      actions: String(p.owns.actions),
                      sites: String(p.owns.sites),
                      cases: String(p.owns.cases),
                      workItems: String(p.owns.workItems),
                    })}
              </div>
              {p.handoverNote ? <div className="ocs-muted">{p.handoverNote}</div> : null}
              <Button
                disabled={left === 0 || p.successorId === null}
                aria-label={`${t('leaving.transfer')}: ${p.name}`}
                onClick={() => void run(() => transferOwner(p.userId))}
              >
                {t('leaving.transfer')}
              </Button>{' '}
              <Button
                variant="quiet"
                aria-label={`${t('leaving.withdraw')}: ${p.name}`}
                onClick={() => void run(() => withdrawLeaver(p.userId))}
              >
                {t('leaving.withdraw')}
              </Button>
            </li>
          );
        })}
      </ul>
      <details className="ocs-more">
        <summary>{t('leaving.flag')}</summary>
        <Form
          onSubmit={async () => {
            if (await run(() => flagLeaver(form))) setForm(EMPTY);
          }}
        >
          <SelectField
            id="leaving-who"
            label={t('leaving.who')}
            value={form.userId}
            options={options(leaving)}
            onChange={set('userId')}
          />
          <TextField
            id="leaving-date"
            type="date"
            label={t('leaving.date')}
            value={form.leftOn}
            onChange={set('leftOn')}
          />
          <SelectField
            id="leaving-successor"
            label={t('leaving.successor')}
            value={form.successorId}
            options={options([...leaving, form.userId])}
            onChange={set('successorId')}
          />
          <TextArea
            id="leaving-note"
            label={t('leaving.note')}
            value={form.handoverNote}
            onChange={set('handoverNote')}
          />
          <Button type="submit" disabled={!form.userId || !form.leftOn || !form.successorId}>
            {t('leaving.save')}
          </Button>
        </Form>
      </details>
      {outcome ? (
        <FormMessage tone={outcome === 'saved' ? 'ok' : 'error'}>{t(`leaving.${outcome}`)}</FormMessage>
      ) : null}
    </Card>
  );
}
