// D-98: which clients approve every calibration in their own system first. Shown to a director above the list of stores
// waiting for their calibration; one tick changes what all stores of that client wait for, large sites excepted.
import { useState } from 'react';
import { FormMessage, useI18n } from '@ocs/ui';
import { saveCalibrationApproval, type ClientSummary } from '../api.ts';

export function CalibrationClients(props: { clients: readonly ClientSummary[]; onDone: () => void }) {
  const { t } = useI18n();
  const [changed, setChanged] = useState<Readonly<Record<string, boolean>>>({});
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState<boolean | null>(null);
  const isOn = (c: ClientSummary) => changed[c.id] ?? c.calibrationApproval ?? false;
  const save = async (id: string, required: boolean) => {
    setBusy(true);
    const r = await saveCalibrationApproval(id, required).catch(() => 'failed');
    setBusy(false);
    setSaved(r === 'ok');
    if (r !== 'ok') return;
    setChanged({ ...changed, [id]: required });
    props.onDone();
  };
  return (
    <details className="ocs-more">
      <summary>
        {t('calibration.clients', { count: String(props.clients.filter((c) => isOn(c)).length) })}
      </summary>
      <p className="ocs-muted">{t('calibration.clients.hint')}</p>
      {props.clients.map((c) => (
        <p key={c.id}>
          <label className="ocs-row">
            <input
              type="checkbox"
              checked={isOn(c)}
              disabled={busy}
              onChange={(e) => void save(c.id, e.currentTarget.checked)}
            />
            {c.shortCode} — {c.name}
          </label>
        </p>
      ))}
      {saved === null ? null : (
        <FormMessage tone={saved ? 'ok' : 'error'}>
          {t(saved ? 'calibration.outcome.ok' : 'calibration.outcome.failed')}
        </FormMessage>
      )}
    </details>
  );
}
