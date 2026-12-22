// Vlad (22 Dec): on Projects, a director names one project manager for every store the filters show. Stores that
// already have a PM stay as they are unless the box is ticked; the button says how many stores will change.
import { useState } from 'react';
import { Button, Card, CheckboxGroup, Form, FormMessage, SelectField, useI18n } from '@ocs/ui';
import { savePmBulk, type StaffMember } from '../api.ts';

export function AssignPmBulk(props: {
  siteIds: readonly string[];
  pmOf: ReadonlyMap<string, string | null>;
  staff: readonly StaffMember[];
  onDone: () => void;
}) {
  const { t } = useI18n();
  const [pmId, setPmId] = useState('');
  const [replace, setReplace] = useState<string[]>([]);
  const [done, setDone] = useState<{ assigned: number; skipped: number } | 'failed' | null>(null);
  const change = props.siteIds.filter((id) => {
    const now = props.pmOf.get(id) ?? null;
    return now !== pmId && (now === null || replace.length > 0);
  });
  const submit = async () => {
    setDone(null);
    try {
      const r = await savePmBulk(props.siteIds, pmId, replace.length > 0);
      setDone(r ?? 'failed');
      if (r) {
        setReplace([]);
        props.onDone();
      }
    } catch {
      setDone('failed');
    }
  };
  return (
    <Card title={t('projects.pm.title')} titleId="projects-pm">
      <p>{t('projects.pm.intro', { count: String(props.siteIds.length) })}</p>
      <Form onSubmit={submit}>
        <SelectField
          id="projects-pm-person"
          label={t('site.pm')}
          value={pmId}
          options={[
            { value: '', label: t('projects.pm.choose') },
            ...props.staff.map((s) => ({ value: s.id, label: s.name })),
          ]}
          onChange={(e) => {
            setPmId(e.currentTarget.value);
            setDone(null);
          }}
        />
        <CheckboxGroup
          legend={t('projects.pm.existing')}
          options={[{ id: 'replace', label: t('projects.pm.replace') }]}
          value={replace}
          onChange={setReplace}
        />
        <Button type="submit" disabled={pmId === '' || change.length === 0}>
          {t('projects.pm.assign', { count: String(pmId === '' ? 0 : change.length) })}
        </Button>
        {done === 'failed' ? <FormMessage tone="error">{t('site.pm.failed')}</FormMessage> : null}
        {done && done !== 'failed' ? (
          <FormMessage tone="ok">
            {t('projects.pm.done', { assigned: String(done.assigned), skipped: String(done.skipped) })}
          </FormMessage>
        ) : null}
      </Form>
    </Card>
  );
}
