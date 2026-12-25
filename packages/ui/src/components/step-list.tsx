// Two lists of the store page (visual audit of 25 Dec, step 3): the way of a store after its last gate, and its settings
// as text to read, of which one line opens to be changed.
import { useState, type ReactNode } from 'react';
import { useI18n } from '../i18n-context.tsx';
import { Button } from './basics.tsx';
import { Icon } from './icon.tsx';

export interface StepItem {
  readonly key: string;
  readonly label: string;
  /** `now`: the one step to work on; steps need not be done in order. */
  readonly state: 'done' | 'now' | 'later';
  /** The day it happened, or what it waits for. */
  readonly when: string;
  readonly note?: ReactNode;
  readonly action?: ReactNode;
}

export function StepList(props: { label: string; steps: readonly StepItem[] }) {
  const { t } = useI18n();
  return (
    <ol className="ocs-steps" aria-label={props.label}>
      {props.steps.map((s) => (
        <li
          key={s.key}
          className={`ocs-steps__item ocs-steps__item--${s.state}`}
          aria-current={s.state === 'now' ? 'step' : undefined}
        >
          <span className="ocs-steps__mark">
            {s.state === 'done' ? <Icon name="check" size={12} /> : null}
            <span className="ocs-visually-hidden">{t(`steps.${s.state}`)}</span>
          </span>
          <span className="ocs-steps__main">
            <strong>{s.label}</strong>
            {s.note ? <span className="ui-caption ocs-muted">{s.note}</span> : null}
          </span>
          <span className="ocs-steps__when ui-table">{s.when}</span>
          {s.action ? <span className="ocs-steps__action">{s.action}</span> : null}
        </li>
      ))}
    </ol>
  );
}

export interface Setting {
  readonly key: string;
  readonly label: string;
  /** What is true now, in words. */
  readonly value: ReactNode;
  /** What the setting does. */
  readonly note?: string;
  /** The form that changes it; left out, the line is only read. `close` is called once it is saved. */
  readonly edit?: ((close: () => void) => ReactNode) | undefined;
}

export function SettingList(props: { label: string; settings: readonly Setting[] }) {
  const { t } = useI18n();
  const [open, setOpen] = useState<string | null>(null);
  const close = () => {
    setOpen(null);
  };
  return (
    <ul className="ocs-settings" aria-label={props.label}>
      {props.settings.map((s) => (
        <li key={s.key} className={`ocs-settings__item${open === s.key ? ' is-open' : ''}`}>
          <span className="ui-label">{s.label}</span>
          <span className="ocs-settings__value">
            <span>{s.value}</span>
            {s.note ? <span className="ui-caption ocs-muted">{s.note}</span> : null}
          </span>
          {s.edit ? (
            <Button
              size="sm"
              variant="quiet"
              aria-expanded={open === s.key}
              aria-label={`${t(open === s.key ? 'settings.cancel' : 'settings.change')}: ${s.label}`}
              onClick={() => {
                setOpen(open === s.key ? null : s.key);
              }}
            >
              {t(open === s.key ? 'settings.cancel' : 'settings.change')}
            </Button>
          ) : null}
          {s.edit && open === s.key ? <div className="ocs-settings__edit">{s.edit(close)}</div> : null}
        </li>
      ))}
    </ul>
  );
}
