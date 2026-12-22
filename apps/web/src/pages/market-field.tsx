// One question of a store's form with its input by type, saved when it is changed (D-37). Shared by the staff's Market
// input tab and the market's own page (MI-5). A "later, does not block" from the market shows as waiting, and a PM or
// director agrees to it here (D-70 (2), SOP-DEL-04 §3 steps 6–7); the API decides who may.
import { useEffect, useState, type ReactNode } from 'react';
import { Button, FormMessage, SelectField, StatusChip, TextField, useI18n } from '@ocs/ui';
import type { MessageKey } from '@ocs/i18n';
import type { MarketField } from '../api.ts';
import {
  answerFrom,
  awaitsAgreement,
  checklistEntry,
  checklistValue,
  entryOf,
  promisedOn,
} from '../market-input.ts';
import { ChecklistInput } from './checklist-input.tsx';

export type Outcome = 'saved' | 'forbidden' | 'invalid' | 'failed' | 'reason_needed';
const INPUT: Record<string, string> = { email: 'email', date: 'date', number: 'number' };
const CHOICES: Record<string, readonly string[]> = {
  yes_no_tbc: ['yes', 'no', 'tbc'],
  attachment_slot: ['included', 'not_included', 'to_be_provided'],
};

export function MarketFieldInput(props: {
  field: MarketField;
  missing: boolean;
  /** Staff only: the item's settings. */
  setup?: ReactNode;
  /** Staff only: a PM or director agrees that an item comes later without blocking (D-70 (2)). */
  canAgree?: boolean;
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
  const promised = promisedOn(f.type, f.answer?.value);
  const [day, setDay] = useState(promised ?? '');
  useEffect(() => {
    setDay(promised ?? '');
  }, [promised]);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const label = `${language === 'zh' ? f.labelZh : f.labelEn}${f.required ? ' *' : ''}`;
  const id = `mi-${f.key}`;
  const send = async (value: unknown) => {
    setOutcome(null);
    setOutcome(await props.onSave(value).catch(() => 'failed' as const));
  };
  const save = async (next: string) => {
    setEntry(next);
    const value = answerFrom(f.type, next);
    if (value === undefined || next === saved) return;
    await send(value);
  };
  const awaiting = awaitsAgreement(f.answer?.value);
  const choices = f.type === 'enum' ? (f.options ?? []) : CHOICES[f.type];
  const [from = '', to = ''] = entry.split('/');
  return (
    <li className="ocs-board__card">
      {f.type === 'checklist_item' ? (
        <ChecklistInput id={id} label={label} value={f.answer?.value} onSave={send} />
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
      {promised === null ? null : (
        <TextField
          id={`${id}-promised`}
          label={t('mi.promisedOn')}
          type="date"
          value={day}
          onChange={(e) => {
            setDay(e.currentTarget.value);
          }}
          onBlur={() => {
            if (day !== promised) void send({ status: 'to_be_provided', ...(day ? { on: day } : {}) });
          }}
        />
      )}
      <div className="ocs-board__meta">
        {props.missing ? <span className="ocs-chip">{t('mi.missing')}</span> : null}{' '}
        {f.pending ? <span className="ocs-chip">{t('mi.tbc')}</span> : null}{' '}
        {(language === 'zh' ? f.guidanceZh : f.guidanceEn) ?? ''}
        {f.answer?.via === 'agent' ? ` · ${t('mi.byAgent')}` : ''}
      </div>
      {awaiting ? (
        <div className="ocs-board__meta">
          <StatusChip tone="wait">{t('mi.awaiting')}</StatusChip>{' '}
          {props.canAgree ? (
            <Button size="sm" onClick={() => void send(checklistValue(checklistEntry(f.answer?.value)))}>
              {t('mi.agree')}
            </Button>
          ) : null}
        </div>
      ) : null}
      {props.setup}
      {outcome ? (
        <FormMessage tone={outcome === 'saved' ? 'ok' : 'error'}>{t(`mi.${outcome}`)}</FormMessage>
      ) : null}
    </li>
  );
}
