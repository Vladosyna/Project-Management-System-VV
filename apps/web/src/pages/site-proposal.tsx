// Installation plan block (P1, D-43; D-60): one table of every catalogue item with a count each (empty = not needed)
// and the proposal reference. Any PM builds or edits it (D-60); saving makes the next version; the history shows each
// version's author and what changed. The quotation prices the sensors and edge devices. Staff only.
import type { MessageKey } from '@ocs/i18n';
import { Fragment, useEffect, useState } from 'react';
import { Button, Form, FormMessage, TextField, useI18n } from '@ocs/ui';
import { loadProposal, loadStaff, saveProposal, type PlanLine, type SiteProposal } from '../api.ts';
import { FormButton } from '../form-button.tsx';
import { dayLabel } from '../dates.ts';

type Outcome = Awaited<ReturnType<typeof saveProposal>> | 'failed';
const KINDS = ['sensor', 'edge', 'accessory'] as const;

export function SiteProposalBlock(props: { siteId: string }) {
  const { t, language } = useI18n();
  const [data, setData] = useState<SiteProposal | 'forbidden' | null>(null);
  const [staff, setStaff] = useState<readonly { id: string; name: string }[]>([]);
  const [version, setVersion] = useState(0);
  const [reference, setReference] = useState('');
  const [counts, setCounts] = useState<Record<string, string>>({});
  const [outcome, setOutcome] = useState<Outcome | null>(null);

  useEffect(() => {
    loadProposal(props.siteId).then(
      (p) => {
        setData(p ?? 'forbidden');
        // An edit starts from the active version.
        if (p?.active) {
          setReference(p.active.proposalRef);
          setCounts(
            Object.fromEntries(
              p.active.items.flatMap((l) => ('code' in l ? [[l.code, String(l.count)]] : [])),
            ),
          );
        }
      },
      () => {
        setData('forbidden');
      },
    );
    void loadStaff()
      .catch(() => [])
      .then(setStaff);
  }, [props.siteId, version]);

  const nameOf = (id: string) => staff.find((s) => s.id === id)?.name ?? '—';

  const save = async (close: () => void) => {
    setOutcome(null);
    const items = Object.entries(counts)
      .filter(([, c]) => c.trim() !== '' && c.trim() !== '0')
      .map(([code, c]) => ({ code, count: Number(c) }));
    try {
      const r = await saveProposal(props.siteId, { proposalRef: reference.trim(), items });
      setOutcome(r);
      if (r !== 'ok') return;
      close();
      setVersion((v) => v + 1);
    } catch {
      setOutcome('failed');
    }
  };

  if (data === null) return <p>{t('common.loading')}</p>;
  if (data === 'forbidden') return <p>{t('proposal.noAccess')}</p>;
  const { active, earlier, catalogue } = data;
  // A catalogue code reads as its label; a line saved before D-60 reads as its model.
  const label = (item: string) =>
    catalogue.some((c) => c.code === item) ? t(`catalogue.${item}` as MessageKey) : item;
  const lineLabel = (l: PlanLine) => ('code' in l ? label(l.code) : l.model);
  const changes = (c: readonly { item: string; from: number; to: number }[]) =>
    c.length === 0
      ? t('proposal.noChanges')
      : t('proposal.changes', {
          changes: c.map((x) => `${label(x.item)} ${String(x.from)} → ${String(x.to)}`).join(', '),
        });

  return (
    <>
      {active ? (
        <p>
          {t('proposal.active', {
            version: String(active.version),
            ref: active.proposalRef,
            on: dayLabel(active.savedOn, language),
            by: nameOf(active.savedBy),
            sensors: String(active.sensors),
          })}
        </p>
      ) : (
        <p>{t('proposal.none')}</p>
      )}
      {active?.items.some((l) => !('code' in l)) ? (
        <ul>
          {active.items.map((l) => (
            <li key={lineLabel(l)}>
              {lineLabel(l)} × {l.count}
            </li>
          ))}
        </ul>
      ) : null}
      <FormButton label={active ? t('proposal.revise') : t('proposal.record')}>
        {(close) => (
          <Form onSubmit={() => save(close)}>
            <TextField
              id="proposal-ref"
              label={t('proposal.ref')}
              value={reference}
              onChange={(e) => {
                setReference(e.currentTarget.value);
              }}
            />
            <table className="ocs-table">
              <thead>
                <tr>
                  <th scope="col">{t('proposal.model')}</th>
                  <th scope="col">{t('proposal.count')}</th>
                </tr>
              </thead>
              <tbody>
                {KINDS.map((kind) => (
                  <Fragment key={kind}>
                    <tr>
                      <th scope="rowgroup" colSpan={2}>
                        {t(`proposal.kind.${kind}`)}
                      </th>
                    </tr>
                    {catalogue
                      .filter((c) => c.kind === kind)
                      .map((c) => (
                        <tr key={c.code}>
                          <th scope="row">
                            <label htmlFor={`plan-${c.code}`}>{label(c.code)}</label>
                          </th>
                          <td>
                            <input
                              id={`plan-${c.code}`}
                              className="ocs-input"
                              inputMode="numeric"
                              size={5}
                              value={counts[c.code] ?? ''}
                              onChange={(e) => {
                                setCounts({ ...counts, [c.code]: e.currentTarget.value });
                              }}
                            />
                          </td>
                        </tr>
                      ))}
                  </Fragment>
                ))}
              </tbody>
            </table>
            <div>
              <Button type="submit">{t('proposal.save')}</Button>
            </div>
          </Form>
        )}
      </FormButton>
      {outcome ? (
        <FormMessage tone={outcome === 'ok' ? 'ok' : 'error'}>
          {Array.isArray(outcome)
            ? t('proposal.outcome.points', { points: outcome.map(String).join(', ') })
            : t(`proposal.outcome.${outcome}`)}
        </FormMessage>
      ) : null}
      {active ? (
        <>
          <h3>{t('proposal.earlier')}</h3>
          <ul>
            {[active, ...earlier].map((p) => (
              <li key={p.version}>
                {t('proposal.earlierLine', {
                  version: String(p.version),
                  ref: p.proposalRef,
                  on: dayLabel(p.savedOn, language),
                  by: nameOf(p.savedBy),
                })}
                {' — '}
                {changes(p.changes)}
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </>
  );
}
