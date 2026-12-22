// D-25: a store's standard, S or L, on its Settings section; it decides the folder, the steps and the readiness times.
import { useState } from 'react';
import { Button, Form, FormMessage, SelectField, useI18n } from '@ocs/ui';
import { installerWrite, type SiteSummary } from '../api.ts';

export function SiteStandard(props: { site: SiteSummary; onDone: () => void }) {
  const { t } = useI18n();
  const [standard, setStandard] = useState<string>(props.site.standard);
  const [outcome, setOutcome] = useState<'saved' | 'forbidden' | 'failed' | null>(null);
  const save = async () => {
    const r = await installerWrite(`sites/${encodeURIComponent(props.site.id)}/standard`, { standard }).catch(
      () => 'failed' as const,
    );
    setOutcome(r === 'ok' ? 'saved' : r === 'forbidden' ? 'forbidden' : 'failed');
    if (r === 'ok') props.onDone();
  };
  return (
    <Form onSubmit={save}>
      <SelectField
        id="site-standard"
        label={t('newStore.standard')}
        value={standard}
        options={(['S', 'L'] as const).map((s) => ({ value: s, label: t(`newStore.standard.${s}`) }))}
        onChange={(e) => {
          setStandard(e.currentTarget.value);
        }}
      />
      <Button type="submit" variant="secondary" disabled={standard === props.site.standard}>
        {t('newStore.saveStandard')}
      </Button>
      {outcome ? (
        <FormMessage tone={outcome === 'saved' ? 'ok' : 'error'}>{t(`newStore.${outcome}`)}</FormMessage>
      ) : null}
    </Form>
  );
}
