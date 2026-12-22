// Market input tab (MI-2, D-37): a store's forms for staff. The store's requests (template, version, status, due date)
// and "Open a form" for a template that applies to it. The chosen form shows "x of y required · TBC n", the missing
// required fields first, an input by field type, and saves each answer when it is changed (autosave; history is kept).
// A field whose condition is not met is hidden. The API decides who may write. i18n keys only; labels in EN / 中文.
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Button, Form, FormMessage, SelectField, TextField, useI18n } from '@ocs/ui';
import {
  loadMarketForm,
  loadSiteForms,
  openMarketForm,
  saveMarketAnswer,
  type MarketField,
  type MarketForm,
  type SiteForms,
} from '../api.ts';
import { ChecklistInput } from './checklist-input.tsx';
import { FieldSetup } from './field-setup.tsx';
import { ProposalReview } from './proposal-review.tsx';
import type { MessageKey } from '@ocs/i18n';
import { answerFrom, entryOf, shownFields } from '../market-input.ts';

type Outcome = 'saved' | 'forbidden' | 'invalid' | 'failed';
const INPUT: Record<string, string> = { email: 'email', date: 'date', number: 'number' };
const CHOICES: Record<string, readonly string[]> = {
  yes_no_tbc: ['yes', 'no', 'tbc'],
  attachment_slot: ['included', 'not_included', 'to_be_provided'],
};

function FieldInput(props: {
  field: MarketField;
  missing: boolean;
  setup: ReactNode;
  onSave: (value: unknown) => Promise<Outcome>;
}) {
  const { t, language } = useI18n();
  const f = props.field;
  const saved = entryOf(f.type, f.answer?.value);
  const [entry, setEntry] = useState(saved);
  // A new current answer from elsewhere (an accepted AI suggestion, MI-3) replaces what the input shows.
  useEffect(() => {
    setEntry(saved);
  }, [saved]);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const label = `${language === 'zh' ? f.labelZh : f.labelEn}${f.required ? ' *' : ''}`;
  const id = `mi-${f.key}`;
  const save = async (next: string) => {
    setEntry(next);
    const value = answerFrom(f.type, next);
    if (value === undefined || next === saved) return;
    setOutcome(null);
    setOutcome(await props.onSave(value).catch(() => 'failed' as const));
  };
  const choices = f.type === 'enum' ? (f.options ?? []) : CHOICES[f.type];
  const [from = '', to = ''] = entry.split('/');
  return (
    <li className="ocs-board__card">
      {f.type === 'checklist_item' ? (
        <ChecklistInput
          id={id}
          label={label}
          value={f.answer?.value}
          onSave={async (value) => {
            setOutcome(null);
            setOutcome(await props.onSave(value).catch(() => 'failed' as const));
          }}
        />
      ) : choices ? (
        <SelectField
          id={id}
          label={label}
          value={entry}
          options={[
            { value: '', label: t('mi.choose') },
            ...choices.map((c) => ({
              value: c,
              label: f.type === 'enum' ? c : t(`mi.value.${c}` as MessageKey),
            })),
          ]}
          onChange={(e) => void save(e.currentTarget.value)}
        />
      ) : f.type === 'date_window' ? (
        <div className="ocs-stack">
          <TextField
            id={`${id}-from`}
            label={`${label} · ${t('mi.from')}`}
            type="date"
            value={from}
            onChange={(e) => {
              setEntry(`${e.currentTarget.value}/${to}`);
            }}
            onBlur={() => void save(entry)}
          />
          <TextField
            id={`${id}-to`}
            label={t('mi.to')}
            type="date"
            value={to}
            onChange={(e) => {
              setEntry(`${from}/${e.currentTarget.value}`);
            }}
            onBlur={() => void save(entry)}
          />
        </div>
      ) : (
        <TextField
          id={id}
          label={label}
          type={INPUT[f.type] ?? 'text'}
          value={entry}
          onChange={(e) => {
            setEntry(e.currentTarget.value);
          }}
          onBlur={() => void save(entry)}
        />
      )}
      <div className="ocs-board__meta">
        {props.missing ? <span className="ocs-chip">{t('mi.missing')}</span> : null}{' '}
        {f.pending ? <span className="ocs-chip">{t('mi.tbc')}</span> : null}{' '}
        {(language === 'zh' ? f.guidanceZh : f.guidanceEn) ?? ''}
        {f.answer?.via === 'agent' ? ` · ${t('mi.byAgent')}` : ''}
      </div>
      {props.setup}
      {outcome ? (
        <FormMessage tone={outcome === 'saved' ? 'ok' : 'error'}>{t(`mi.${outcome}`)}</FormMessage>
      ) : null}
    </li>
  );
}

export function SiteForms(props: { siteId: string; canSetUp: boolean }) {
  const { t, language } = useI18n();
  const [list, setList] = useState<SiteForms | 'forbidden' | null>(null);
  const [chosen, setChosen] = useState<string | null>(null);
  const [form, setForm] = useState<MarketForm | null>(null);
  const [templateId, setTemplateId] = useState('');
  const [dueOn, setDueOn] = useState('');
  const [openOutcome, setOpenOutcome] = useState<Outcome | null>(null);

  const reload = useCallback(() => {
    loadSiteForms(props.siteId).then(
      (l) => {
        setList(l ?? 'forbidden');
        if (l) setChosen((c) => c ?? l.requests[0]?.id ?? null);
      },
      () => {
        setList('forbidden');
      },
    );
  }, [props.siteId]);
  useEffect(reload, [reload]);
  const reloadForm = useCallback(() => {
    if (chosen)
      loadMarketForm(chosen).then(
        (f) => {
          setForm(f ?? null);
        },
        () => {
          setForm(null);
        },
      );
  }, [chosen]);
  useEffect(reloadForm, [reloadForm]);

  if (list === null) return <p>{t('common.loading')}</p>;
  if (list === 'forbidden') return <p>{t('mi.forbidden')}</p>;
  return (
    <div className="ocs-stack">
      {list.requests.length === 0 ? <p>{t('mi.none')}</p> : null}
      <ul className="ocs-board__list">
        {list.requests.map((r) => (
          <li key={r.id} className="ocs-board__card">
            <Button
              type="button"
              aria-pressed={r.id === chosen}
              onClick={() => {
                setChosen(r.id);
              }}
            >
              {t('mi.request', { name: r.templateName, version: String(r.version) })}
            </Button>{' '}
            {t(`mi.status.${r.status}` as MessageKey)}
            {r.dueOn ? ` · ${t('mi.due', { date: r.dueOn })}` : ''}
          </li>
        ))}
      </ul>
      {list.templates.length > 0 ? (
        <Form
          onSubmit={async () => {
            const r = await openMarketForm(
              props.siteId,
              dueOn ? { templateId, dueOn } : { templateId },
            ).catch(() => 'failed' as const);
            setOpenOutcome(r === 'ok' ? null : r);
            if (r === 'ok') reload();
          }}
        >
          <SelectField
            id="mi-template"
            label={t('mi.template')}
            value={templateId}
            options={[
              { value: '', label: t('mi.choose') },
              ...list.templates.map((x) => ({ value: x.id, label: `${x.name} v${String(x.version)}` })),
            ]}
            onChange={(e) => {
              setTemplateId(e.currentTarget.value);
            }}
          />
          <TextField
            id="mi-due"
            label={t('mi.dueOn')}
            type="date"
            value={dueOn}
            onChange={(e) => {
              setDueOn(e.currentTarget.value);
            }}
          />
          <Button type="submit" disabled={templateId === ''}>
            {t('mi.open')}
          </Button>
          {openOutcome ? <FormMessage tone="error">{t(`mi.${openOutcome}`)}</FormMessage> : null}
        </Form>
      ) : null}
      {form?.id === chosen ? (
        <>
          <p>
            <strong>
              {t('mi.progress', {
                answered: String(form.progress.answered),
                required: String(form.progress.required),
                tbc: String(form.progress.tbc),
              })}
            </strong>
          </p>
          <ProposalReview requestId={form.id} onDone={reloadForm} />
          <ul className="ocs-board__list">
            {shownFields(form).map(({ field, missing }) => (
              <FieldInput
                key={field.key}
                field={field}
                missing={missing}
                setup={
                  props.canSetUp && field.type === 'checklist_item' ? (
                    <FieldSetup
                      form={form}
                      field={field.key}
                      settings={['off', field.required ? 'optional' : 'required']}
                      onDone={reloadForm}
                    />
                  ) : null
                }
                onSave={async (value) => {
                  const r = await saveMarketAnswer(form.id, field.key, value);
                  if (r === 'ok') reloadForm();
                  return r === 'ok' ? 'saved' : r;
                }}
              />
            ))}
          </ul>
          {form.off.length > 0 ? (
            <>
              <h3>{t('mi.setup.offTitle')}</h3>
              <ul className="ocs-board__list">
                {form.off.map((o) => (
                  <li key={o.key} className="ocs-board__card">
                    <div>
                      {language === 'zh' ? o.labelZh : o.labelEn} · {t(`mi.setup.${o.scope}`)} · {o.reason}
                    </div>
                    {props.canSetUp ? (
                      <FieldSetup form={form} field={o.key} settings={['on']} onDone={reloadForm} />
                    ) : null}
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
