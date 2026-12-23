// How far a set of stores, or an amount of money, has come: up to four ordered steps in one bar (D-69). One blue, darker is
// further; never a status colour. With `legend` every value stands beside its word, so nothing depends on colour.
export interface Share {
  readonly key: string;
  readonly label: string;
  readonly value: number;
  readonly step: 'done' | 'next' | 'early' | 'none';
  /** The value as it is read, e.g. an amount with its currency. */
  readonly text: string;
}

export function ShareBar(props: {
  label: string;
  shares: readonly Share[];
  /** The largest total, to draw several bars on one scale. */
  of?: number;
  legend?: boolean;
}) {
  const total = props.shares.reduce((n, s) => n + s.value, 0);
  const scale = Math.max(props.of ?? total, total);
  const words = props.shares.map((s) => `${s.label}: ${s.text}`).join(', ');
  return (
    <div>
      <div className="ocs-share" role="img" aria-label={`${props.label}. ${words}`} title={words}>
        {props.shares
          .filter((s) => s.value > 0)
          .map((s) => (
            <span
              key={s.key}
              className={`ocs-share__part ocs-share__part--${s.step}`}
              style={{ width: `${String((s.value / scale) * 100)}%` }}
            />
          ))}
      </div>
      {props.legend ? (
        <ul className="ocs-share__legend">
          {props.shares.map((s) => (
            <li key={s.key}>
              <span className={`ocs-share__key ocs-share__part--${s.step}`} aria-hidden="true" />
              {s.label} <strong>{s.text}</strong>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
