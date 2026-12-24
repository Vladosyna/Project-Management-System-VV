// D-89: the project managers beside the main one, on the store's Settings tab. Only a director changes them.
import { useState } from 'react';
import { Button, Form, FormMessage, SelectField, useI18n } from '@ocs/ui';
import { saveExtraPm, type SiteSummary, type StaffMember } from '../api.ts';

export function ExtraPms(props: {
  site: SiteSummary;
  staff: readonly StaffMember[];
  canAssign: boolean;
  onDone: () => void;
}) {
  const { t } = useI18n();
  const [userId, setUserId] = useState('');
  const [failed, setFailed] = useState(false);
  const beside = props.site.extraPmIds ?? [];
  const nameOf = (id: string) => props.staff.find((s) => s.id === id)?.name ?? '—';
  const save = async (person: string, on: boolean) => {
    const r = await saveExtraPm([props.site.id], person, on).catch(() => null);
    setFailed(r === null);
    if (!r) return;
    setUserId('');
    props.onDone();
  };
  if (!props.canAssign)
    return beside.length > 0 ? (
      <p>
        {t('site.extraPm')}: {beside.map(nameOf).join(', ')}
      </p>
    ) : null;
  return (
    <Form onSubmit={() => save(userId, true)}>
      <SelectField
        id="site-extra-pm"
        label={t('site.extraPm')}
        value={userId}
        options={[
          { value: '', label: t('projects.pm.choose') },
          ...props.staff
            .filter((s) => s.id !== props.site.pmId && !beside.includes(s.id))
            .map((s) => ({ value: s.id, label: s.name })),
        ]}
        onChange={(e) => {
          setUserId(e.currentTarget.value);
        }}
      />
      <p className="ocs-muted">{t('site.extraPm.hint')}</p>
      <Button type="submit" disabled={userId === ''}>
        {t('site.extraPm.add')}
      </Button>
      {beside.map((id) => (
        <p key={id} className="ocs-row">
          {nameOf(id)}
          <Button size="sm" variant="secondary" onClick={() => void save(id, false)}>
            {t('site.extraPm.remove', { name: nameOf(id) })}
          </Button>
        </p>
      ))}
      {failed ? <FormMessage tone="error">{t('site.pm.failed')}</FormMessage> : null}
    </Form>
  );
}
