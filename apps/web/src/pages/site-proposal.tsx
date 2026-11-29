// Proposal block of a project's Commercial tab (P1, D-43): the store's planned devices (model × count) and the
// proposal reference, with the sensor count as in the time standard (CBox not counted, D-42). Saving again makes the
// next version; earlier versions stay listed. The client quotation draft reads the active version. Staff only.
import { useEffect, useState } from 'react';
import { Button, Form, FormMessage, TextField, useI18n } from '@ocs/ui';
import { loadProposal, saveProposal, type SiteProposal } from '../api.ts';

type Outcome = 'ok' | 'forbidden' | 'invalid' | 'failed';
interface Line {
  model: string;
  count: string;
}
const devices = (items: readonly { model: string; count: number }[]) =>
  items.map((d) => `${d.model} × ${String(d.count)}`).join(', ');

export function SiteProposalBlock(props: { siteId: string }) {
  const { t } = useI18n();
  const [data, setData] = useState<SiteProposal | 'forbidden' | null>(null);
  const [version, setVersion] = useState(0);
  const [reference, setReference] = useState('');
  const [lines, setLines] = useState<Line[]>([{ model: '', count: '' }]);
  const [outcome, setOutcome] = useState<Outcome | null>(null);

  useEffect(() => {
    loadProposal(props.siteId).then(
      (p) => {
        setData(p ?? 'forbidden');
        // A revision starts from the active version.
        if (p?.active) {
          setReference(p.active.proposalRef);
          setLines(p.active.items.map((d) => ({ model: d.model, count: String(d.count) })));
        }
      },
      () => {
        setData('forbidden');
      },
    );
  }, [props.siteId, version]);

  const save = async () => {
    setOutcome(null);
    const items = lines
      .filter((l) => l.model.trim() !== '')
      .map((l) => ({ model: l.model.trim(), count: Number(l.count) }));
    try {
      const r = await saveProposal(props.siteId, { proposalRef: reference.trim(), items });
      setOutcome(r);
      if (r === 'ok') setVersion((v) => v + 1);
    } catch {
      setOutcome('failed');
    }
  };
  const setLine = (n: number, change: Partial<Line>) => {
    setLines(lines.map((l, i) => (i === n ? { ...l, ...change } : l)));
  };

  if (data === null) return <p>{t('common.loading')}</p>;
  if (data === 'forbidden') return <p>{t('proposal.noAccess')}</p>;
  const { active, earlier } = data;
  return (
    <>
      {active ? (
        <p>
          {t('proposal.active', {
            version: String(active.version),
            ref: active.proposalRef,
            on: active.savedOn,
            sensors: String(active.sensors),
          })}
        </p>
      ) : (
        <p>{t('proposal.none')}</p>
      )}
      {active ? (
        <table className="ocs-table">
          <thead>
            <tr>
              <th scope="col">{t('proposal.model')}</th>
              <th scope="col">{t('proposal.count')}</th>
            </tr>
          </thead>
          <tbody>
            {active.items.map((d) => (
              <tr key={d.model}>
                <td>{d.model}</td>
                <td>{d.count}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
      {earlier.length > 0 ? (
        <>
          <h3>{t('proposal.earlier')}</h3>
          <ul>
            {earlier.map((p) => (
              <li key={p.version}>
                {t('proposal.earlierLine', {
                  version: String(p.version),
                  ref: p.proposalRef,
                  on: p.savedOn,
                  devices: devices(p.items),
                })}
              </li>
            ))}
          </ul>
        </>
      ) : null}
      <Form onSubmit={save}>
        <h3>{active ? t('proposal.revise') : t('proposal.record')}</h3>
        <TextField
          id="proposal-ref"
          label={t('proposal.ref')}
          value={reference}
          onChange={(e) => {
            setReference(e.currentTarget.value);
          }}
        />
        {lines.map((l, n) => (
          <div key={n}>
            <TextField
              id={`proposal-model-${String(n)}`}
              label={`${t('proposal.model')} ${String(n + 1)}`}
              value={l.model}
              onChange={(e) => {
                setLine(n, { model: e.currentTarget.value });
              }}
            />
            <TextField
              id={`proposal-count-${String(n)}`}
              label={`${t('proposal.count')} ${String(n + 1)}`}
              inputMode="numeric"
              value={l.count}
              onChange={(e) => {
                setLine(n, { count: e.currentTarget.value });
              }}
            />
          </div>
        ))}
        <div>
          <Button
            variant="secondary"
            onClick={() => {
              setLines([...lines, { model: '', count: '' }]);
            }}
          >
            {t('proposal.addLine')}
          </Button>{' '}
          <Button type="submit">{t('proposal.save')}</Button>
        </div>
      </Form>
      {outcome ? (
        <FormMessage tone={outcome === 'ok' ? 'ok' : 'error'}>{t(`proposal.outcome.${outcome}`)}</FormMessage>
      ) : null}
    </>
  );
}
