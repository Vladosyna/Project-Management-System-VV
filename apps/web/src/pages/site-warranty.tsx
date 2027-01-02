// D-107 (SOP-DEL-01 A5): whether the store is in warranty and by which terms, on its Commercial tab, with the form that
// records the terms for the client in every country or for this country. Internal; nothing here goes to the client.
import { useEffect, useState } from 'react';
import { Button, Form, FormMessage, SelectField, StatusChip, TextField, useI18n } from '@ocs/ui';
import { loadWarranty, saveWarranty, type Warranty } from '../api.ts';
import { countryName, dayLabel } from '../dates.ts';
import { FormButton } from '../form-button.tsx';

const STARTS = ['delivered', 'installed', 'accepted'] as const;
type Start = (typeof STARTS)[number];
const TONE = { no_terms: 'wait', not_started: 'wait', running: 'ok', ended: 'breach' } as const;

/** One line for a store page or a case: in warranty until a day, ended, not started or not recorded. */
export function useWarrantyText() {
  const { t, language } = useI18n();
  return (w: Warranty) =>
    t(`warranty.state.${w.state}`, { until: w.until === null ? '' : dayLabel(w.until, language) });
}

export function SiteWarranty(props: { siteId: string }) {
  const { t, language } = useI18n();
  const textOf = useWarrantyText();
  const [w, setW] = useState<Warranty | null>(null);
  const [version, setVersion] = useState(0);
  const [scope, setScope] = useState<'client' | 'country'>('client');
  const [months, setMonths] = useState('');
  const [startsAt, setStartsAt] = useState<Start>('accepted');
  const [reference, setReference] = useState('');
  const [failed, setFailed] = useState<'months' | 'forbidden' | 'conflict' | 'failed' | null>(null);
  useEffect(() => {
    let current = true;
    loadWarranty(props.siteId).then(
      (r) => {
        if (current) setW(r ?? null);
      },
      () => {
        if (current) setW(null);
      },
    );
    return () => {
      current = false;
    };
  }, [props.siteId, version]);
  if (!w) return null;
  const country = countryName(w.countryCode, language);
  const scopeText = (whole: boolean) => (whole ? t('warranty.scope.client') : country);
  const save = async (close: () => void) => {
    const n = Number(months);
    if (!Number.isInteger(n) || n < 1 || n > 240 || !reference.trim()) {
      setFailed('months');
      return;
    }
    const terms = { months: n, startsAt, reference: reference.trim() };
    const r = await saveWarranty(w.clientId, {
      countryCode: scope === 'client' ? null : w.countryCode,
      ...terms,
    }).catch(() => 'failed' as const);
    setFailed(r === 'ok' ? null : r === 'invalid' ? 'months' : r);
    if (r !== 'ok') return;
    setVersion((v) => v + 1);
    close();
  };
  return (
    <section aria-labelledby="site-warranty">
      <h3 id="site-warranty">{t('warranty.title')}</h3>
      <p>
        <StatusChip tone={TONE[w.state]}>{textOf(w)}</StatusChip>
      </p>
      {w.terms ? (
        <p className="ocs-muted">
          {t('warranty.terms', {
            months: String(w.terms.months),
            start: t(`warranty.start.${w.terms.startsAt}`),
            scope: scopeText(w.terms.wholeClient),
            reference: w.terms.reference,
          })}
        </p>
      ) : null}
      <FormButton label={t(w.terms ? 'warranty.change' : 'warranty.record')}>
        {(close) => (
          <Form onSubmit={() => save(close)}>
            <SelectField
              id="warranty-scope"
              label={t('warranty.scope')}
              value={scope}
              options={(['client', 'country'] as const).map((value) => ({
                value,
                label: scopeText(value === 'client'),
              }))}
              onChange={(e) => {
                setScope(e.currentTarget.value === 'country' ? 'country' : 'client');
              }}
            />
            <TextField
              id="warranty-months"
              label={t('warranty.months')}
              inputMode="numeric"
              value={months}
              onChange={(e) => {
                setMonths(e.currentTarget.value);
              }}
            />
            <SelectField
              id="warranty-start"
              label={t('warranty.startsAt')}
              value={startsAt}
              options={STARTS.map((value) => ({
                value,
                label: t(`warranty.start.${value}`),
              }))}
              onChange={(e) => {
                const picked = e.currentTarget.value;
                setStartsAt(STARTS.find((x) => x === picked) ?? 'accepted');
              }}
            />
            <TextField
              id="warranty-reference"
              label={t('warranty.reference')}
              value={reference}
              onChange={(e) => {
                setReference(e.currentTarget.value);
              }}
            />
            <div>
              <Button type="submit">{t('warranty.save')}</Button>
            </div>
            {failed ? <FormMessage tone="error">{t(`warranty.failed.${failed}`)}</FormMessage> : null}
          </Form>
        )}
      </FormButton>
    </section>
  );
}
