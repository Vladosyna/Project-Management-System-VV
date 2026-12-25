// One line of work on Today, for my list and the team's (D-69): the state in a word, the place, the source, the date.
import { Link } from '@tanstack/react-router';
import { Button, SourceTag, useI18n, type SourceIcon, type WorkRow } from '@ocs/ui';
import { alertText, ruleOf } from './alert-text.ts';
import type { OpenAction } from './api.ts';
import { dayLabel } from './dates.ts';
import { sourceLabel } from './source.ts';
import type { WorkItem } from './work-list.ts';

const ICONS: Readonly<Record<string, SourceIcon>> = {
  mail: 'mail',
  dingtalk: 'chat',
  comment: 'chat',
  meeting: 'meeting',
};
export const sourceIcon = (kind: string): SourceIcon => ICONS[kind] ?? 'person';
const DAY_MS = 86_400_000;

export function Source(props: { source: OpenAction['source'] }) {
  const { t } = useI18n();
  if (ruleOf(props.source))
    return (
      <Link className="ocs-source" to="/guide/$chapter" params={{ chapter: '10-rules' }} hash="102-alerts">
        <Tag source={props.source} />
      </Link>
    );
  return <Tag source={props.source} />;
}

function Tag(props: { source: OpenAction['source'] }) {
  const { t } = useI18n();
  return <SourceTag kind={sourceIcon(props.source.kind)}>{sourceLabel(t, props.source)}</SourceTag>;
}

export function useWorkRow(onDone: (id: string) => void) {
  const { t, language } = useI18n();
  const today = new Date().toISOString().slice(0, 10);
  const due = (date: string | null) => {
    if (date === null) return t('today.noDue');
    const late = Math.round((Date.parse(today) - Date.parse(date)) / DAY_MS);
    return late === 1
      ? t('today.lateOne')
      : late > 0
        ? t('today.late', { days: String(late) })
        : dayLabel(date, language);
  };
  const state = (x: WorkItem): Pick<WorkRow, 'tone' | 'state'> => {
    if (x.overdue) return { tone: 'breach', state: t('status.breach') };
    if (x.kind === 'store') return { tone: 'risk', state: t('status.risk') };
    if (x.kind === 'case')
      return {
        tone: x.priority === 'P0' ? 'escalated' : x.priority === 'P1' ? 'risk' : 'wait',
        state: t('today.case', { priority: x.priority ?? '' }),
      };
    return { tone: 'wait', state: t(x.group === 'later' ? 'today.group.later' : 'today.soon') };
  };
  const words = (x: WorkItem) => (x.source ? alertText(t, language, { ...x, source: x.source }) : x.title);
  return (x: WorkItem, owner?: string): WorkRow => ({
    key: x.key,
    ...state(x),
    title:
      x.kind === 'case' ? (
        <Link to="/cases" search={{ case: x.id }}>
          {x.title}
        </Link>
      ) : x.kind === 'store' ? (
        <Link to="/sites/$siteId/$tab" params={{ siteId: x.id, tab: 'lifecycle' }}>
          {t(x.overdue ? 'today.newDate' : 'today.confirmReadiness', { store: x.title })}
        </Link>
      ) : (
        words(x)
      ),
    meta: [x.projectId, owner, x.source ? <Source source={x.source} /> : null].filter(Boolean),
    due: due(x.date),
    ...(x.kind === 'action' || x.kind === 'alert'
      ? {
          action: (
            <Button
              size="sm"
              aria-label={`${t('task.done')}: ${words(x)}`}
              onClick={() => {
                onDone(x.id);
              }}
            >
              {t('task.done')}
            </Button>
          ),
        }
      : {}),
  });
}
