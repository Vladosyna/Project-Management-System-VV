// D-98: the engineer of the store, on its Settings tab: calibration, devices and data. Only a director changes it.
import { useState } from 'react';
import { Button, Form, FormMessage, SelectField, useI18n } from '@ocs/ui';
import { saveEngineer, type SiteSummary, type StaffMember } from '../api.ts';

export function SiteEngineer(props: {
  site: SiteSummary;
  staff: readonly StaffMember[];
  canAssign: boolean;
  onDone: () => void;
}) {
  const { t } = useI18n();
  const [chosen, setChosen] = useState(props.site.engineerId ?? '');
  const [saved, setSaved] = useState<boolean | null>(null);
  if (!props.canAssign)
    return (
      <p>
        {t('site.engineer')}:{' '}
        {props.staff.find((s) => s.id === props.site.engineerId)?.name ?? t('site.pm.none')}
      </p>
    );
  const save = async () => {
    const r = await saveEngineer([props.site.id], chosen === '' ? null : chosen, true).catch(() => null);
    setSaved(r !== null);
    if (r) props.onDone();
  };
  return (
    <Form onSubmit={save}>
      <SelectField
        id="site-engineer"
        label={t('site.engineer')}
        value={chosen}
        options={[
          { value: '', label: t('site.pm.none') },
          ...props.staff.map((s) => ({ value: s.id, label: s.name })),
        ]}
        onChange={(e) => {
          setChosen(e.currentTarget.value);
        }}
      />
      <p className="ocs-muted">{t('site.engineer.hint')}</p>
      <Button type="submit">{t('site.engineer.save')}</Button>
      {saved === null ? null : (
        <FormMessage tone={saved ? 'ok' : 'error'}>
          {t(saved ? 'site.pm.saved' : 'site.engineer.failed')}
        </FormMessage>
      )}
    </Form>
  );
}
