// "Fill for all open stores" (D-37 decision 3): one answer that is the same everywhere goes to every open store that has
// none yet. The stores are shown first and can be unticked; a store with a different answer is named and left alone.
import { useState } from 'react';
import { Button, CheckboxGroup, FormMessage, useI18n } from '@ocs/ui';
import {
  fillTargets,
  saveMarketAnswers,
  type MarketPageField,
  type MarketPageForm,
  type MarketStore,
} from '../market-page.ts';

export function FillForAll(props: {
  stores: readonly MarketStore[];
  form: MarketPageForm;
  field: MarketPageField;
  onDone: () => void;
}) {
  const { t } = useI18n();
  const [chosen, setChosen] = useState<readonly string[] | null>(null);
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<{ filled: number; failed: number } | null>(null);
  const { empty, different } = fillTargets(props.stores, props.form, props.field);
  const fill = async () => {
    setPending(true);
    let filled = 0;
    let failed = 0;
    const answers = [{ field: props.field.key, value: props.field.answer?.value }];
    for (const target of empty.filter((x) => chosen?.includes(x.requestId))) {
      const r = await saveMarketAnswers(target.requestId, answers, { onlyEmpty: true }).catch(
        () => 'failed' as const,
      );
      if (r === 'saved') filled += 1;
      else if (r !== 'kept') failed += 1;
    }
    setResult({ filled, failed });
    setChosen(null);
    setPending(false);
    props.onDone();
  };
  return (
    <>
      {empty.length > 0 && chosen === null ? (
        <Button
          size="sm"
          onClick={() => {
            setChosen(empty.map((x) => x.requestId));
            setResult(null);
          }}
        >
          {t('market.fill.open', { count: String(empty.length) })}
        </Button>
      ) : null}
      {chosen ? (
        <div className="ocs-stack">
          <CheckboxGroup
            legend={t('market.fill.stores')}
            options={empty.map((x) => ({ id: x.requestId, label: `${x.store.name} · ${x.store.city}` }))}
            value={chosen}
            onChange={setChosen}
          />
          {different.length > 0 ? (
            <p>{t('market.fill.different', { stores: different.map((s) => s.name).join(', ') })}</p>
          ) : null}
          <div>
            <Button variant="primary" disabled={pending || chosen.length === 0} onClick={() => void fill()}>
              {t('market.fill.save', { count: String(chosen.length) })}
            </Button>{' '}
            <Button
              variant="quiet"
              onClick={() => {
                setChosen(null);
              }}
            >
              {t('mi.proposal.cancel')}
            </Button>
          </div>
        </div>
      ) : null}
      {result ? (
        <FormMessage tone={result.failed > 0 ? 'error' : 'ok'}>
          {t(result.failed > 0 ? 'market.fill.partly' : 'market.fill.done', {
            filled: String(result.filled),
            failed: String(result.failed),
          })}
        </FormMessage>
      ) : null}
    </>
  );
}
