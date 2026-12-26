// D-70: beside a step the client confirms, what the store's checklist says: how many items are settled and which are open.
// Once all are settled the checklist can stand as the proof. Beside "card complete" it is the site data the client answered
// (SOP-DEL-04 §3 step 4): it shows what is missing and holds nothing back.
import { Link } from '@tanstack/react-router';
import { Button, useI18n } from '@ocs/ui';
import type { StepChecklist } from '../api.ts';

/** A form just opened misses dozens of answers: name the first ones, count the rest. */
const NAMED = 6;

export function StepChecklistNote(props: {
  siteId: string;
  checklist: (StepChecklist & { readonly forms?: readonly string[] }) | null;
  /** The step is the site card. */
  card?: boolean;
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
        {t(props.card ? 'lifecycle.card.none' : 'lifecycle.checklist.none')} {link}
      </p>
    );
  const shownItems = (names: readonly string[]) =>
    names.length > NAMED
      ? t('lifecycle.checklist.more', {
          items: names.slice(0, NAMED).join(', '),
          count: String(names.length - NAMED),
        })
      : names.join(', ');
  const count = { settled: String(c.settled), total: String(c.total) };
  return (
    <p>
      {t(props.card ? 'lifecycle.card.count' : 'lifecycle.checklist.count', count)}{' '}
      {c.open.length > 0 ? (
        <>
          {t('lifecycle.checklist.missing', {
            items: shownItems(c.open.map((o) => (language === 'zh' ? o.labelZh : o.labelEn))),
          })}{' '}
          {link}
        </>
      ) : (
        <Button
          type="button"
          variant="secondary"
          onClick={() => {
            props.onUse(
              c.forms
                ? `${c.forms.join(', ')} in OCS: ${count.settled} of ${count.total} required questions answered`
                : `Checklist in OCS: ${count.settled} of ${count.total} items settled`,
            );
          }}
        >
          {t(props.card ? 'lifecycle.card.use' : 'lifecycle.checklist.use')}
        </Button>
      )}
    </p>
  );
}
