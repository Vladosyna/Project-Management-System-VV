// Technical tab → Devices: import a device list (E4 AC2). Paste it from Excel or open a CSV file, see what each row would
// do, then import. Nothing is written before the preview is shown.
import { useState } from 'react';
import { Button, DataTable, Form, FormMessage, StatusChip, TextArea, TextField, useI18n } from '@ocs/ui';
import { checkDeviceList, importDeviceList, type ImportedRow } from '../api.ts';
import { readDeviceList } from '../device-list.ts';

const TONE = { new: 'progress', changed: 'risk', unchanged: 'ok', refused: 'breach' } as const;

export function DeviceImport(props: { siteId: string; onDone: () => void }) {
  const { t } = useI18n();
  const [text, setText] = useState('');
  const [source, setSource] = useState('');
  const [plan, setPlan] = useState<readonly ImportedRow[] | null>(null);
  const [outcome, setOutcome] = useState<'ok' | 'forbidden' | 'invalid' | 'failed' | null>(null);
  const list = readDeviceList(text);
  const edit = (value: string) => {
    setText(value);
    setPlan(null);
    setOutcome(null);
  };
  const check = async () => {
    const r = await checkDeviceList(props.siteId, list.rows).catch(() => 'failed' as const);
    if (typeof r === 'string') setOutcome(r);
    else setPlan(r);
  };
  const save = async () => {
    const r = await importDeviceList(props.siteId, list.rows, source).catch(() => 'failed' as const);
    setOutcome(r);
    if (r !== 'ok') return;
    setPlan(null);
    setText('');
    props.onDone();
  };
  const useful = plan?.some((p) => p.outcome === 'new' || p.outcome === 'changed') ?? false;
  return (
    <details>
      <summary>{t('deviceImport.title')}</summary>
      <Form onSubmit={plan ? save : check}>
        <p>{t('deviceImport.intro')}</p>
        <label className="ocs-field">
          <span className="ocs-field__label">{t('deviceImport.file')}</span>
          <input
            type="file"
            accept=".csv,.txt,text/csv"
            onChange={(e) => {
              void e.currentTarget.files?.[0]?.text().then(edit);
            }}
          />
        </label>
        <TextArea
          id="device-list"
          label={t('deviceImport.text')}
          value={text}
          onChange={(e) => {
            edit(e.currentTarget.value);
          }}
        />
        {text.trim() !== '' && list.problem ? (
          <FormMessage tone="error">{t(`deviceImport.${list.problem}`)}</FormMessage>
        ) : null}
        {list.unknown.length > 0 ? (
          <p>{t('deviceImport.unknown', { columns: list.unknown.join(', ') })}</p>
        ) : null}
        {list.withoutSn > 0 ? <p>{t('deviceImport.withoutSn', { count: String(list.withoutSn) })}</p> : null}
        {plan ? (
          <>
            <DataTable
              caption={t('deviceImport.preview')}
              rows={plan}
              rowId={(r) => `${r.sn}:${r.outcome}`}
              columns={[
                { key: 'sn', label: t('devices.col.sn'), phone: 'title', render: (r) => r.sn },
                {
                  key: 'outcome',
                  label: t('deviceImport.does'),
                  render: (r) => (
                    <StatusChip tone={TONE[r.outcome]}>{t(`deviceImport.${r.outcome}`)}</StatusChip>
                  ),
                },
                {
                  key: 'details',
                  label: t('deviceImport.details'),
                  render: (r) =>
                    r.reason ?? r.changes.map((c) => `${c.field}: ${c.from ?? '—'} → ${c.to}`).join('; '),
                },
              ]}
            />
            <TextField
              id="device-list-source"
              label={t('deviceImport.source')}
              value={source}
              onChange={(e) => {
                setSource(e.currentTarget.value);
              }}
            />
          </>
        ) : null}
        {outcome ? (
          <FormMessage tone={outcome === 'ok' ? 'ok' : 'error'}>
            {t(`deviceImport.outcome.${outcome}`)}
          </FormMessage>
        ) : null}
        <div>
          <Button
            type="submit"
            disabled={plan ? !useful || source.trim().length < 3 : list.rows.length === 0}
          >
            {t(plan ? 'deviceImport.save' : 'deviceImport.check')}
          </Button>
        </div>
      </Form>
    </details>
  );
}
