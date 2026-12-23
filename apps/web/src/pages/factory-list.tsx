// D-77: the factory list, which says what serial number, model and MAC belong to the CPU number in a QR code. Pasted from
// Excel or opened as CSV. Devices shipped by CPU number only get their serial number from it.
import { useState } from 'react';
import { Button, Form, FormMessage, TextArea, useI18n } from '@ocs/ui';
import { importFactoryList, type FactoryListResult } from '../api.ts';
import { readDeviceList } from '../device-list.ts';

export function FactoryList() {
  const { t } = useI18n();
  const [text, setText] = useState('');
  const [result, setResult] = useState<FactoryListResult | 'forbidden' | 'invalid' | 'failed' | null>(null);
  const list = readDeviceList(text);
  const edit = (value: string) => {
    setText(value);
    setResult(null);
  };
  const codes = list.rows.flatMap((r) =>
    r.labelCode
      ? [
          {
            labelCode: r.labelCode,
            sn: r.sn,
            ...(r.model ? { model: r.model } : {}),
            ...(r.mac ? { mac: r.mac } : {}),
          },
        ]
      : [],
  );
  const save = async () => {
    setResult(await importFactoryList(codes).catch(() => 'failed' as const));
  };
  return (
    <Form onSubmit={save}>
      <p>{t('factoryList.intro')}</p>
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
        id="factory-list"
        label={t('factoryList.text')}
        value={text}
        onChange={(e) => {
          edit(e.currentTarget.value);
        }}
      />
      {text.trim() !== '' && list.problem ? (
        <FormMessage tone="error">{t(`deviceImport.${list.problem}`)}</FormMessage>
      ) : null}
      {list.rows.length > codes.length ? (
        <FormMessage tone="error">
          {t('factoryList.noCpu', { n: String(list.rows.length - codes.length) })}
        </FormMessage>
      ) : null}
      {typeof result === 'string' ? (
        <FormMessage tone="error">{t(`packing.outcome.${result}`)}</FormMessage>
      ) : null}
      {result && typeof result !== 'string' ? (
        <FormMessage tone={result.conflicts.length > 0 ? 'error' : 'ok'}>
          {t('factoryList.done', {
            added: String(result.added),
            unchanged: String(result.unchanged),
            linked: String(result.linked),
            macs: String(result.macsAdded),
            refused: String(result.conflicts.length),
          })}
          {result.conflicts.map((c) => (
            <div key={`${c.labelCode}:${c.sn}`}>
              {c.labelCode} · {c.sn}: {c.reason}
            </div>
          ))}
        </FormMessage>
      ) : null}
      <div>
        <Button type="submit" disabled={codes.length === 0}>
          {t('factoryList.save', { n: String(codes.length) })}
        </Button>
      </div>
    </Form>
  );
}
