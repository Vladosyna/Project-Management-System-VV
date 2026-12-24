// The planned installation date of a store: never before its site card is complete (SOP-DEL-04 §1).
import { useState } from 'react';
import { Button, Form, TextField, useI18n } from '@ocs/ui';

export function PlanDateForm(props: { cardMissing: boolean; onSave: (date: string) => Promise<unknown> }) {
  const { t } = useI18n();
  const [date, setDate] = useState('');
  return (
    <Form onSubmit={() => props.onSave(date)}>
      <TextField
        id="lifecycle-install"
        type="date"
        label={t('lifecycle.planned')}
        {...(props.cardMissing ? { hint: t('lifecycle.cardFirst') } : {})}
        value={date}
        onChange={(e) => {
          setDate(e.currentTarget.value);
        }}
      />
      <div>
        <Button type="submit" disabled={date === '' || props.cardMissing}>
          {t('lifecycle.planSave')}
        </Button>
      </div>
    </Form>
  );
}
