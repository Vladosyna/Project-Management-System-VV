// UX audit (22 Dec), step 0: a case moves along its states and is closed on its own page (case-rules, States and
// Closing). The server says which statuses are possible now; "Waiting" also asks on whom, closing asks for the cause.
import { useState } from 'react';
import { Button, Form, FormMessage, SelectField, TextField, useI18n } from '@ocs/ui';
import type { MessageKey } from '@ocs/i18n';
import { saveCaseStep } from '../api.ts';

const WAITING_ON = ['client', 'partner', 'other_team'] as const;
const FIXES = ['release', 'configuration', 'on_site', 'client_side', 'no_change'] as const;
type Outcome = 'forbidden' | 'invalid' | 'rule' | 'conflict' | 'failed';

export function CaseStatusForm(props: {
  caseId: string;
  status: string;
  next: readonly string[];
  onSaved: () => void;
}) {
  const { t } = useI18n();
  const targets = props.status === 'resolved' ? ['closed', ...props.next] : props.next;
  const [to, setTo] = useState(targets[0] ?? '');
  const [waitingOn, setWaitingOn] = useState<string>('client');
  const [close, setClose] = useState({ rootCause: '', category: '', fixType: 'configuration' });
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  if (targets.length === 0) return null;
  const save = async () => {
    setOutcome(null);
    const r = await (
      to === 'closed'
        ? saveCaseStep(props.caseId, 'close', close)
        : saveCaseStep(props.caseId, 'status', { status: to, ...(to === 'waiting' ? { waitingOn } : {}) })
    ).catch(() => 'failed' as const);
    if (r === 'ok') props.onSaved();
    else setOutcome(r);
  };
  const text = (key: 'rootCause' | 'category') => (
    <TextField
      id={`case-${key}`}
      label={t(`cases.close.${key}`)}
      value={close[key]}
      onChange={(e) => {
        setClose({ ...close, [key]: e.currentTarget.value });
      }}
    />
  );
  return (
    <Form onSubmit={save}>
      <SelectField
        id="case-status"
        label={t('cases.moveTo')}
        value={to}
        options={targets.map((s) => ({ value: s, label: t(`cases.status.${s}` as MessageKey) }))}
        onChange={(e) => {
          setTo(e.currentTarget.value);
        }}
      />
      {to === 'waiting' ? (
        <SelectField
          id="case-waiting-on"
          label={t('cases.waitingOn')}
          value={waitingOn}
          options={WAITING_ON.map((w) => ({ value: w, label: t(`cases.waitingOn.${w}`) }))}
          onChange={(e) => {
            setWaitingOn(e.currentTarget.value);
          }}
        />
      ) : null}
      {to === 'closed' ? (
        <>
          {text('rootCause')}
          {text('category')}
          <SelectField
            id="case-fix-type"
            label={t('cases.close.fixType')}
            value={close.fixType}
            options={FIXES.map((f) => ({ value: f, label: t(`cases.fix.${f}`) }))}
            onChange={(e) => {
              setClose({ ...close, fixType: e.currentTarget.value });
            }}
          />
        </>
      ) : null}
      <Button type="submit" variant="secondary">
        {t('cases.saveStatus')}
      </Button>
      {outcome ? <FormMessage tone="error">{t(`cases.step.${outcome}`)}</FormMessage> : null}
    </Form>
  );
}
