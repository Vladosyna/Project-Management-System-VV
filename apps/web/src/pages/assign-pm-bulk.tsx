// Vlad (22 Dec): on Projects, a director names one project manager for the chosen stores. Stores that
// already have a PM stay as they are unless the box is ticked; the button says how many stores will change.
import { useState } from 'react';
import { Button, FormMessage, Icon, useI18n } from '@ocs/ui';
import { savePmBulk, type StaffMember } from '../api.ts';

export function AssignPmBulk(props: {
  siteIds: readonly string[];
  pmOf: ReadonlyMap<string, string | null>;
  staff: readonly StaffMember[];
  onDone: () => void;
}) {
  const { t } = useI18n();
  const [pmId, setPmId] = useState('');
  const [replace, setReplace] = useState(false);
  const [done, setDone] = useState<{ assigned: number; skipped: number } | 'failed' | null>(null);
  const change = props.siteIds.filter((id) => {
    const now = props.pmOf.get(id) ?? null;
    return now !== pmId && (now === null || replace);
  });
  const submit = async () => {
    setDone(null);
    try {
      const r = await savePmBulk(props.siteIds, pmId, replace);
      setDone(r ?? 'failed');
      if (r) {
        setReplace(false);
        props.onDone();
      }
    } catch {
      setDone('failed');
    }
  };
  return (
    <form
      className="ocs-row"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <span className="ocs-filter ocs-select">
        <select
          className="ui-table"
          aria-label={t('site.pm')}
          value={pmId}
          onChange={(e) => {
            setPmId(e.currentTarget.value);
            setDone(null);
          }}
        >
          <option value="">{t('projects.pm.choose')}</option>
          {props.staff.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <Icon name="down" size={14} />
      </span>
      {props.siteIds.some((id) => props.pmOf.get(id)) ? (
        <label className="ocs-row">
          <input
            type="checkbox"
            checked={replace}
            onChange={(e) => {
              setReplace(e.currentTarget.checked);
            }}
          />
          {t('projects.pm.replace')}
        </label>
      ) : null}
      <Button type="submit" size="sm" disabled={pmId === '' || change.length === 0}>
        {t('projects.pm.assign', { count: String(pmId === '' ? 0 : change.length) })}
      </Button>
      {done === 'failed' ? <FormMessage tone="error">{t('site.pm.failed')}</FormMessage> : null}
      {done && done !== 'failed' ? (
        <FormMessage tone="ok">
          {t('projects.pm.done', { assigned: String(done.assigned), skipped: String(done.skipped) })}
        </FormMessage>
      ) : null}
    </form>
  );
}
