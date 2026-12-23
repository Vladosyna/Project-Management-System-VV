// One row of filters over a list: what is filtered stands out, one button clears all, export on the right (D-69).
import type { ReactNode } from 'react';
import { useI18n } from '../i18n-context.tsx';
import { Button } from './basics.tsx';
import { Icon } from './icon.tsx';

export interface FilterDef {
  readonly key: string;
  readonly label: string;
  readonly options: readonly { value: string; label: string }[];
  /** One value is always chosen: the list has no meaning over all of them. */
  readonly required?: boolean;
}

export function FilterBar(props: {
  filters: readonly FilterDef[];
  value: Readonly<Record<string, string>>;
  /** Only the changed keys; an empty value means "all". */
  onChange: (change: Record<string, string>) => void;
  result?: string;
  actions?: ReactNode;
}) {
  const { t } = useI18n();
  const active = props.filters.filter((f) => !f.required && props.value[f.key]);
  return (
    <div className="ocs-filters__row">
      {props.filters.map((f) => (
        <span key={f.key} className={`ocs-filter ocs-select${props.value[f.key] ? ' ocs-filter--on' : ''}`}>
          <select
            className="ui-table"
            aria-label={f.label}
            value={props.value[f.key] ?? ''}
            onChange={(e) => {
              props.onChange({ [f.key]: e.currentTarget.value });
            }}
          >
            {f.required ? null : <option value="">{t('filter.all', { label: f.label })}</option>}
            {f.options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
          <Icon name="down" size={14} />
        </span>
      ))}
      {active.length > 0 ? (
        <Button
          size="sm"
          variant="quiet"
          onClick={() => {
            props.onChange(Object.fromEntries(active.map((f) => [f.key, ''])));
          }}
        >
          {t('filter.clear')}
        </Button>
      ) : null}
      {props.result ? (
        <span className="ocs-filters__result ui-caption" role="status">
          {props.result}
        </span>
      ) : null}
      {props.actions ? <span className="ocs-filters__actions">{props.actions}</span> : null}
    </div>
  );
}
