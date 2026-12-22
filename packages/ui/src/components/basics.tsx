// Small building blocks: page header, button, card, status chip. Text always comes from the caller (i18n).
import { useEffect, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { useI18n } from '../i18n-context.tsx';

/** `eyebrow` says where the page belongs; it stands under the title and is left out when it only repeats it (D-69). */
export function PageHeader(props: { eyebrow: string; title: string; actions?: ReactNode }) {
  // The browser tab says which page it is (UX audit, item 19).
  useEffect(() => {
    document.title = `${props.title} · OCS`;
  }, [props.title]);
  const where = (props.eyebrow.startsWith('/') ? props.eyebrow.slice(1) : props.eyebrow).trim();
  return (
    <div className="ocs-page-header">
      <div>
        <h1 className="ocs-page-header__title">{props.title}</h1>
        {where && where !== props.title ? <p className="ocs-page-header__eyebrow">{where}</p> : null}
      </div>
      {props.actions ? <div className="ocs-page-header__actions">{props.actions}</div> : null}
    </div>
  );
}

/**
 * Filled only where a form is sent, or where the page asks for it: one thing to do per card (UX audit, item 9).
 */
export function Button(
  props: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' },
) {
  const {
    type = 'button',
    variant = type === 'submit' ? 'primary' : 'secondary',
    className,
    ...rest
  } = props;
  return (
    <button
      {...rest}
      type={type === 'submit' ? 'submit' : type === 'reset' ? 'reset' : 'button'}
      className={`ocs-button ocs-button--${variant}${className ? ` ${className}` : ''}`}
    />
  );
}

export function Card(props: { title?: string; titleId?: string; children: ReactNode }) {
  return (
    <section className="ocs-card" aria-labelledby={props.title ? props.titleId : undefined}>
      {props.title ? (
        <h2 className="ocs-card__title" id={props.titleId}>
          {props.title}
        </h2>
      ) : null}
      {props.children}
    </section>
  );
}

export type StatusTone = 'ok' | 'progress' | 'risk' | 'wait' | 'breach' | 'escalated';

/** A status is always a word on a tint — colour is never the only cue. */
export function StatusChip(props: { tone: StatusTone }) {
  const { t } = useI18n();
  return <span className={`ocs-chip ocs-chip--${props.tone}`}>{t(`status.${props.tone}`)}</span>;
}

/** A list that could not be loaded: says so, instead of looking empty (UX audit, 22 Dec, item 1). */
export function LoadFailed(props: { onRetry: () => void }) {
  const { t } = useI18n();
  return (
    <div className="ocs-form-message ocs-form-message--error" role="alert">
      {t('load.failed')}{' '}
      <Button variant="secondary" onClick={props.onRetry}>
        {t('load.retry')}
      </Button>
    </div>
  );
}
