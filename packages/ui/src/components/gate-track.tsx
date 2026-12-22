// Gates as the brand slash; in OCS the slash means a gate and nothing else (D-69, design system).
import { useI18n } from '../i18n-context.tsx';

export type GateState = 'done' | 'current' | 'risk' | 'todo';
export interface GateMark {
  readonly key: string;
  readonly name: string;
  readonly state: GateState;
  /** Date, owner: what is known about the gate, for the expanded track. */
  readonly note?: string;
}

export function GateTrack(props: { gates: readonly GateMark[]; expanded?: boolean }) {
  const { t } = useI18n();
  const passed = props.gates.filter((g) => g.state === 'done').length;
  const next = props.gates.find((g) => g.state !== 'done');
  if (props.gates.length === 0) return <span className="ocs-muted">—</span>;
  if (props.expanded)
    return (
      <ol className="ocs-gates ocs-gates--expanded">
        {props.gates.map((g) => (
          <li key={g.key} className="ocs-gates__step">
            <span className={`ocs-slash ocs-slash--${g.state}`} aria-hidden="true" />
            <span className="ui-label">{g.name}</span>
            <span className="ui-caption ocs-muted">
              {[t(`gate.${g.state}`), g.note].filter(Boolean).join(' · ')}
            </span>
          </li>
        ))}
      </ol>
    );
  return (
    <span className="ocs-gates">
      <span
        className="ocs-gates__bars"
        role="img"
        aria-label={t('gate.passed', { passed: String(passed), total: String(props.gates.length) })}
      >
        {props.gates.map((g) => (
          <span key={g.key} className={`ocs-slash ocs-slash--${g.state}`} />
        ))}
      </span>
      <span>{next ? next.name : t('gate.all')}</span>
    </span>
  );
}
