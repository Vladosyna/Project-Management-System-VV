// Small building blocks: page header, button, card, status chip. Text always comes from the caller (i18n).
import { useEffect, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { useI18n } from '../i18n-context.tsx';

/** The browser tab says which page it is (UX audit, item 19). */
export function usePageTitle(title: string) {
  useEffect(() => {
    if (title) document.title = `${title} · OCS`;
  }, [title]);
}

/**
 * `eyebrow` says where the page belongs; it stands beside the title, so the tabs below are at one height on every page, and
 * is left out when it only repeats the title (D-69). A sentence about the page goes under the tabs (`ocs-page-note`).
 */
export function PageHeader(props: { eyebrow: string; title: string; count?: number; actions?: ReactNode }) {
  usePageTitle(props.title);
  const where = (props.eyebrow.startsWith('/') ? props.eyebrow.slice(1) : props.eyebrow).trim();
  return (
    <div className="ocs-page-header">
      <div className="ocs-page-header__name">
        <h1 className="ocs-page-header__title">
          {props.title}
          {props.count === undefined ? null : <span className="ocs-page-header__count">{props.count}</span>}
        </h1>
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
  props: ButtonHTMLAttributes<HTMLButtonElement> & {
    variant?: 'primary' | 'secondary' | 'quiet' | 'danger';
    /** `sm` inside a table, a toolbar or a list row. */
    size?: 'md' | 'sm';
  },
) {
  const {
    type = 'button',
    variant = type === 'submit' ? 'primary' : 'secondary',
    size,
    className,
    ...rest
  } = props;
  return (
    <button
      {...rest}
      type={type === 'submit' ? 'submit' : type === 'reset' ? 'reset' : 'button'}
      className={`ocs-button ocs-button--${variant}${size === 'sm' ? ' ocs-button--sm' : ''}${className ? ` ${className}` : ''}`}
    />
  );
}

export function Card(props: {
  title?: string;
  titleId?: string;
  /** A short remark or a quiet button on the right of the title. */
  aside?: ReactNode;
  /** No padding: a list or a table reaches the border. */
  flush?: boolean;
  children: ReactNode;
}) {
  return (
    <section
      className={`ocs-card${props.flush ? ' ocs-card--flush' : ''}`}
      aria-labelledby={props.title ? props.titleId : undefined}
    >
      {props.title ? (
        <div className="ocs-card__head">
          <h2 className="ocs-card__title" id={props.titleId}>
            {props.title}
          </h2>
          {props.aside ? <div className="ocs-card__aside ui-caption">{props.aside}</div> : null}
        </div>
      ) : null}
      {props.children}
    </section>
  );
}

export type StatusTone = 'ok' | 'progress' | 'risk' | 'wait' | 'breach' | 'escalated';

/** A status is always a word on a tint — colour is never the only cue. The word is the tone's own unless given. */
export function StatusChip(props: { tone: StatusTone; children?: ReactNode }) {
  const { t } = useI18n();
  return (
    <span className={`ocs-chip ocs-chip--${props.tone}`}>{props.children ?? t(`status.${props.tone}`)}</span>
  );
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
