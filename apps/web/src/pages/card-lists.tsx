// Intake tab: the lists of Annex B (SOP-DEL-01) the §6 checklist has no room for — §3 who is who on the client's side
// (business contact details only; people of one store are on its Site Information Card) and §8 open items at handover.
import { useEffect, useState } from 'react';
import { Button, CheckboxGroup, SelectField, TextField, useI18n } from '@ocs/ui';
import { loadStaff, type StaffMember } from '../api.ts';
import { Day } from '../day.tsx';
import {
  NEW_STAKEHOLDER,
  ROLES,
  type Lists,
  type OpenItemRow,
  type StakeholderRow,
} from '../card-content.ts';

const PERSON = ['name', 'title', 'email', 'phone', 'language', 'canApprove'] as const;
const replace = <T,>(rows: readonly T[], n: number, patch: Partial<T>) =>
  rows.map((r, i) => (i === n ? { ...r, ...patch } : r));

export function useStaff() {
  const [staff, setStaff] = useState<readonly StaffMember[]>([]);
  useEffect(() => {
    loadStaff().then(setStaff, () => undefined);
  }, []);
  return staff;
}

export function CardLists(props: { lists: Lists; onChange: (l: Lists) => void }) {
  const { t } = useI18n();
  const staff = useStaff();
  const { lists, onChange } = props;
  const person = (n: number, patch: Partial<StakeholderRow>) => {
    onChange({ ...lists, stakeholders: replace(lists.stakeholders, n, patch) });
  };
  const item = (n: number, patch: Partial<OpenItemRow>) => {
    onChange({ ...lists, openItems: replace(lists.openItems, n, patch) });
  };
  return (
    <>
      <h3>{t('cardLists.people')}</h3>
      <p className="ocs-muted">{t('cardLists.peopleHint')}</p>
      {lists.stakeholders.map((s, n) => (
        // Rows have no id while typed; the index is the row here.
        <fieldset key={n} className="ocs-stack">
          <legend>{t('cardLists.person', { n: String(n + 1) })}</legend>
          <SelectField
            id={`person-${String(n)}-role`}
            label={t('cardLists.role')}
            value={s.role}
            options={ROLES.map((r) => ({ value: r, label: t(`cardLists.role.${r}`) }))}
            onChange={(e) => {
              person(n, { role: e.currentTarget.value });
            }}
          />
          {PERSON.map((k) => (
            <TextField
              key={k}
              id={`person-${String(n)}-${k}`}
              label={t(`cardLists.${k}`)}
              type={k === 'email' ? 'email' : 'text'}
              value={s[k]}
              onChange={(e) => {
                person(n, { [k]: e.currentTarget.value });
              }}
            />
          ))}
          <Button
            variant="quiet"
            onClick={() => {
              onChange({ ...lists, stakeholders: lists.stakeholders.filter((_, i) => i !== n) });
            }}
          >
            {t('cardLists.remove', { n: String(n + 1) })}
          </Button>
        </fieldset>
      ))}
      <div>
        <Button
          variant="secondary"
          onClick={() => {
            onChange({ ...lists, stakeholders: [...lists.stakeholders, NEW_STAKEHOLDER] });
          }}
        >
          {t('cardLists.addPerson')}
        </Button>
      </div>
      <h3>{t('cardLists.open')}</h3>
      <CheckboxGroup
        legend={t('cardLists.openLegend')}
        options={[{ id: 'none', label: t('cardLists.noOpen') }]}
        value={lists.noOpenItems ? ['none'] : []}
        onChange={(v) => {
          onChange({ ...lists, noOpenItems: v.includes('none') });
        }}
      />
      {lists.noOpenItems ? null : (
        <>
          {lists.openItems.map((o, n) => (
            <fieldset key={n} className="ocs-stack">
              <legend>{t('cardLists.item', { n: String(n + 1) })}</legend>
              <TextField
                id={`open-${String(n)}-question`}
                label={t('cardLists.question')}
                value={o.question}
                onChange={(e) => {
                  item(n, { question: e.currentTarget.value });
                }}
              />
              <SelectField
                id={`open-${String(n)}-owner`}
                label={t('cardLists.owner')}
                value={o.ownerId}
                options={[{ value: '', label: '—' }, ...staff.map((p) => ({ value: p.id, label: p.name }))]}
                onChange={(e) => {
                  item(n, { ownerId: e.currentTarget.value });
                }}
              />
              <TextField
                id={`open-${String(n)}-due`}
                label={t('cardLists.due')}
                type="date"
                value={o.due}
                onChange={(e) => {
                  item(n, { due: e.currentTarget.value });
                }}
              />
            </fieldset>
          ))}
          <div>
            <Button
              variant="secondary"
              onClick={() => {
                onChange({
                  ...lists,
                  openItems: [...lists.openItems, { question: '', ownerId: '', due: '' }],
                });
              }}
            >
              {t('cardLists.addOpen')}
            </Button>
          </div>
        </>
      )}
    </>
  );
}

/** The same lists once the card can no longer be edited. */
export function CardListsView(props: { lists: Lists }) {
  const { t } = useI18n();
  const staff = useStaff();
  const { stakeholders, openItems, noOpenItems } = props.lists;
  return (
    <>
      <h3>{t('cardLists.people')}</h3>
      <ul>
        {stakeholders.map((s, n) => (
          <li key={n}>
            <strong>{t(`cardLists.role.${s.role as (typeof ROLES)[number]}`)}</strong>:{' '}
            {[s.name, s.title, s.email, s.phone, s.language, s.canApprove].filter(Boolean).join(' · ')}
          </li>
        ))}
      </ul>
      {stakeholders.length === 0 ? <p className="ocs-muted">{t('cardLists.notFilled')}</p> : null}
      <h3>{t('cardLists.open')}</h3>
      <ul>
        {openItems.map((o, n) => (
          <li key={n}>
            {o.question} · {staff.find((p) => p.id === o.ownerId)?.name ?? '—'} · <Day on={o.due} />
          </li>
        ))}
      </ul>
      {openItems.length === 0 ? (
        <p className="ocs-muted">{t(noOpenItems ? 'cardLists.noOpen' : 'cardLists.notFilled')}</p>
      ) : null}
    </>
  );
}
