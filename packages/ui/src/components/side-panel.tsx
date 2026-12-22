// The panel beside a list, the thread of comments and the box that says who will read what is written (D-69), ported from
// the design system. What the client sees is on a yellow ground with an eye; the rest has a lock and the word Internal.
import { useId, useState, type ReactNode } from 'react';
import { useI18n } from '../i18n-context.tsx';
import { Button } from './basics.tsx';
import { FormMessage, TextArea } from './forms.tsx';
import { Icon } from './icon.tsx';

export type Audience = 'internal' | 'client';

export function SidePanel(props: {
  title: string;
  meta?: ReactNode;
  onClose: () => void;
  children?: ReactNode;
  footer?: ReactNode;
}) {
  const { t } = useI18n();
  const id = useId();
  return (
    <aside className="ocs-panel" aria-labelledby={id}>
      <header className="ocs-panel__head">
        <div>
          {props.meta ? <div className="ocs-panel__meta ui-caption">{props.meta}</div> : null}
          <h2 className="ui-heading" id={id}>
            {props.title}
          </h2>
        </div>
        <button
          type="button"
          className="ocs-icon-button"
          aria-label={t('panel.close')}
          onClick={props.onClose}
        >
          <Icon name="close" />
        </button>
      </header>
      <div className="ocs-panel__body">{props.children}</div>
      {props.footer ? <footer className="ocs-panel__foot">{props.footer}</footer> : null}
    </aside>
  );
}

export interface ThreadMessage {
  readonly id: string;
  readonly who: string;
  readonly at: string;
  readonly body: string;
  readonly audience: Audience;
  readonly action?: ReactNode;
}

export function Thread(props: { label: string; messages: readonly ThreadMessage[] }) {
  const { t } = useI18n();
  return (
    <ol className="ocs-thread" aria-label={props.label}>
      {props.messages.map((m) => (
        <li key={m.id} className={`ocs-thread__item${m.audience === 'client' ? ' is-client' : ''}`}>
          <div className="ocs-thread__meta ui-caption">
            <strong>{m.who}</strong>
            <span>{m.at}</span>
            <span className="ocs-thread__seen">
              <Icon name={m.audience === 'client' ? 'eye' : 'lock'} size={14} />
              {t(`thread.${m.audience}`)}
            </span>
          </div>
          <p>{m.body}</p>
          {m.action}
        </li>
      ))}
    </ol>
  );
}

/** Internal unless a person chooses otherwise. A blocked word (a partner's name) cannot go to the client (rule 5). */
export function AudienceComposer(props: {
  client: string;
  /** False: the client cannot see this thread yet, only internal comments. */
  canShow: boolean;
  blockedWords: readonly string[];
  extra?: ReactNode;
  /** True when it was saved: the text is cleared. */
  onSend: (text: string, audience: Audience) => Promise<boolean>;
}) {
  const { t } = useI18n();
  const [chosen, setChosen] = useState<Audience>('internal');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const to = props.canShow ? chosen : 'internal';
  const lower = text.toLowerCase();
  const found = to === 'client' ? props.blockedWords.filter((w) => w && lower.includes(w.toLowerCase())) : [];
  const send = async () => {
    setBusy(true);
    const saved = await props.onSend(text.trim(), to);
    setBusy(false);
    if (!saved) return;
    setText('');
    setChosen('internal');
  };
  return (
    <div className={`ocs-composer ocs-composer--${to}`}>
      <div className="ocs-composer__to" role="group" aria-label={t('composer.who')}>
        {(props.canShow ? (['internal', 'client'] as const) : (['internal'] as const)).map((a) => (
          <button
            key={a}
            type="button"
            aria-pressed={to === a}
            className="ui-table"
            onClick={() => {
              setChosen(a);
            }}
          >
            <Icon name={a === 'client' ? 'eye' : 'lock'} size={14} />
            {t(`composer.${a}`, { client: props.client })}
          </button>
        ))}
      </div>
      {props.extra}
      <TextArea
        id="composer-text"
        label={t('composer.text')}
        value={text}
        onChange={(e) => {
          setText(e.currentTarget.value);
        }}
      />
      {found.length > 0 ? (
        <FormMessage tone="error">{t('composer.blocked', { names: found.join(', ') })}</FormMessage>
      ) : null}
      <div className="ocs-row">
        <Button
          variant="primary"
          size="sm"
          disabled={busy || text.trim() === '' || found.length > 0}
          onClick={() => void send()}
        >
          {to === 'client' ? t('composer.show', { client: props.client }) : t('composer.add')}
        </Button>
      </div>
    </div>
  );
}
