// Intake tab, D-71: says that the handover is off for the store's whole market or for the client in every country
// (D-105), and lets a director or the sponsor switch it off or on with a reason. The API refuses everyone else.
import { useState } from 'react';
import { Button, Form, FormMessage, TextField, useI18n } from '@ocs/ui';
import { countryName } from '../dates.ts';
import { setHandoverNeeded, type HandoverNeeded } from '../api.ts';

export function HandoverSwitch(props: { market: HandoverNeeded; canSwitch: boolean; onDone: () => void }) {
  const { t, language } = useI18n();
  /** What is being switched: this market, or the client in every country. */
  const [scope, setScope] = useState<'country' | 'client' | null>(null);
  const [reason, setReason] = useState('');
  const [failed, setFailed] = useState(false);
  const { off } = props.market;
  const country = countryName(props.market.countryCode, language);
  const scopes = off
    ? [off.wholeClient ? ('client' as const) : ('country' as const)]
    : (['country', 'client'] as const);
  const actionOf = (s: 'country' | 'client') =>
    s === 'client'
      ? t(off ? 'intake.switch.onAll' : 'intake.switch.offAll')
      : t(off ? 'intake.switch.on' : 'intake.switch.off', { country });
  const save = async () => {
    setFailed(false);
    const { clientId, countryCode } = props.market;
    const market = { clientId, countryCode: scope === 'client' ? null : countryCode };
    const ok = await setHandoverNeeded(market, off !== null, reason.trim()).catch(() => false);
    if (ok) props.onDone();
    else setFailed(true);
  };
  return (
    <div className="ocs-stack">
      {off ? (
        <p>
          {off.wholeClient
            ? t('intake.switch.isOffAll', { since: off.since, reason: off.reason })
            : t('intake.switch.isOff', { country, since: off.since, reason: off.reason })}
        </p>
      ) : null}
      {props.canSwitch && scope === null ? (
        <div className="ocs-stack">
          {scopes.map((s) => (
            <div key={s}>
              <Button
                variant="secondary"
                onClick={() => {
                  setScope(s);
                }}
              >
                {actionOf(s)}
              </Button>
            </div>
          ))}
        </div>
      ) : null}
      {scope ? (
        <Form onSubmit={save}>
          <TextField
            id="handover-reason"
            label={t('intake.switch.reason')}
            hint={scope === 'client' ? t('intake.switch.hintAll') : t('intake.switch.hint', { country })}
            value={reason}
            onChange={(e) => {
              setReason(e.currentTarget.value);
            }}
          />
          <div>
            <Button type="submit" disabled={reason.trim() === ''}>
              {actionOf(scope)}
            </Button>
          </div>
        </Form>
      ) : null}
      {failed ? <FormMessage tone="error">{t('intake.outcome.failed')}</FormMessage> : null}
    </div>
  );
}
