// D-77: the factory list, which says what device ID, model and MAC belong to a serial number. Pasted from Excel, opened as
// CSV, or taken from the platform's list of shipped devices. Devices shipped before get their device ID from it.
import { useState } from 'react';
import { Button, Form, FormMessage, TextArea, TextField, useI18n } from '@ocs/ui';
import {
  importFactoryList,
  loadPlatformDevices,
  type FactoryListResult,
  type PlatformDevice,
} from '../api.ts';
import { readDeviceList } from '../device-list.ts';

/** The rows as a table, the same as one pasted from Excel, so that the person sees them before loading. */
export const platformTable = (devices: readonly PlatformDevice[]) =>
  [
    'SN\tDevice ID\tModel\tMAC',
    ...devices.map((d) => [d.sn, d.deviceId, d.model ?? '', d.mac ?? ''].join('\t')),
  ].join('\n');

const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);

/** Takes the devices shipped between two days from the platform into the text field; loading stays a person's step. */
function FromPlatform(props: { onTable: (table: string) => void }) {
  const { t } = useI18n();
  const [days, setDays] = useState({ from: daysAgo(7), to: daysAgo(0) });
  const [state, setState] = useState<'idle' | 'busy' | 'none' | 'forbidden' | 'days' | 'off' | 'failed'>(
    'idle',
  );
  const take = async () => {
    setState('busy');
    const devices = await loadPlatformDevices(days.from, days.to).catch(() => 'failed' as const);
    if (typeof devices === 'string') {
      setState(devices);
      return;
    }
    setState(devices.length === 0 ? 'none' : 'idle');
    if (devices.length > 0) props.onTable(platformTable(devices));
  };
  return (
    <fieldset className="ocs-form">
      <legend>{t('factoryList.platform')}</legend>
      {(['from', 'to'] as const).map((key) => (
        <TextField
          key={key}
          id={`factory-${key}`}
          type="date"
          label={t(`factoryList.${key}`)}
          value={days[key]}
          onChange={(e) => {
            setDays({ ...days, [key]: e.currentTarget.value });
          }}
        />
      ))}
      <div>
        <Button variant="secondary" disabled={state === 'busy'} onClick={() => void take()}>
          {t(state === 'busy' ? 'factoryList.taking' : 'factoryList.take')}
        </Button>
      </div>
      {state !== 'idle' && state !== 'busy' ? (
        <FormMessage tone={state === 'none' ? 'ok' : 'error'}>
          {t(`factoryList.platform.${state}`)}
        </FormMessage>
      ) : null}
    </fieldset>
  );
}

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
    r.deviceId
      ? [
          {
            deviceId: r.deviceId,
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
      <FromPlatform onTable={edit} />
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
          {t('factoryList.noDeviceId', { n: String(list.rows.length - codes.length) })}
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
            <div key={`${c.deviceId}:${c.sn}`}>
              {c.deviceId} · {c.sn}: {c.reason}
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
