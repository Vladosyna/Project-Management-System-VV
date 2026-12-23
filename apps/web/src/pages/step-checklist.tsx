// D-70: beside a step the client confirms, what the store's checklist says: how many items are settled and which are open.
// Once all are settled the checklist can stand as the proof.
import { Link } from '@tanstack/react-router';
import { Button, useI18n } from '@ocs/ui';
import type { StepChecklist } from '../api.ts';

export function StepChecklistNote(props: {
  siteId: string;
  checklist: StepChecklist | null;
  onUse: (evidence: string) => void;
}) {
  const { t, language } = useI18n();
  const c = props.checklist;
  const link = (
    <Link to="/sites/$siteId/$tab" params={{ siteId: props.siteId, tab: 'forms' }}>
      {t('lifecycle.checklist.open')}
    </Link>
  );
  if (!c)
    return (
      <p>
        {t('lifecycle.checklist.none')} {link}
      </p>
    );
  const count = { settled: String(c.settled), total: String(c.total) };
  return (
    <p>
      {t('lifecycle.checklist.count', count)}{' '}
      {c.open.length > 0 ? (
        <>
          {t('lifecycle.checklist.missing', {
            items: c.open.map((o) => (language === 'zh' ? o.labelZh : o.labelEn)).join(', '),
          })}{' '}
          {link}
        </>
      ) : (
        <Button
          type="button"
          variant="secondary"
          onClick={() => {
            props.onUse(`Checklist in OCS: ${count.settled} of ${count.total} items settled`);
          }}
        >
          {t('lifecycle.checklist.use')}
        </Button>
      )}
    </p>
  );
}
