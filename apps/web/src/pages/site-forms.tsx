// Market input tab (MI-2, D-37): a store's forms for staff. The store's requests (template, version, status, due date)
// and "Open a form" for a template that applies to it. The chosen form shows "x of y required · TBC n" and its fields
// with their current answers, the missing required ones first; a field whose condition is not met is hidden. Editing
// with autosave comes next (MI-2, part 2). The API decides who may write. i18n keys only; labels in EN / 中文.
import { useCallback, useEffect, useState } from 'react';
import { Button, Form, FormMessage, SelectField, TextField, useI18n } from '@ocs/ui';
import {
  loadMarketForm,
  loadSiteForms,
  openMarketForm,
  type MarketField,
  type MarketForm,
  type SiteForms,
} from '../api.ts';
import { ProposalReview } from './proposal-review.tsx';
import type { MessageKey } from '@ocs/i18n';
import { entryOf, shownFields } from '../market-input.ts';

type Outcome = 'forbidden' | 'invalid' | 'failed';
/** A field with its current answer; a choice shows its label, a missing required field is marked. */
function FieldView(props: { field: MarketField; missing: boolean }) {
  const { t, language } = useI18n();
  const f = props.field;
  const entry = entryOf(f.type, f.answer?.value);
  const shown =
    ['yes_no_tbc', 'attachment_slot', 'checklist_item'].includes(f.type) && entry
      ? t(`mi.value.${entry}` as MessageKey)
      : entry.replace('/', ' – ');
  return (
    <li className="ocs-board__card">
      <div className="ocs-board__title">
        {language === 'zh' ? f.labelZh : f.labelEn}
        {f.required ? ' *' : ''}: {shown || '—'}
      </div>
      <div className="ocs-board__meta">
        {props.missing ? <span className="ocs-chip">{t('mi.missing')}</span> : null}{' '}
        {f.pending ? <span className="ocs-chip">{t('mi.tbc')}</span> : null}{' '}
        {(language === 'zh' ? f.guidanceZh : f.guidanceEn) ?? ''}
        {f.answer?.via === 'agent' ? ` · ${t('mi.byAgent')}` : ''}
      </div>
    </li>
  );
}

export function SiteForms(props: { siteId: string }) {
  const { t } = useI18n();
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
              <FieldView key={field.key} field={field} missing={missing} />
            ))}
          </ul>
        </>
      ) : null}
    </div>
  );
}
