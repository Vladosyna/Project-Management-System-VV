// Market input tab (MI-2, D-37): a store's forms for staff. The store's requests (template, version, status, due date)
// and "Open a form" for a template that applies to it. The chosen form shows "x of y required · TBC n" and its
// sections, one of them open, the missing required fields first, an input by field type, and saves each answer when it is changed (autosave; history is kept).
// A field whose condition is not met is hidden. The API decides who may write. i18n keys only; labels in EN / 中文.
import { useCallback, useEffect, useState } from 'react';
import { Button, Form, FormMessage, SelectField, TextField, useI18n } from '@ocs/ui';
import {
  commentToMarket,
  loadMarketForm,
  loadSiteForms,
  openMarketForm,
  saveMarketAnswer,
  type MarketForm,
  type SiteForms,
} from '../api.ts';
import { StaffFieldFiles } from './field-files.tsx';
import { FormReview } from './form-review.tsx';
import { FieldComments } from './field-comments.tsx';
import { FieldSetup } from './field-setup.tsx';
import { MarketFieldInput, type Outcome } from './market-field.tsx';
import { MarketSections } from './market-sections.tsx';
import { ProposalReview } from './proposal-review.tsx';
import type { MessageKey } from '@ocs/i18n';
import { FormButton } from '../form-button.tsx';
import { dayLabel } from '../dates.ts';
import { useLatest } from '../latest.ts';

export function SiteForms(props: { siteId: string; canSetUp: boolean }) {
  const { t, language } = useI18n();
  const [list, setList] = useState<SiteForms | 'forbidden' | null>(null);
  const [chosen, setChosen] = useState<string | null>(null);
  const [form, setForm] = useState<MarketForm | null>(null);
  const [templateId, setTemplateId] = useState('');
  const [reason, setReason] = useState('');
  const [dueOn, setDueOn] = useState('');
  const [openOutcome, setOpenOutcome] = useState<Outcome | null>(null);

  const latest = useLatest();
  const reload = useCallback(() => {
    latest(loadSiteForms(props.siteId)).then(
      (l) => {
        setList(l ?? 'forbidden');
        if (l) setChosen((c) => c ?? l.requests[0]?.id ?? null);
      },
      () => {
        setList('forbidden');
      },
    );
  }, [latest, props.siteId]);
  useEffect(reload, [reload]);
  const latestForm = useLatest();
  const reloadForm = useCallback(() => {
    if (chosen)
      latestForm(loadMarketForm(chosen)).then(
        (f) => {
          setForm(f ?? null);
        },
        () => {
          setForm(null);
        },
      );
  }, [latestForm, chosen]);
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
            {r.dueOn ? ` · ${t('mi.due', { date: dayLabel(r.dueOn, language) })}` : ''}
          </li>
        ))}
      </ul>
      {list.templates.length > 0 ? (
        <FormButton label={t('mi.openNew')}>
          {(close) => (
            <Form
              onSubmit={async () => {
                const r = await openMarketForm(
                  props.siteId,
                  dueOn ? { templateId, dueOn } : { templateId },
                ).catch(() => 'failed' as const);
                setOpenOutcome(r === 'ok' ? null : r);
                if (r === 'ok') {
                  close();
                  reload();
                }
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
          )}
        </FormButton>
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
          <FormReview
            form={form}
            onDone={() => {
              reloadForm();
              reload();
            }}
          />
          {form.submitted ? (
            <TextField
              id="mi-reason"
              label={t('mi.reason')}
              hint={t('mi.reasonHint')}
              value={reason}
              onChange={(e) => {
                setReason(e.currentTarget.value);
              }}
            />
          ) : null}
          <MarketSections
            key={form.id}
            form={form}
            field={(field, missing) => (
              <MarketFieldInput
                key={field.key}
                field={field}
                missing={missing}
                canAgree
                setup={
                  <>
                    <StaffFieldFiles files={field.files} onDone={reloadForm} />
                    {field.answeredBy === 'market' ? (
                      <FieldComments
                        field={field}
                        action="mi.comment.toMarket"
                        onAdd={async (body) => {
                          const r = await commentToMarket(form.id, field.key, body);
                          if (r === 'ok') reloadForm();
                          return r === 'ok';
                        }}
                      />
                    ) : null}
                    {props.canSetUp && field.type === 'checklist_item' ? (
                      <FieldSetup
                        form={form}
                        field={field.key}
                        settings={['off', field.required ? 'optional' : 'required']}
                        onDone={reloadForm}
                      />
                    ) : null}
                  </>
                }
                onSave={async (value) => {
                  if (form.submitted && reason.trim() === '') return 'reason_needed';
                  const r = await saveMarketAnswer(form.id, field.key, value, reason.trim());
                  if (r === 'ok') reloadForm();
                  return r === 'ok' ? 'saved' : r;
                }}
              />
            )}
          />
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
