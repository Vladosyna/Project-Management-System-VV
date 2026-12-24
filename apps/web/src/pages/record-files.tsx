// The files of one commercial record (D-46): the PO, invoice or DPIA itself, next to its line on the Commercial tab. A
// person's file is confirmed at once; one from an AI agent waits. Everything else about files stays on the Files tab.
import { useRef, useState } from 'react';
import { Button, FormMessage, StatusChip, useI18n } from '@ocs/ui';
import { attachFile, confirmFile, type SiteFile } from '../api.ts';
import { withBase } from '../base-path.ts';

/** SOP-DEL-02 §4–§5: commercial documents go to 01_Commercial. */
const FOLDER = '01';
type Outcome = 'ok' | 'forbidden' | 'invalid' | 'failed';

export function RecordFiles(props: {
  siteId: string;
  recordId: string;
  /** The record as a person knows it, for the button's name. */
  label: string;
  files: readonly SiteFile[];
  onDone: () => void;
}) {
  const { t } = useI18n();
  const input = useRef<HTMLInputElement>(null);
  const [outcome, setOutcome] = useState<Outcome | 'busy' | null>(null);
  const run = async (write: () => Promise<Outcome>) => {
    setOutcome('busy');
    const r = await write().catch(() => 'failed' as const);
    setOutcome(r);
    if (r === 'ok') props.onDone();
  };
  const attach = (file: File) => {
    const form = new FormData();
    form.set('file', file);
    form.set('sopFolder', FOLDER);
    form.set('ownerType', 'commercial_record');
    form.set('ownerId', props.recordId);
    return run(() => attachFile(props.siteId, form));
  };
  const name = `${t('files.attach')}: ${props.label}`;
  return (
    <>
      {props.files.length === 0 ? null : (
        <ul className="ocs-file-list">
          {props.files.map((f) => (
            <li key={f.id}>
              {f.stored || f.dingtalkUrl ? (
                <a
                  href={f.stored ? withBase(`/api/files/${f.id}/content`) : (f.dingtalkUrl ?? '')}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {f.name}
                </a>
              ) : (
                <span>{f.name}</span>
              )}
              {f.confirmed ? null : (
                <>
                  <StatusChip tone="wait">
                    {t(f.dingtalkUrl ? 'files.changedInDingtalk' : 'mi.file.toConfirm')}
                  </StatusChip>
                  <Button
                    size="sm"
                    variant="quiet"
                    aria-label={`${t('files.confirm')}: ${f.name}`}
                    onClick={() => void run(() => confirmFile(f.id))}
                  >
                    {t('files.confirm')}
                  </Button>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      <input
        ref={input}
        type="file"
        hidden
        aria-label={name}
        onChange={(e) => {
          const file = e.currentTarget.files?.[0];
          e.currentTarget.value = ''; // the same file can be chosen again after a failure
          if (file) void attach(file);
        }}
      />
      <Button
        size="sm"
        variant="quiet"
        disabled={outcome === 'busy'}
        aria-label={name}
        onClick={() => input.current?.click()}
      >
        {t('files.attach')}
      </Button>
      {outcome && outcome !== 'busy' && outcome !== 'ok' ? (
        <FormMessage tone="error">{t(`files.outcome.${outcome}`)}</FormMessage>
      ) : null}
    </>
  );
}
