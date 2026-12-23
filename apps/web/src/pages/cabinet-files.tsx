// PC AC4 (D-46): the installer sends photos and papers of the visit, several at once, and sees which are confirmed. One that is
// not confirmed yet can be taken back. The server reads the type itself and scans for viruses.
import { useEffect, useState } from 'react';
import { Button, Card, FormMessage, StatusChip, useI18n } from '@ocs/ui';
import {
  loadPartnerFiles,
  sendVisitFile,
  takeBackVisitFile,
  type PartnerFiles,
  type PartnerJob,
  type VisitFileOutcome,
} from '../api.ts';

export function CabinetFiles({ job }: { job: PartnerJob }) {
  const { t } = useI18n();
  const [list, setList] = useState<PartnerFiles | null>(null);
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<readonly { name: string; why: VisitFileOutcome }[]>([]);
  const [failed, setFailed] = useState(false);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let active = true;
    loadPartnerFiles(job.id).then(
      (r) => {
        if (active && r) setList(r);
      },
      () => {
        if (active) setFailed(true);
      },
    );
    return () => {
      active = false;
    };
  }, [job.id, version]);
  const send = async (files: readonly File[]) => {
    setBusy(true);
    setFailed(false);
    const problems: { name: string; why: VisitFileOutcome }[] = [];
    // One after another: a phone on a weak network keeps what was already sent.
    for (const file of files) {
      const why = await sendVisitFile(job.id, file).catch(() => 'failed' as const);
      if (why !== 'ok') problems.push({ name: file.name, why });
      setVersion((v) => v + 1);
    }
    setRefused(problems);
    setBusy(false);
  };
  const takeBack = async (fileId: string) => {
    setFailed((await takeBackVisitFile(job.id, fileId).catch(() => 'failed')) !== 'ok');
    setVersion((v) => v + 1);
  };
  return (
    <Card title={t('visit.title')} titleId="cabinet-files">
      <p>{t(list && !list.open ? 'visit.off' : 'visit.intro')}</p>
      {list?.open ? (
        <label className="ocs-field">
          <span className="ocs-field__label">{t('visit.choose')}</span>
          <input
            type="file"
            multiple
            accept="image/*,application/pdf"
            disabled={busy}
            onChange={(e) => {
              const files = [...(e.currentTarget.files ?? [])];
              e.currentTarget.value = ''; // the same file can be chosen again
              if (files.length > 0) void send(files);
            }}
          />
        </label>
      ) : null}
      {busy ? <p role="status">{t('visit.sending')}</p> : null}
      {failed ? <FormMessage tone="error">{t('visit.outcome.failed')}</FormMessage> : null}
      {refused.map(({ name, why }) => (
        <FormMessage key={name} tone="error">
          {`${name}: ${t(`visit.outcome.${why}`)}`}
        </FormMessage>
      ))}
      <ul className="ocs-board__list">
        {list?.files.map((f) => (
          <li key={f.id}>
            {f.name}{' '}
            <StatusChip tone={f.confirmed ? 'ok' : 'wait'}>
              {t(f.confirmed ? 'crew.state.confirmed' : 'crew.state.waiting')}
            </StatusChip>
            {f.confirmed ? null : (
              <Button
                variant="quiet"
                size="sm"
                disabled={busy}
                aria-label={t('visit.takeBackOne', { name: f.name })}
                onClick={() => void takeBack(f.id)}
              >
                {t('visit.takeBack')}
              </Button>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}
