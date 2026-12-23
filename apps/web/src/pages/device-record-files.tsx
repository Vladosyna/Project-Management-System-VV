// D-76: the photos and files of one entry of a device log. Photos are shown small and open full size; several can be added at
// once, on a phone straight from the camera. They are kept in SOP-DEL-02 folder 07_Commissioning & Testing.
import { useRef, useState } from 'react';
import { Button, FormMessage, useI18n } from '@ocs/ui';
import { attachFile, type DeviceLog } from '../api.ts';
import { withBase } from '../base-path.ts';

const FOLDER = '07';
const SHOWN = ['image/jpeg', 'image/png'];

export function DeviceRecordFiles(props: {
  siteId: string;
  recordId: string;
  files: DeviceLog['records'][number]['files'];
  canAttach: boolean;
  onDone: () => void;
}) {
  const { t } = useI18n();
  const input = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<'busy' | 'forbidden' | 'invalid' | 'failed' | null>(null);
  const attach = async (files: readonly File[]) => {
    setState('busy');
    let refused: 'forbidden' | 'invalid' | 'failed' | null = null;
    for (const file of files) {
      const form = new FormData();
      form.set('file', file);
      form.set('sopFolder', FOLDER);
      form.set('ownerType', 'device_record');
      form.set('ownerId', props.recordId);
      const r = await attachFile(props.siteId, form).catch(() => 'failed' as const);
      if (r !== 'ok') refused = r;
    }
    setState(refused);
    props.onDone();
  };
  return (
    <>
      {props.files.length === 0 ? null : (
        <ul className="ocs-device-log__files">
          {props.files.map((f) => (
            <li key={f.id}>
              <a href={withBase(`/api/files/${f.id}/content`)} target="_blank" rel="noopener noreferrer">
                {SHOWN.includes(f.mimeType) ? (
                  <img src={withBase(`/api/files/${f.id}/content`)} alt={f.name} loading="lazy" />
                ) : (
                  f.name
                )}
              </a>
            </li>
          ))}
        </ul>
      )}
      {props.canAttach ? (
        <>
          <input
            ref={input}
            type="file"
            multiple
            hidden
            accept="image/jpeg,image/png,.pdf,.xlsx,.docx,.zip"
            aria-label={t('deviceLog.attach')}
            onChange={(e) => {
              const files = [...(e.currentTarget.files ?? [])];
              e.currentTarget.value = ''; // the same file can be chosen again after a failure
              if (files.length > 0) void attach(files);
            }}
          />
          <Button
            size="sm"
            variant="quiet"
            disabled={state === 'busy'}
            onClick={() => input.current?.click()}
          >
            {t('deviceLog.attach')}
          </Button>
        </>
      ) : null}
      {state && state !== 'busy' ? (
        <FormMessage tone="error">{t(`files.outcome.${state}`)}</FormMessage>
      ) : null}
    </>
  );
}
