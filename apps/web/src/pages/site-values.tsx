// Overview — values to check (R49, D-85): what a mail, a file or another record states beside the value OCS uses. A director
// or PM settles which is valid; the plan or the date is then changed where it is kept. i18n keys only.
import { useEffect, useState } from 'react';
import { Link } from '@tanstack/react-router';
import {
  Button,
  Card,
  Form,
  FormMessage,
  LoadFailed,
  SelectField,
  TextArea,
  TextField,
  useI18n,
  ValueConflict,
  type SourceIcon,
  type ValueChoice,
} from '@ocs/ui';
import {
  loadStoreFacts,
  recordStoreFact,
  type FactSource,
  type SiteSummary,
  type StatedFact,
  type StatedSensors,
  type StoreFact,
} from '../api.ts';
import { dayLabel } from '../dates.ts';
import { confirmStated, openTypes, SensorModelField, sensorsText, type Picks } from '../stated-value.tsx';
import { FormButton } from '../form-button.tsx';

const FACTS: readonly StatedFact[] = ['installation_date', 'sensor_count'];
const KINDS: readonly FactSource[] = ['email', 'file', 'record', 'person'];
const ICON: Record<FactSource, SourceIcon> = {
  email: 'mail',
  file: 'file',
  record: 'file',
  person: 'person',
};
interface Entry {
  readonly fact: StatedFact;
  readonly value: string;
  readonly sourceKind: FactSource;
  readonly sourceRef: string;
  readonly statedOn: string;
}
const EMPTY: Entry = {
  fact: 'installation_date',
  value: '',
  sourceKind: 'email',
  sourceRef: '',
  statedOn: '',
};

/** The value OCS uses first, then each other value with every source that states it. */
export function choicesOf(f: StoreFact) {
  const open = f.statements.filter((s) => s.settledAt === null);
  const values = [...new Set([...(f.used === null ? [] : [f.used]), ...open.map((s) => s.value)])];
  return values.map((value) => ({ value, sources: open.filter((s) => s.value === value) }));
}

/** The sensors behind a stated number, when the sources that name them agree. */
export function typesOf(sources: readonly { readonly sensors: StatedSensors | null }[]) {
  const said = new Map(sources.flatMap((s) => (s.sensors ? [[sensorsKey(s.sensors), s.sensors]] : [])));
  return said.size === 1 ? ([...said.values()][0] ?? null) : null;
}
const sensorsKey = (sensors: StatedSensors) => sensors.map((s) => `${s.type} ${String(s.count)}`).join();

export function SiteValues({ site, roles }: { site: SiteSummary; roles: readonly string[] }) {
  const { t, language } = useI18n();
  const [facts, setFacts] = useState<StoreFact[] | 'failed' | null | undefined>(null);
  const [version, setVersion] = useState(0);
  const [form, setForm] = useState(EMPTY);
  const [reason, setReason] = useState('');
  const [picks, setPicks] = useState<Picks>({});
  const [error, setError] = useState<{ in: 'card' | 'form'; why: 'forbidden' | 'invalid' | 'failed' } | null>(
    null,
  );
  const reload = () => {
    setVersion((n) => n + 1);
  };
  useEffect(() => {
    loadStoreFacts(site.id).then(setFacts, () => {
      setFacts('failed');
    });
  }, [site.id, version]);
  if (facts === null || facts === undefined) return null;

  const settles = roles.some((r) => r === 'director' || r === 'pm');
  const label = (fact: StatedFact, value: string) =>
    fact === 'installation_date' ? dayLabel(value, language) : value;
  const run = async (
    place: 'card' | 'form',
    write: () => Promise<'ok' | 'forbidden' | 'invalid' | 'notWritten'>,
  ) => {
    const r = await write().catch(() => 'failed' as const);
    setError(r === 'ok' ? null : { in: place, why: r === 'notWritten' ? 'failed' : r });
    if (r === 'ok') reload();
    return r === 'ok';
  };
  const choices = (f: StoreFact): ValueChoice[] =>
    choicesOf(f).map(({ value, sources }) => ({
      value,
      label: [
        label(f.fact, value),
        ...[typesOf(sources)].flatMap((s) => (s ? [sensorsText(t, s)] : [])),
      ].join(': '),
      ...(value === f.used ? { inUse: t('facts.inUse') } : {}),
      sources: sources.map((s) => ({
        ...{ id: s.id, kind: ICON[s.sourceKind] },
        text: t(s.byAgent ? 'facts.byAgent' : 'facts.bySource', {
          source: s.sourceRef,
          date: dayLabel(s.statedOn, language),
        }),
      })),
    }));
  const conflict = (f: StoreFact) => {
    const all = choices(f);
    const stated = choicesOf(f);
    const asks =
      f.fact === 'sensor_count' && f.used === null
        ? [...new Set(stated.flatMap((c) => openTypes(typesOf(c.sources))))]
        : [];
    // Nothing to choose between: the source is the reason.
    const agreed = f.used === null && stated.length === 1;
    const source = (value: string) => f.statements.find((s) => s.value === value)?.sourceRef ?? '';
    return (
      <div key={f.fact} className="ocs-stack">
        <ValueConflict
          title={t(f.used === null ? 'facts.missing' : 'facts.count', {
            fact: t(`facts.fact.${f.fact}`),
            count: String(all.length),
          })}
          choices={all}
          confirmLabel={(value) => t('facts.confirm', { value })}
          disabled={(!agreed && reason.trim() === '') || asks.some((type) => !picks[type])}
          {...(settles
            ? {
                onConfirm: (value: string) =>
                  void run('card', () =>
                    confirmStated(site.id, {
                      ...{ fact: f.fact, value, picks, settleAnyway: true, source: source(value) },
                      reason: reason.trim() || t('facts.asStated', { source: source(value) }).slice(0, 500),
                      sensors: typesOf(stated.find((c) => c.value === value)?.sources ?? []),
                    }),
                  ).then((ok) => {
                    if (ok) setReason('');
                  }),
              }
            : {})}
        >
          <TextField
            id={`facts-reason-${f.fact}`}
            label={t('facts.reason')}
            value={reason}
            maxLength={500}
            onChange={(e) => {
              setReason(e.currentTarget.value);
            }}
          />
          {asks.map((type) => (
            <SensorModelField
              key={type}
              id={`facts-model-${type}`}
              siteId={site.id}
              type={type}
              value={picks[type] ?? ''}
              onChange={(code) => {
                setPicks({ ...picks, [type]: code });
              }}
            />
          ))}
        </ValueConflict>
        <FormButton label={t('facts.ask')}>
          {() => (
            <TextArea
              id={`facts-ask-${f.fact}`}
              label={t('facts.askLabel')}
              readOnly
              rows={6}
              value={t(`facts.askText.${f.fact}`, {
                store: site.name,
                values: all.map((c) => c.label).join(' / '),
              })}
            />
          )}
        </FormButton>
      </div>
    );
  };
  const change = (f: StoreFact) => {
    const last = [...f.statements].sort((a, b) => (b.settledAt ?? '').localeCompare(a.settledAt ?? ''))[0];
    return (
      <p key={f.fact}>
        {t('facts.change', {
          fact: t(`facts.fact.${f.fact}`),
          value: label(f.fact, last?.settledValue ?? ''),
          used: f.used === null ? t('facts.noValue') : label(f.fact, f.used),
        })}{' '}
        <Link
          to="/sites/$siteId/$tab"
          params={{ siteId: site.id, tab: f.fact === 'sensor_count' ? 'technical' : 'lifecycle' }}
        >
          {t('facts.changeLink')}
        </Link>
      </p>
    );
  };
  const options = <T extends string>(group: string, values: readonly T[]) =>
    values.map((value) => ({ value, label: t(`${group}.${value}` as 'facts.fact.sensor_count') }));
  const failure = (place: 'card' | 'form') =>
    error?.in === place ? <FormMessage tone="error">{t(`facts.failed.${error.why}`)}</FormMessage> : null;
  const set = (more: Partial<Entry>) => {
    setForm({ ...form, ...more });
  };
  return (
    <Card title={t('facts.title')} titleId="site-values">
      {facts === 'failed' ? (
        <LoadFailed onRetry={reload} />
      ) : (
        <div className="ocs-stack">
          {facts.every((f) => f.state === 'agreed') ? <p className="ocs-muted">{t('facts.none')}</p> : null}
          {facts.filter((f) => f.state === 'change').map(change)}
          {facts.filter((f) => f.state === 'confirm').map(conflict)}
          {failure('card')}
          {settles || roles.includes('sales') ? (
            <FormButton label={t('facts.record')}>
              {(close) => (
                <Form
                  onSubmit={async () => {
                    if (!(await run('form', () => recordStoreFact(site.id, form)))) return;
                    setForm(EMPTY);
                    close();
                  }}
                >
                  <SelectField
                    id="facts-what"
                    label={t('facts.what')}
                    options={options('facts.fact', FACTS)}
                    value={form.fact}
                    onChange={(e) => {
                      set({ fact: e.currentTarget.value as StatedFact, value: '' });
                    }}
                  />
                  <TextField
                    id="facts-value"
                    label={t(`facts.value.${form.fact}`)}
                    type={form.fact === 'sensor_count' ? 'number' : 'date'}
                    {...(form.fact === 'sensor_count' ? { min: 0, max: 9999, step: 1 } : {})}
                    value={form.value}
                    onChange={(e) => {
                      set({ value: e.currentTarget.value });
                    }}
                  />
                  <SelectField
                    id="facts-kind"
                    label={t('facts.kind')}
                    options={options('facts.kind', KINDS)}
                    value={form.sourceKind}
                    onChange={(e) => {
                      set({ sourceKind: e.currentTarget.value as FactSource });
                    }}
                  />
                  <TextField
                    id="facts-ref"
                    label={t('facts.ref')}
                    value={form.sourceRef}
                    maxLength={500}
                    onChange={(e) => {
                      set({ sourceRef: e.currentTarget.value });
                    }}
                  />
                  <TextField
                    id="facts-on"
                    label={t('facts.on')}
                    type="date"
                    value={form.statedOn}
                    onChange={(e) => {
                      set({ statedOn: e.currentTarget.value });
                    }}
                  />
                  {failure('form')}
                  <Button
                    type="submit"
                    disabled={!form.value || form.sourceRef.trim() === '' || !form.statedOn}
                  >
                    {t('facts.save')}
                  </Button>
                </Form>
              )}
            </FormButton>
          ) : null}
        </div>
      )}
    </Card>
  );
}
