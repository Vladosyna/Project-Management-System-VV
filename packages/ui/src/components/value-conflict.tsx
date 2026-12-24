// One fact, several sources, different values (D-69, D-85): a person picks the valid one, the others stay on record.
import { useId, useState, type ReactNode } from 'react';
import { Button, StatusChip } from './basics.tsx';
import { SourceTag, type SourceIcon } from './work-list.tsx';

export interface ValueChoice {
  readonly value: string;
  readonly label: string;
  /** The word for "the one OCS uses now"; absent on the others. */
  readonly inUse?: string;
  readonly sources: readonly { readonly id: string; readonly kind: SourceIcon; readonly text: string }[];
}

export function ValueConflict(props: {
  title: string;
  choices: readonly ValueChoice[];
  confirmLabel: (label: string) => string;
  /** The fields a decision needs, e.g. its reason. Without `onConfirm` the values are only shown. */
  children?: ReactNode;
  disabled?: boolean;
  onConfirm?: (value: string) => void;
}) {
  const name = useId();
  const [pick, setPick] = useState(props.choices.find((c) => c.inUse)?.value ?? props.choices[0]?.value);
  const picked = props.choices.find((c) => c.value === pick);
  return (
    <fieldset className="ocs-conflict">
      <legend className="ui-heading">{props.title}</legend>
      <ul>
        {props.choices.map((c) => (
          <li key={c.value}>
            <label>
              {props.onConfirm ? (
                <input
                  type="radio"
                  name={name}
                  checked={c.value === pick}
                  onChange={() => {
                    setPick(c.value);
                  }}
                />
              ) : null}
              <span className="ocs-conflict__value ui-heading">{c.label}</span>
              {c.sources.map((s) => (
                <SourceTag key={s.id} kind={s.kind}>
                  {s.text}
                </SourceTag>
              ))}
              {c.inUse ? <StatusChip tone="wait">{c.inUse}</StatusChip> : null}
            </label>
          </li>
        ))}
      </ul>
      {props.onConfirm && picked ? (
        <div className="ocs-stack">
          {props.children}
          <div>
            <Button size="sm" disabled={props.disabled} onClick={() => props.onConfirm?.(picked.value)}>
              {props.confirmLabel(picked.label)}
            </Button>
          </div>
        </div>
      ) : null}
    </fieldset>
  );
}
