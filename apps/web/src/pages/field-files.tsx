// The photos and files the market sent for one question (MI-5, D-46). The market adds them and takes back a wrong one until
// Vionvision confirmed it; staff open each copy and confirm it. Shared by the market's page and the Market input tab.
import { useRef, useState } from 'react';
import { Button, FormMessage, StatusChip, useI18n } from '@ocs/ui';
import type { MessageKey } from '@ocs/i18n';
import { confirmFile, type FieldFile } from '../api.ts';
import { withBase } from '../base-path.ts';
import { MARKET_FILE_TYPES, sendMarketFile, takeBackMarketFile } from '../market-page.ts';

const size = (bytes: number) =>
  bytes < 1024 * 1024
    ? `${String(Math.max(1, Math.round(bytes / 1024)))} KB`
    : `${(bytes / 1024 / 1024).toFixed(1)} MB`;

function FileList(props: {
  files: readonly FieldFile[];
  open?: boolean;
  action: MessageKey;
  waiting: MessageKey;
  onAction: (id: string) => Promise<void>;
}) {
  const { t } = useI18n();
  if (props.files.length === 0) return null;
  return (
    <ul className="ocs-file-list">
      {props.files.map((f) => (
        <li key={f.id}>
          {props.open ? (
            <a href={withBase(`/api/files/${f.id}/content`)} target="_blank" rel="noopener noreferrer">
              {f.name}
            </a>
          ) : (
            <span>{f.name}</span>
          )}
          <span className="ocs-board__meta">{size(f.sizeBytes)}</span>
          <StatusChip tone={f.confirmed ? 'ok' : 'wait'}>
            {t(f.confirmed ? 'mi.file.confirmed' : props.waiting)}
          </StatusChip>
          {f.confirmed ? null : (
            <Button
              size="sm"
              variant="quiet"
              aria-label={`${t(props.action)}: ${f.name}`}
              onClick={() => void props.onAction(f.id)}
            >
              {t(props.action)}
            </Button>
          )}
        </li>
      ))}
    </ul>
  );
}

export function StaffFieldFiles(props: { files: readonly FieldFile[]; onDone: () => void }) {
  const { t } = useI18n();
  const [failed, setFailed] = useState(false);
  return (
    <>
      <FileList
        files={props.files}
        open
        action="files.confirm"
        waiting="mi.file.toConfirm"
        onAction={async (id) => {
          const r = await confirmFile(id).catch(() => 'failed' as const);
          setFailed(r !== 'ok');
          if (r === 'ok') props.onDone();
        }}
      />
      {failed ? <FormMessage tone="error">{t('mi.file.confirmFailed')}</FormMessage> : null}
    </>
  );
}

export function MarketFieldFiles(props: {
  requestId: string;
  field: { readonly key: string; readonly labelEn: string; readonly files: readonly FieldFile[] };
  /** False while the server takes no files: what was sent stays visible, nothing can be added. */
  canAdd: boolean;
  onDone: () => void;
  onSignedOut: () => void;
}) {
  const { t } = useI18n();
  const input = useRef<HTMLInputElement>(null);
  const [sending, setSending] = useState<{ done: number; all: number } | null>(null);
  const [problems, setProblems] = useState<readonly string[]>([]);

  const add = async (files: readonly File[]) => {
    const failed: string[] = [];
    for (const [done, file] of files.entries()) {
      setSending({ done: done + 1, all: files.length });
      const r = await sendMarketFile(props.requestId, props.field.key, file).catch(() => 'failed' as const);
      if (r === 'signed_out') {
        props.onSignedOut();
        return;
      }
      if (r !== 'ok') failed.push(`${file.name}: ${t(`market.file.${r}`)}`);
    }
    setSending(null);
    setProblems(failed);
    props.onDone();
  };
  return (
    <>
      <FileList
        files={props.field.files}
        action="market.file.takeBack"
        waiting="market.file.sent"
        onAction={async (id) => {
          const r = await takeBackMarketFile(props.requestId, id).catch(() => 'failed' as const);
          if (r === 'signed_out') props.onSignedOut();
          else setProblems(r === 'ok' ? [] : [t('market.file.notTakenBack')]);
          props.onDone();
        }}
      />
      {props.canAdd ? (
        <div>
          <input
            ref={input}
            type="file"
            multiple
            hidden
            accept={MARKET_FILE_TYPES}
            aria-label={`${t('market.file.add')}: ${props.field.labelEn}`}
            onChange={(e) => {
              const files = [...(e.currentTarget.files ?? [])];
              e.currentTarget.value = ''; // the same file can be chosen again after a failure
              if (files.length > 0) void add(files);
            }}
          />
          <Button
            size="sm"
            disabled={sending !== null}
            aria-label={`${t('market.file.add')}: ${props.field.labelEn}`}
            onClick={() => input.current?.click()}
          >
            {sending
              ? t('market.file.sending', { done: String(sending.done), all: String(sending.all) })
              : t('market.file.add')}
          </Button>
        </div>
      ) : null}
      {problems.map((p) => (
        <FormMessage key={p} tone="error">
          {p}
        </FormMessage>
      ))}
    </>
  );
}
