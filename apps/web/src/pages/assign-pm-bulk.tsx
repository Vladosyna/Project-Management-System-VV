// Vlad (22 Dec): on Projects, a director names one project manager for the chosen stores. Stores that
// already have a PM stay as they are unless the box is ticked; the button says how many stores will change.
import { useState } from 'react';
import { Button, FormMessage, Icon, useI18n } from '@ocs/ui';
import { saveEngineer, saveExtraPm, savePmBulk, type StaffMember } from '../api.ts';

export function AssignPmBulk(props: {
  siteIds: readonly string[];
  pmOf: ReadonlyMap<string, string | null>;
  besideOf: ReadonlyMap<string, readonly string[]>;
  engineerOf: ReadonlyMap<string, string | null>;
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
  // D-89: the same person beside the main PM of the chosen stores, or off them.
  const isBeside = (id: string) => (props.besideOf.get(id) ?? []).includes(pmId);
  const adds = props.siteIds.filter((id) => pmId !== '' && props.pmOf.get(id) !== pmId && !isBeside(id));
  const removes = props.siteIds.filter((id) => pmId !== '' && isBeside(id));
  const beside = async (ids: readonly string[], on: boolean) => {
    const r = await saveExtraPm(ids, pmId, on).catch(() => null);
    setDone(r ? { assigned: r.changed, skipped: props.siteIds.length - r.changed } : 'failed');
    if (r) props.onDone();
  };
  // D-98: the same person as the engineer of the chosen stores; another engineer stays unless the box is ticked.
  const engineers = props.siteIds.filter((id) => {
    const now = props.engineerOf.get(id) ?? null;
    return pmId !== '' && now !== pmId && (now === null || replace);
  });
  const engineer = async () => {
    const r = await saveEngineer(props.siteIds, pmId, replace).catch(() => null);
    setDone(r ?? 'failed');
    if (r) props.onDone();
  };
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
      {props.siteIds.some((id) => props.pmOf.get(id) ?? props.engineerOf.get(id)) ? (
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
      <Button
        size="sm"
        variant="secondary"
        disabled={adds.length === 0}
        onClick={() => void beside(adds, true)}
      >
        {t('projects.pm.beside', { count: String(adds.length) })}
      </Button>
      <Button size="sm" variant="secondary" disabled={engineers.length === 0} onClick={() => void engineer()}>
        {t('projects.engineer.assign', { count: String(engineers.length) })}
      </Button>
      {removes.length > 0 ? (
        <Button size="sm" variant="secondary" onClick={() => void beside(removes, false)}>
          {t('projects.pm.takeOff', { count: String(removes.length) })}
        </Button>
      ) : null}
      {done === 'failed' ? <FormMessage tone="error">{t('site.pm.failed')}</FormMessage> : null}
      {done && done !== 'failed' ? (
        <FormMessage tone="ok">
          {t('projects.pm.done', { assigned: String(done.assigned), skipped: String(done.skipped) })}
        </FormMessage>
      ) : null}
    </form>
  );
}
