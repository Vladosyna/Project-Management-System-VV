// D-83 (3): the cameras an installer read at the points of this store, for the PM: confirm all with one button, or refuse one
// with a reason that the installer sees. One that a rule stops stays here with that reason; the others are installed.
import { useEffect, useState } from 'react';
import { Button, FormMessage, TextField, useI18n } from '@ocs/ui';
import {
  confirmReadings,
  loadInstallerReadings,
  refuseReading,
  type ConfirmedReadings,
  type InstallerReading,
} from '../api.ts';

export function InstallerReadings(props: { siteId: string; canEdit: boolean; onChange: () => void }) {
  const { t, language } = useI18n();
  const { siteId, onChange } = props;
  const [readings, setReadings] = useState<readonly InstallerReading[]>([]);
  const [result, setResult] = useState<ConfirmedReadings | 'refused' | 'forbidden' | 'failed' | null>(null);
  const [refusing, setRefusing] = useState<{ id: string; reason: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let active = true;
    loadInstallerReadings(siteId).then(
      (r) => {
        if (active) setReadings(r?.readings ?? []);
      },
      () => {
        if (active) setResult('failed');
      },
    );
    return () => {
      active = false;
    };
  }, [siteId, version]);
  const run = async (write: () => Promise<NonNullable<typeof result>>) => {
    setBusy(true);
    setResult(await write().catch(() => 'failed' as const));
    setBusy(false);
    setRefusing(null);
    setVersion((v) => v + 1);
    onChange();
  };
  if (readings.length === 0 && result === null) return null;
  const stopped = result !== null && typeof result === 'object' ? result.refused : [];
  return (
    <section className="ocs-stack" aria-labelledby="installer-readings">
      <h3 id="installer-readings">{t('readings.title', { count: String(readings.length) })}</h3>
      <p>{t('readings.intro')}</p>
      {typeof result === 'string' ? (
        <FormMessage tone={result === 'refused' ? 'ok' : 'error'}>{t(`readings.${result}`)}</FormMessage>
      ) : null}
      {result !== null && typeof result === 'object' ? (
        <FormMessage tone={stopped.length ? 'error' : 'ok'}>
          {t(stopped.length ? 'readings.partly' : 'readings.confirmed', {
            count: String(result.confirmed),
            left: String(stopped.length),
          })}
        </FormMessage>
      ) : null}
      <ul className="ocs-board__list">
        {readings.map((r) => (
          <li key={r.id}>
            <strong>{t('cabinet.point', { number: String(r.pointNo) })}</strong>{' '}
            {[r.model, r.location, r.code, r.note].filter(Boolean).join(' · ')}{' '}
            <span className="ocs-board__meta">{new Date(r.readAt).toLocaleString(language)}</span>
            {stopped
              .filter((s) => s.readingId === r.id)
              .map((s) => (
                <FormMessage key={s.readingId} tone="error">
                  {s.message}
                </FormMessage>
              ))}
            {props.canEdit && refusing?.id !== r.id ? (
              <Button
                variant="quiet"
                size="sm"
                disabled={busy}
                onClick={() => {
                  setRefusing({ id: r.id, reason: '' });
                }}
              >
                {t('readings.refuse')}
              </Button>
            ) : null}
            {refusing?.id === r.id ? (
              <>
                <TextField
                  id="reading-reason"
                  label={t('readings.reason')}
                  maxLength={500}
                  value={refusing.reason}
                  onChange={(e) => {
                    setRefusing({ id: r.id, reason: e.currentTarget.value });
                  }}
                />
                <Button
                  variant="secondary"
                  disabled={busy || !refusing.reason.trim()}
                  onClick={() => void run(() => refuseReading(siteId, r.id, refusing.reason.trim()))}
                >
                  {t('readings.refuseSend')}
                </Button>
              </>
            ) : null}
          </li>
        ))}
      </ul>
      {props.canEdit && readings.length > 0 ? (
        <Button
          variant="primary"
          disabled={busy}
          onClick={() =>
            void run(() =>
              confirmReadings(
                siteId,
                readings.map((r) => r.id),
              ),
            )
          }
        >
          {t('readings.confirmAll', { count: String(readings.length) })}
        </Button>
      ) : null}
    </section>
  );
}
