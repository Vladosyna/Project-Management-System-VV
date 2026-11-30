// Admin — Market Input template (MI-1, D-37; Vlad on #221): a director loads the Vionvision Market Input template v1
// into OCS once, through forms.template.create (audited, a person only). Dev and e2e databases get it from the seed.
// A second load is refused ("already loaded"); a client's adapted template comes later with its own name.
import { useState } from 'react';
import { Button, Card, FormMessage, useI18n } from '@ocs/ui';
import { loadMarketInputTemplate } from '../api.ts';

type Outcome = 'ok' | 'forbidden' | 'conflict' | 'failed';

export function MarketInputTemplateCard() {
  const { t } = useI18n();
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const load = async () => {
    setOutcome(null);
    try {
      setOutcome(await loadMarketInputTemplate());
    } catch {
      setOutcome('failed');
    }
  };
  return (
    <Card title={t('admin.marketInput.title')} titleId="admin-market-input">
      <p>{t('admin.marketInput.intro')}</p>
      <Button onClick={() => void load()}>{t('admin.marketInput.load')}</Button>
      {outcome ? (
        <FormMessage tone={outcome === 'ok' ? 'ok' : 'error'}>
          {t(`admin.marketInput.outcome.${outcome}`)}
        </FormMessage>
      ) : null}
    </Card>
  );
}
