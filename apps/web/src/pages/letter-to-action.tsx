// E7 AC3: a letter of the inbox becomes a task: store, what to do, one owner and a day (SOP-DEL-03).
import { useEffect, useState } from 'react';
import { Button, Form, SelectField, TextField, useI18n } from '@ocs/ui';
import { loadStaff, type SiteSummary, type StaffMember } from '../api.ts';
import { loadPart } from '../load-part.ts';

export function LetterToAction(props: {
  sites: readonly SiteSummary[];
  start: { siteId: string; title: string };
  onSave: (body: Record<string, unknown>) => Promise<void>;
}) {
  const { t } = useI18n();
  const [staff, setStaff] = useState<readonly StaffMember[]>([]);
  const [entry, setEntry] = useState({ ...props.start, ownerId: '', due: '' });
  useEffect(() => {
    void loadPart(loadStaff(), []).then((r) => {
      setStaff(r.value);
    });
  }, []);
  const set = (key: keyof typeof entry) => (e: { currentTarget: { value: string } }) => {
    const { value } = e.currentTarget;
    setEntry((x) => ({ ...x, [key]: value }));
  };
  const { siteId, title, ownerId, due } = entry;
  return (
    <Form onSubmit={() => props.onSave({ siteId, title: title.trim(), owner: { userId: ownerId }, due })}>
      <SelectField
        id="mail-task-site"
        label={t('caseMail.task.store')}
        required
        value={siteId}
        options={[
          { value: '', label: '—' },
          ...props.sites.map((s) => ({ value: s.id, label: `${s.projectId} · ${s.name}` })),
        ]}
        onChange={set('siteId')}
      />
      <TextField
        id="mail-task-title"
        label={t('caseMail.task.what')}
        required
        maxLength={300}
        value={title}
        onChange={set('title')}
      />
      <SelectField
        id="mail-task-owner"
        label={t('site.actionOwner')}
        required
        value={ownerId}
        options={[{ value: '', label: '—' }, ...staff.map((s) => ({ value: s.id, label: s.name }))]}
        onChange={set('ownerId')}
      />
      <TextField
        id="mail-task-due"
        type="date"
        label={t('site.actionDue')}
        required
        value={due}
        onChange={set('due')}
      />
      <Button type="submit">{t('caseMail.task.save')}</Button>
    </Form>
  );
}
