// D-108: a whole accuracy test sheet at once: paste it from Excel or open a CSV file, see what OCS read, then record it. The
// same sheet may come again with new lines; what is recorded already stays as it is.
import { useState } from 'react';
import { Button, DataTable, Form, FormMessage, SelectField, TextArea, TextField, useI18n } from '@ocs/ui';
import { hasSeveral, readAccuracySheet, sumTests } from '../accuracy-sheet.ts';
import { importAccuracyTests } from '../api.ts';
import { storeClock } from '../store-time.ts';

export function AccuracyImport(props: {
  siteId: string;
  countryCode: string;
  /** The store's devices, to name a serial number that is not here. */
  sns: readonly string[];
  onDone: () => void;
}) {
  const { t } = useI18n();
  const [text, setText] = useState('');
  const [source, setSource] = useState('');
  const [outcome, setOutcome] = useState<Awaited<ReturnType<typeof importAccuracyTests>> | 'failed' | null>(
    null,
  );
  const [summed, setSummed] = useState(false);
  const sheet = readAccuracySheet(text, props.countryCode);
  const known = new Set(props.sns.map((sn) => sn.toUpperCase()));
  const strange = [
    ...new Set(sheet.tests.flatMap((x) => (x.sn && !known.has(x.sn.toUpperCase()) ? [x.sn] : []))),
  ];
  const ready = sheet.tests.length > 0 && sheet.refused.length === 0 && strange.length === 0;
  const edit = (value: string) => {
    setText(value);
    setOutcome(null);
  };
  const save = async () => {
    const r = await importAccuracyTests(props.siteId, {
      source,
      tests: sumTests(sheet.tests, summed ? 'these' : 'last'),
    }).catch(() => 'failed' as const);
    setOutcome(r);
    if (typeof r === 'string') return;
    setText('');
    setSummed(false);
    props.onDone();
  };
  return (
    <Form onSubmit={save}>
      <p>{t('accuracySheet.intro')}</p>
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
        id="as-text"
        label={t('accuracySheet.text')}
        value={text}
        onChange={(e) => {
          edit(e.currentTarget.value);
        }}
      />
      {text.trim() !== '' && sheet.problem ? (
        <FormMessage tone="error">{t(`accuracySheet.${sheet.problem}`)}</FormMessage>
      ) : null}
      {sheet.stores.length > 0 ? (
        <p>{t('accuracySheet.stores', { names: sheet.stores.join(', ') })}</p>
      ) : null}
      {sheet.unknown.length > 0 ? (
        <p>{t('accuracySheet.unknown', { names: sheet.unknown.join(', ') })}</p>
      ) : null}
      {sheet.refused.length > 0 ? (
        <FormMessage tone="error">
          {t('accuracySheet.refused', {
            lines: sheet.refused
              .map((r) => `${String(r.line)} (${t(`accuracySheet.problem.${r.problem}`)})`)
              .join(', '),
          })}
        </FormMessage>
      ) : null}
      {strange.length > 0 ? (
        <FormMessage tone="error">{t('accuracySheet.strange', { sns: strange.join(', ') })}</FormMessage>
      ) : null}
      {sheet.tests.length > 0 ? (
        <DataTable
          caption={t('accuracySheet.read', { count: String(sheet.tests.length) })}
          rows={sheet.tests.map((x, n) => ({ ...x, n }))}
          rowId={(x) => String(x.n)}
          columns={[
            { key: 'place', label: t('accuracy.place'), phone: 'title', render: (x) => x.place },
            { key: 'level', label: t('accuracy.level'), render: (x) => x.level ?? '—' },
            { key: 'metric', label: t('accuracy.metric'), render: (x) => t(`accuracy.metric.${x.metric}`) },
            {
              key: 'window',
              label: t('accuracy.window'),
              render: (x) => {
                const [a, b] = [x.windowFrom, x.windowTo].map((iso) => storeClock(iso, props.countryCode));
                return `${a?.day ?? ''} ${a?.time ?? ''}–${b?.time ?? ''}`;
              },
            },
            { key: 'system', label: t('accuracy.system'), align: 'end', render: (x) => x.systemCount },
            { key: 'manual', label: t('accuracy.manual'), align: 'end', render: (x) => x.manualCount },
          ]}
        />
      ) : null}
      {hasSeveral(sheet.tests) ? (
        <SelectField
          id="as-summing"
          label={t('accuracySheet.several')}
          value={summed ? 'these' : 'last'}
          options={(['last', 'these'] as const).map((s) => ({
            value: s,
            label: t(`accuracy.summing.${s}`),
          }))}
          onChange={(e) => {
            setSummed(e.currentTarget.value === 'these');
          }}
        />
      ) : null}
      <TextField
        id="as-source"
        label={t('accuracySheet.source')}
        value={source}
        onChange={(e) => {
          setSource(e.currentTarget.value);
        }}
      />
      {outcome ? (
        <FormMessage tone={typeof outcome === 'string' ? 'error' : 'ok'}>
          {typeof outcome === 'string'
            ? t(`accuracy.outcome.${outcome}`)
            : t('accuracySheet.done', { recorded: String(outcome.recorded), known: String(outcome.known) })}
        </FormMessage>
      ) : null}
      <Button type="submit" disabled={!ready || source.trim().length < 3}>
        {t('accuracySheet.save', { count: String(sheet.tests.length) })}
      </Button>
    </Form>
  );
}
