// Comments under one question of a store's form (D-37, MI-5), between the market and Vionvision. Shared by the market's page
// and the Market input tab; both sides read every comment here, so the staff's button says who will.
import { useState } from 'react';
import { Button, FormMessage, TextArea, useI18n } from '@ocs/ui';
import type { MessageKey } from '@ocs/i18n';
import type { FieldComment } from '../api.ts';
import { Day } from '../day.tsx';

export function FieldComments(props: {
  field: { readonly key: string; readonly labelEn: string; readonly comments: readonly FieldComment[] };
  action: MessageKey;
  onAdd: (body: string) => Promise<boolean>;
}) {
  const { t } = useI18n();
  const [body, setBody] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const { key, labelEn, comments } = props.field;
  return (
    <>
      {comments.length > 0 ? (
        <ul className="ocs-file-list" aria-label={t('mi.comment.list', { field: labelEn })}>
          {comments.map((c) => (
            <li key={c.id}>
              <span>
                <strong>
                  {t(c.side === 'market' ? 'mi.comment.market' : 'mi.comment.vionvision')}
                  {c.by ? ` (${c.by})` : ''}:
                </strong>{' '}
                {c.body}
              </span>
              <span className="ocs-board__meta">
                <Day on={c.at} />
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      {body === null ? (
        <Button
          size="sm"
          variant="quiet"
          aria-label={`${t(props.action)}: ${labelEn}`}
          onClick={() => {
            setBody('');
          }}
        >
          {t(props.action)}
        </Button>
      ) : (
        <div className="ocs-stack">
          <TextArea
            id={`comment-${key}`}
            label={t(props.action)}
            value={body}
            maxLength={2000}
            onChange={(e) => {
              setBody(e.currentTarget.value);
            }}
          />
          <div>
            <Button
              size="sm"
              disabled={body.trim() === ''}
              onClick={() => {
                void props
                  .onAdd(body.trim())
                  .catch(() => false)
                  .then((ok) => {
                    setFailed(!ok);
                    if (ok) setBody(null);
                  });
              }}
            >
              {t('mi.comment.send')}
            </Button>{' '}
            <Button
              size="sm"
              variant="quiet"
              onClick={() => {
                setBody(null);
                setFailed(false);
              }}
            >
              {t('mi.proposal.cancel')}
            </Button>
          </div>
        </div>
      )}
      {failed ? <FormMessage tone="error">{t('mi.comment.failed')}</FormMessage> : null}
    </>
  );
}
