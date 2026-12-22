// Actions tab of a project (E5 AC1, D-36 — Vlad 23 Nov: "leave a task in a project for a specific PM and track it to
// done"): the open actions with owner, due date and overdue mark; a new task for a staff member; Done for the
// owner, a director or a PM. The API decides who may do what; this tab only shows its answer.
import { useEffect, useState } from 'react';
import {
  Button,
  CheckboxGroup,
  Form,
  FormMessage,
  SelectField,
  TextField,
  useI18n,
  WorkList,
  type WorkRow,
} from '@ocs/ui';
import {
  chooseNextStep,
  completeActionOf,
  createSiteAction,
  loadSiteActions,
  loadStaff,
  type OpenAction,
  type StaffMember,
} from '../api.ts';
import { nextStepOf } from '../next-step.ts';
import { workList, type WorkItem } from '../work-list.ts';
import { useWorkRow } from '../work-row.tsx';

type Outcome = 'ok' | 'forbidden' | 'invalid' | 'failed';

export function SiteActions(props: {
  siteId: string;
  /** A director or PM chooses the next step (D-69). */
  canChoose: boolean;
  onChange?: () => void;
}) {
  const { t } = useI18n();
  const [actions, setActions] = useState<OpenAction[] | null>(null);
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [version, setVersion] = useState(0);
  const [title, setTitle] = useState('');
  const [owner, setOwner] = useState('');
  const [due, setDue] = useState('');
  const [asNext, setAsNext] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);

  useEffect(() => {
    loadSiteActions(props.siteId).then(setActions, () => {
      setActions([]);
    });
  }, [props.siteId, version]);
  useEffect(() => {
    loadStaff().then(
      (s) => {
        setStaff(s);
        setOwner((o) => o || (s[0]?.id ?? ''));
      },
      () => {
        setStaff([]);
      },
    );
  }, []);

  const run = async (write: () => Promise<'ok' | 'forbidden' | 'invalid'>) => {
    setOutcome(null);
    try {
      const r = await write();
      setOutcome(r);
      if (r === 'ok') {
        setVersion((v) => v + 1);
        props.onChange?.();
      }
      return r;
    } catch {
      setOutcome('failed');
      return 'failed';
    }
  };
  const create = async () => {
    if (
      (await run(() =>
        createSiteAction(props.siteId, {
          title,
          owner: { userId: owner },
          due,
          ...(asNext ? { nextStep: true } : {}),
        }),
      )) === 'ok'
    ) {
      setTitle('');
      setDue('');
      setAsNext(false);
    }
  };

  const row = useWorkRow((id) => void run(() => completeActionOf(id)));
  const current = nextStepOf(actions ?? []);
  /** The next step says so; any other task can become it. */
  const line = (x: WorkItem): WorkRow => {
    const base = row(x, actions?.find((a) => a.id === x.id)?.owner.name ?? undefined);
    if (x.id === current?.id)
      return { ...base, meta: [<strong key="next">{t('store.nextStep')}</strong>, ...base.meta] };
    if (!props.canChoose || x.kind === 'alert') return base;
    return {
      ...base,
      action: (
        <>
          <Button
            size="sm"
            variant="quiet"
            aria-label={`${t('store.nextStep.make')}: ${x.title}`}
            onClick={() => void run(() => chooseNextStep(x.id))}
          >
            {t('store.nextStep.make')}
          </Button>
          {base.action}
        </>
      ),
    };
  };
  return (
    <>
      {actions === null ? <p>{t('common.loading')}</p> : null}
      {actions?.length === 0 ? <p>{t('site.noActions')}</p> : null}
      <WorkList
        label={t('site.tab.actions')}
        rows={workList(new Date().toISOString().slice(0, 10), {
          actions: (actions ?? []).map((a) => ({ ...a, projectId: null })),
          atRisk: [],
          cases: [],
        }).map(line)}
      />
      <Form onSubmit={create}>
        <h3>{t('task.new')}</h3>
        <TextField
          id="task-title"
          label={t('task.title')}
          value={title}
          onChange={(e) => {
            setTitle(e.currentTarget.value);
          }}
        />
        <SelectField
          id="task-owner"
          label={t('task.owner')}
          value={owner}
          options={staff.map((s) => ({ value: s.id, label: s.name }))}
          onChange={(e) => {
            setOwner(e.currentTarget.value);
          }}
        />
        <TextField
          id="task-due"
          type="date"
          label={t('task.due')}
          value={due}
          onChange={(e) => {
            setDue(e.currentTarget.value);
          }}
        />
        {props.canChoose ? (
          <CheckboxGroup
            legend={t('store.nextStep')}
            options={[{ id: 'next', label: t('store.nextStep.asNew') }]}
            value={asNext ? ['next'] : []}
            onChange={(v) => {
              setAsNext(v.includes('next'));
            }}
          />
        ) : null}
        <div>
          <Button type="submit">{t('task.create')}</Button>
        </div>
      </Form>
      {outcome ? (
        <FormMessage tone={outcome === 'ok' ? 'ok' : 'error'}>{t(`task.outcome.${outcome}`)}</FormMessage>
      ) : null}
    </>
  );
}
