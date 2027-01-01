// The market's form, a section at a time (visual audit of 25 Dec, step 3): each section says how much of it is answered,
// and one is open. It opens at the first section with a required answer missing.
import { useState, type ReactNode } from 'react';
import { Button, StatusChip, useI18n } from '@ocs/ui';
import type { MarketField, MarketForm } from '../api.ts';
import { formSections } from '../market-input.ts';

const NAMED = [
  'A1',
  'A2',
  'A3',
  'A4',
  'A5',
  'A6',
  'A7',
  'A11',
  'A12',
  'A13',
  'A14',
  'A15',
  'A16',
  'A21',
  'A22',
  'A23',
  'A24',
  'A25',
  'A26',
  'A27',
  'A28',
  'A29',
  'B2',
  'B3',
  'C',
] as const;

export function MarketSections(props: {
  form: Pick<MarketForm, 'missing' | 'fields'>;
  field: (field: MarketField, missing: boolean) => ReactNode;
  /** The market's own page: questions in the order of the form, our comments marked, and a step to the next section. */
  market?: boolean;
}) {
  const { t } = useI18n();
  const { market = false } = props;
  const sections = formSections(props.form, market);
  const toDo = (s: (typeof sections)[number]) => s.missing > 0 || (market && s.asked > 0);
  const first = market ? sections.find((s) => s.asked > 0) : undefined;
  const [open, setOpen] = useState((first ?? sections.find(toDo) ?? sections[0])?.key ?? '');
  const at = sections.findIndex((s) => s.key === open);
  const next = market ? (sections.slice(at + 1).find(toDo) ?? sections.slice(0, at).find(toDo)) : undefined;
  const nameOf = (key: string) => {
    const known = NAMED.find((n) => n === key);
    return known ? t(`mi.section.${known}`) : t('mi.section.other', { code: key });
  };
  return (
    <ul className="ocs-settings" aria-label={t('mi.sections')}>
      {sections.map((s) => (
        <li key={s.key}>
          <div className="ocs-settings__item">
            <h3 id={`section-${s.key}`}>{nameOf(s.key)}</h3>
            <span className="ocs-row">
              {t('mi.section.answered', { answered: String(s.answered), all: String(s.fields.length) })}
              {s.missing > 0 ? (
                <StatusChip tone="wait">{t('mi.section.missing', { count: String(s.missing) })}</StatusChip>
              ) : null}
              {market && s.asked > 0 ? (
                <StatusChip tone="risk">{t('market.section.asked', { count: String(s.asked) })}</StatusChip>
              ) : null}
            </span>
            <Button
              size="sm"
              variant="quiet"
              aria-expanded={open === s.key}
              aria-label={`${t(open === s.key ? 'mi.section.close' : 'mi.section.open')}: ${nameOf(s.key)}`}
              onClick={() => {
                setOpen(open === s.key ? '' : s.key);
              }}
            >
              {t(open === s.key ? 'mi.section.close' : 'mi.section.open')}
            </Button>
          </div>
          {open === s.key ? (
            <>
              <ul className="ocs-board__list">
                {s.fields.map(({ field, missing }) => props.field(field, missing))}
              </ul>
              {next ? (
                <Button
                  onClick={() => {
                    setOpen(next.key);
                    window.setTimeout(() => {
                      document.getElementById(`section-${next.key}`)?.scrollIntoView();
                    });
                  }}
                >
                  {t('market.section.next', { section: nameOf(next.key) })}
                </Button>
              ) : null}
            </>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
