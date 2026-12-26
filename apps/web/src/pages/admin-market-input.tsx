// Admin — Market Input template (MI-1, D-37; Vlad on #221): a director loads the Vionvision Market Input template v1
// into OCS once, through forms.template.create (audited, a person only). Dev and e2e databases get it from the seed.
// D-70: the two acceptance checklists (S and L) are loaded the same way.
// A second load is refused ("already loaded"); a client's adapted template comes later with its own name.
import { useState } from 'react';
import { Button, Card, FormMessage, useI18n } from '@ocs/ui';
import { loadShippedTemplate } from '../api.ts';

type Outcome = 'ok' | 'forbidden' | 'conflict' | 'failed';

export function MarketInputTemplateCard() {
  const { t } = useI18n();
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const load = async (name: Parameters<typeof loadShippedTemplate>[0]) => {
    setOutcome(null);
    try {
      setOutcome(await loadShippedTemplate(name));
    } catch {
      setOutcome('failed');
    }
  };
  return (
    <Card title={t('admin.marketInput.title')} titleId="admin-market-input">
      <p>{t('admin.marketInput.intro')}</p>
      <div className="ocs-row">
        <Button onClick={() => void load('market-input-v1')}>{t('admin.marketInput.load')}</Button>
        <Button onClick={() => void load('site-card-s')}>{t('admin.marketInput.loadCardS')}</Button>
        <Button onClick={() => void load('site-card-l')}>{t('admin.marketInput.loadCardL')}</Button>
        <Button onClick={() => void load('acceptance-s')}>{t('admin.marketInput.loadS')}</Button>
        <Button onClick={() => void load('acceptance-l')}>{t('admin.marketInput.loadL')}</Button>
        <Button onClick={() => void load('installation-checklist')}>{t('admin.marketInput.loadDay')}</Button>
      </div>
      {outcome ? (
        <FormMessage tone={outcome === 'ok' ? 'ok' : 'error'}>
          {t(`admin.marketInput.outcome.${outcome}`)}
        </FormMessage>
      ) : null}
    </Card>
  );
}
