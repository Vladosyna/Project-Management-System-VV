// One checklist item (D-70): in place with evidence, later with a date (blocking or not), or not applicable with the
// reason. Saved with the button, once what the choice needs is filled in; the API checks it again.
import { useEffect, useState } from 'react';
import { Button, SelectField, TextField, useI18n } from '@ocs/ui';
import { checklistEntry, checklistValue, CHECKLIST_CHOICES, type ChecklistEntry } from '../market-input.ts';

export function ChecklistInput(props: {
  id: string;
  label: string;
  value: unknown;
  onSave: (value: unknown) => Promise<void>;
}) {
  const { t } = useI18n();
  const saved = JSON.stringify(checklistEntry(props.value));
  const [entry, setEntry] = useState<ChecklistEntry>(checklistEntry(props.value));
  useEffect(() => {
    setEntry(JSON.parse(saved) as ChecklistEntry);
  }, [saved]);
  const set = (more: Partial<ChecklistEntry>) => {
    setEntry({ ...entry, ...more });
  };
  const { choice } = entry;
  const next = checklistValue(entry);
  const later = choice === 'later' || choice === 'later_blocks';
  return (
    <div className="ocs-stack">
      <SelectField
        id={props.id}
        label={props.label}
        value={choice}
        options={[
          { value: '', label: t('mi.choose') },
          ...CHECKLIST_CHOICES.map((c) => ({ value: c, label: t(`mi.value.${c}`) })),
        ]}
        onChange={(e) => {
          set({ choice: CHECKLIST_CHOICES.find((c) => c === e.currentTarget.value) ?? '' });
        }}
      />
      {later ? (
        <TextField
          id={`${props.id}-on`}
          type="date"
          label={t('mi.laterOn')}
          value={entry.on}
          onChange={(e) => {
            set({ on: e.currentTarget.value });
          }}
        />
      ) : null}
      {choice === 'true' || choice === 'na' ? (
        <TextField
          id={`${props.id}-text`}
          label={t(choice === 'na' ? 'mi.naReason' : 'mi.evidence')}
          {...(choice === 'true' ? { hint: t('mi.evidenceHint') } : {})}
          value={entry.text}
          onChange={(e) => {
            set({ text: e.currentTarget.value });
          }}
        />
      ) : null}
      {JSON.stringify(entry) !== saved && choice !== '' ? (
        <div>
          <Button type="button" disabled={next === undefined} onClick={() => void props.onSave(next)}>
            {t('mi.saveItem')}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
