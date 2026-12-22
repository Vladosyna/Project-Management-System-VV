// Vlad (22 Dec): the store's project manager, chosen from staff on the Settings tab. Only a director may change it;
// others see the name.
import { useState } from 'react';
import { Button, Form, FormMessage, SelectField, useI18n } from '@ocs/ui';
import { savePm, type SiteSummary, type StaffMember } from '../api.ts';

export function AssignPm(props: {
  site: SiteSummary;
  staff: readonly StaffMember[];
  canAssign: boolean;
  onDone: () => void;
}) {
  const { t } = useI18n();
  const [pmId, setPmId] = useState(props.site.pmId ?? '');
  const [outcome, setOutcome] = useState<'saved' | 'forbidden' | 'failed' | null>(null);
  const submit = async () => {
    setOutcome(null);
    try {
      const r = await savePm(props.site.id, pmId === '' ? null : pmId);
      setOutcome(r === 'ok' ? 'saved' : r === 'forbidden' ? 'forbidden' : 'failed');
      if (r === 'ok') props.onDone();
    } catch {
      setOutcome('failed');
    }
  };
  if (!props.canAssign) {
    const name = props.staff.find((s) => s.id === props.site.pmId)?.name;
    return (
      <p>
        {t('site.pm')}: {name ?? t('site.pm.none')}
      </p>
    );
  }
  return (
    <Form onSubmit={submit}>
      <SelectField
        id="site-pm"
        label={t('site.pm')}
        value={pmId}
        options={[
          { value: '', label: t('site.pm.none') },
          ...props.staff.map((s) => ({ value: s.id, label: s.name })),
        ]}
        onChange={(e) => {
          setPmId(e.currentTarget.value);
        }}
      />
      <Button type="submit">{t('site.pm.save')}</Button>
      {outcome === 'saved' ? <FormMessage tone="ok">{t('site.pm.saved')}</FormMessage> : null}
      {outcome === 'forbidden' ? <FormMessage tone="error">{t('site.pm.forbidden')}</FormMessage> : null}
      {outcome === 'failed' ? <FormMessage tone="error">{t('site.pm.failed')}</FormMessage> : null}
    </Form>
  );
}
