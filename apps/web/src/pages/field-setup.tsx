// D-37 decision 4, D-70: a director or the sponsor sets a checklist item up for this store or the whole market: off,
// required or optional, or on again, with a reason. The API refuses everyone else.
import { useState } from 'react';
import { Button, Form, FormMessage, SelectField, TextField, useI18n } from '@ocs/ui';
import { setUpMarketField, type FieldSetting, type MarketForm } from '../api.ts';

export function FieldSetup(props: {
  form: MarketForm;
  field: string;
  settings: readonly FieldSetting[];
  onDone: () => void;
}) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [setting, setSetting] = useState(props.settings[0]);
  const [scope, setScope] = useState<'store' | 'market'>('store');
  const [reason, setReason] = useState('');
  const [failed, setFailed] = useState(false);
  const id = `setup-${props.field}`;
  if (!open || !setting)
    return (
      <Button
        type="button"
        variant="secondary"
        onClick={() => {
          setOpen(true);
        }}
      >
        {t('mi.setup.open')}
      </Button>
    );
  const save = async () => {
    const input = { siteId: props.form.siteId, field: props.field, scope, setting, reason: reason.trim() };
    const r = await setUpMarketField(props.form.id, input).catch(() => 'failed' as const);
    setFailed(r !== 'ok');
    if (r === 'ok') {
      setOpen(false);
      setReason('');
      props.onDone();
    }
  };
  return (
    <Form onSubmit={save}>
      <SelectField
        id={`${id}-setting`}
        label={t('mi.setup.setting')}
        value={setting}
        options={props.settings.map((s) => ({ value: s, label: t(`mi.setup.${s}`) }))}
        onChange={(e) => {
          setSetting(props.settings.find((s) => s === e.currentTarget.value));
        }}
      />
      <SelectField
        id={`${id}-scope`}
        label={t('mi.setup.scope')}
        value={scope}
        options={[
          { value: 'store', label: t('mi.setup.store') },
          { value: 'market', label: t('mi.setup.market') },
        ]}
        onChange={(e) => {
          setScope(e.currentTarget.value === 'market' ? 'market' : 'store');
        }}
      />
      <TextField
        id={`${id}-reason`}
        label={t('mi.setup.reason')}
        value={reason}
        onChange={(e) => {
          setReason(e.currentTarget.value);
        }}
      />
      <Button type="submit" disabled={reason.trim() === ''}>
        {t('mi.setup.save')}
      </Button>
      {failed ? <FormMessage tone="error">{t('mi.setup.failed')}</FormMessage> : null}
    </Form>
  );
}
