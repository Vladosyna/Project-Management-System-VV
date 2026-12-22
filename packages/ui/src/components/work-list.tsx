// The list a person works from (D-69): state, what to do, where, by when, and the button that does it. Ported from the
// design system. SourceTag says where a value or a task came from.
import type { ReactNode } from 'react';
import type { StatusTone } from './basics.tsx';
import { StatusChip } from './basics.tsx';
import { Icon, type IconName } from './icon.tsx';

export type SourceIcon = 'mail' | 'chat' | 'meeting' | 'file' | 'person';

export function SourceTag(props: { kind: SourceIcon; children: ReactNode }) {
  const icon: IconName = props.kind === 'person' ? 'check' : props.kind;
  return (
    <span className="ocs-source ui-caption">
      <Icon name={icon} size={14} />
      {props.children}
    </span>
  );
}

export interface WorkRow {
  readonly key: string;
  readonly tone: StatusTone;
  /** The word on the chip. */
  readonly state: string;
  /** Plain text, or a link of the app's router. */
  readonly title: ReactNode;
  /** Store, owner, source: short pieces under the title. */
  readonly meta: readonly ReactNode[];
  readonly due: string;
  readonly action?: ReactNode;
}

export function WorkList(props: { label: string; rows: readonly WorkRow[] }) {
  return (
    <ul className="ocs-work" aria-label={props.label}>
      {props.rows.map((r) => (
        <li key={r.key} className="ocs-work__item">
          <div className="ocs-work__state">
            <StatusChip tone={r.tone}>{r.state}</StatusChip>
          </div>
          <div className="ocs-work__main">
            <span className="ocs-work__title">{r.title}</span>
            <span className="ocs-work__meta ui-caption">
              {r.meta.map((m, i) => (
                <span key={i}>{m}</span>
              ))}
            </span>
          </div>
          <span className="ocs-work__due ui-table">{r.due}</span>
          <div className="ocs-work__actions">{r.action}</div>
        </li>
      ))}
    </ul>
  );
}

/** Up to four figures on top of Today; a click filters the list or opens the screen behind the figure. */
export function Counters(props: {
  label: string;
  items: readonly {
    readonly key: string;
    readonly count: number;
    readonly text: string;
    readonly bad?: boolean;
    readonly pressed?: boolean;
    readonly onClick: () => void;
  }[];
}) {
  return (
    <div className="ocs-counters" role="group" aria-label={props.label}>
      {props.items.map((c) => (
        <button key={c.key} type="button" aria-pressed={c.pressed} onClick={c.onClick}>
          <span className={`ui-metric${c.bad && c.count > 0 ? ' is-bad' : ''}`}>{c.count}</span>
          <span className="ui-table">{c.text}</span>
        </button>
      ))}
    </div>
  );
}
