// D-108: the counting points of a store that cannot be tested yet, each with the reason the client reads in the report.
import { useState } from 'react';
import { Button, Form, TextField, useI18n } from '@ocs/ui';
import type { SiteAccuracy } from '../api.ts';

export function AccuracyPointsOut(props: {
  points: SiteAccuracy['notInOperation'];
  /** Resolves to true when it is saved. */
  onSet: (place: string, reason: string | null) => Promise<boolean>;
}) {
  const { t } = useI18n();
  const [place, setPlace] = useState('');
  const [reason, setReason] = useState('');
  return (
    <details>
      <summary>{t('accuracy.out', { count: String(props.points.length) })}</summary>
      <ul>
        {props.points.map((p) => (
          <li key={p.id}>
            {p.place}: {p.reason}{' '}
            <Button size="sm" variant="quiet" onClick={() => void props.onSet(p.place, null)}>
              {t('accuracy.back')}
            </Button>
          </li>
        ))}
      </ul>
      <Form
        onSubmit={async () => {
          if (!(await props.onSet(place, reason))) return;
          setPlace('');
          setReason('');
        }}
      >
        <TextField
          id="ao-place"
          label={t('accuracy.place')}
          value={place}
          onChange={(e) => {
            setPlace(e.currentTarget.value);
          }}
        />
        <TextField
          id="ao-reason"
          label={t('accuracy.outReason')}
          value={reason}
          onChange={(e) => {
            setReason(e.currentTarget.value);
          }}
        />
        <Button type="submit">{t('accuracy.outSave')}</Button>
      </Form>
    </details>
  );
}
