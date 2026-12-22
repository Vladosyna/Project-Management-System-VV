// Intake tab, D-71: says that the handover is off for the store's whole market, and lets a director or the sponsor switch
// it off or on with a reason. The API refuses everyone else.
import { useState } from 'react';
import { Button, Form, FormMessage, TextField, useI18n } from '@ocs/ui';
import { countryName } from '../dates.ts';
import { setHandoverNeeded, type HandoverNeeded } from '../api.ts';

export function HandoverSwitch(props: { market: HandoverNeeded; canSwitch: boolean; onDone: () => void }) {
  const { t, language } = useI18n();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [failed, setFailed] = useState(false);
  const { off } = props.market;
  const country = countryName(props.market.countryCode, language);
  const action = t(off ? 'intake.switch.on' : 'intake.switch.off', { country });
  const save = async () => {
    setFailed(false);
    const ok = await setHandoverNeeded(props.market, off !== null, reason.trim()).catch(() => false);
    if (ok) props.onDone();
    else setFailed(true);
  };
  return (
    <div className="ocs-stack">
      {off ? <p>{t('intake.switch.isOff', { country, since: off.since, reason: off.reason })}</p> : null}
      {props.canSwitch && !open ? (
        <div>
          <Button
            variant="secondary"
            onClick={() => {
              setOpen(true);
            }}
          >
            {action}
          </Button>
        </div>
      ) : null}
      {open ? (
        <Form onSubmit={save}>
          <TextField
            id="handover-reason"
            label={t('intake.switch.reason')}
            hint={t('intake.switch.hint', { country })}
            value={reason}
            onChange={(e) => {
              setReason(e.currentTarget.value);
            }}
          />
          <div>
            <Button type="submit" disabled={reason.trim() === ''}>
              {action}
            </Button>
          </div>
        </Form>
      ) : null}
      {failed ? <FormMessage tone="error">{t('intake.outcome.failed')}</FormMessage> : null}
    </div>
  );
}
