// Decisions → Questions (I12, D-58): what somebody has to decide, the reader's own first, then by due date; the answer with
// its reason stays on the list. Asking takes a question, its options, who decides and by when. Staff only.
import { Link } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import {
  Button,
  Card,
  Form,
  FormMessage,
  LoadFailed,
  SelectField,
  StatusChip,
  TextArea,
  TextField,
  useI18n,
} from '@ocs/ui';
import {
  answerQuestion,
  askQuestion,
  loadQuestions,
  withdrawQuestion,
  type ClientSummary,
  type DecisionQuestion,
  type SiteSummary,
  type StaffMember,
} from '../api.ts';
import { dayLabel } from '../dates.ts';

type Outcome = 'ok' | 'forbidden' | 'invalid' | 'failed';
const EMPTY = { question: '', context: '', options: '', deciderId: '', due: '', clientId: '', siteId: '' };

interface Lists {
  clients: readonly ClientSummary[];
  sites: readonly SiteSummary[];
  staff: readonly StaffMember[];
}

/** `code`: only the questions of this client; empty for all. */
export function DecisionQuestions(props: Lists & { code: string }) {
  const { t } = useI18n();
  const [rows, setRows] = useState<DecisionQuestion[] | 'failed' | null>(null);
  const [version, setVersion] = useState(0);
  const reload = () => {
    setVersion((n) => n + 1);
  };
  useEffect(() => {
    loadQuestions().then(setRows, () => {
      setRows('failed');
    });
  }, [version]);
  if (rows === null) return <p>{t('common.loading')}</p>;
  if (rows === 'failed') return <LoadFailed onRetry={reload} />;
  const mine = rows.filter((r) => !props.code || r.clientCode === props.code);
  const open = mine.filter((r) => r.status === 'open').sort((a, b) => Number(b.forMe) - Number(a.forMe));
  const closed = mine.filter((r) => r.status !== 'open').slice(0, 50);
  return (
    <>
      {open.length === 0 ? <p>{t('questions.none')}</p> : null}
      {open.map((q) => (
        <Question key={q.id} q={q} onDone={reload} />
      ))}
      <Ask {...props} onDone={reload} />
      {closed.length === 0 ? null : (
        <Card title={t('questions.closed')} titleId="questions-closed">
          <ul className="ocs-facts ui-table">
            {closed.map((q) => (
              <li key={q.id}>
                <span>
                  {q.question}{' '}
                  <StatusChip tone={q.status === 'decided' ? 'ok' : 'wait'}>
                    {q.answer ?? t('questions.withdrawn')}
                  </StatusChip>{' '}
                  {q.reason}
                </span>
                <About q={q} />
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}

/** Where it belongs, who decides and by when (or when it was decided). */
function About({ q }: { q: DecisionQuestion }) {
  const { t, language } = useI18n();
  return (
    <span className="ui-caption ocs-muted">
      {q.siteId ? (
        <Link className="ui-code" to="/sites/$siteId" params={{ siteId: q.siteId }}>
          {q.projectId}
        </Link>
      ) : (
        q.clientCode
      )}{' '}
      {t('questions.about', {
        decider: q.decider.name ?? '—',
        asked: q.askedBy.name ?? '—',
        day: dayLabel(q.closedOn ?? q.due, language),
      })}
    </span>
  );
}

function Question({ q, onDone }: { q: DecisionQuestion; onDone: () => void }) {
  const { t } = useI18n();
  const [answer, setAnswer] = useState('');
  const [reason, setReason] = useState('');
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const run = async (write: () => Promise<Outcome>) => {
    if (reason.trim().length < 3) {
      setOutcome('invalid');
      return;
    }
    const r = await write().catch(() => 'failed' as const);
    setOutcome(r);
    if (r === 'ok') onDone();
  };
  return (
    <Card
      title={q.question}
      titleId={`question-${q.id}`}
      aside={
        q.overdue ? (
          <StatusChip tone="breach">{t('questions.overdue')}</StatusChip>
        ) : q.forMe ? (
          <StatusChip tone="progress">{t('questions.forMe')}</StatusChip>
        ) : null
      }
    >
      <About q={q} />
      {q.context ? <p>{q.context}</p> : null}
      <Form onSubmit={() => (answer ? run(() => answerQuestion(q.id, answer, reason.trim())) : undefined)}>
        <fieldset disabled={!q.forMe}>
          <legend>{t('questions.options')}</legend>
          {q.options.map((o) => (
            <label key={o}>
              <input
                type="radio"
                name={`answer-${q.id}`}
                checked={answer === o}
                onChange={() => {
                  setAnswer(o);
                }}
              />{' '}
              {o}
            </label>
          ))}
        </fieldset>
        <TextField
          id={`reason-${q.id}`}
          label={t('questions.reason')}
          value={reason}
          onChange={(e) => {
            setReason(e.currentTarget.value);
          }}
        />
        {q.forMe ? (
          <Button type="submit" disabled={!answer}>
            {t('questions.decide')}
          </Button>
        ) : null}
        <Button variant="quiet" onClick={() => void run(() => withdrawQuestion(q.id, reason.trim()))}>
          {t('questions.withdraw')}
        </Button>
      </Form>
      {outcome && outcome !== 'ok' ? (
        <FormMessage tone="error">{t(`questions.outcome.${outcome}`)}</FormMessage>
      ) : null}
    </Card>
  );
}

function Ask(props: Lists & { onDone: () => void }) {
  const { t } = useI18n();
  const [form, setForm] = useState(EMPTY);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const set = (key: keyof typeof EMPTY) => (e: { currentTarget: { value: string } }) => {
    setForm({ ...form, [key]: e.currentTarget.value, ...(key === 'clientId' ? { siteId: '' } : {}) });
  };
  const ask = async () => {
    const { options, context, clientId, siteId, ...rest } = form;
    const input = {
      ...rest,
      options: options
        .split('\n')
        .map((o) => o.trim())
        .filter((o) => o !== ''),
      ...(context.trim() ? { context } : {}),
      ...(clientId ? { clientId } : {}),
      ...(siteId ? { siteId } : {}),
    };
    const r = await askQuestion(input).catch(() => 'failed' as const);
    setOutcome(r);
    if (r === 'ok') {
      setForm(EMPTY);
      props.onDone();
    }
  };
  const none = { value: '', label: '—' };
  const stores = props.sites.filter((s) => s.clientId === form.clientId);
  return (
    <Card title={t('questions.ask')} titleId="questions-ask">
      <Form onSubmit={ask}>
        <TextField
          id="q-question"
          label={t('questions.question')}
          value={form.question}
          onChange={set('question')}
        />
        <TextArea
          id="q-options"
          label={t('questions.optionsHint')}
          value={form.options}
          onChange={set('options')}
        />
        <TextArea
          id="q-context"
          label={t('questions.context')}
          value={form.context}
          onChange={set('context')}
        />
        <SelectField
          id="q-decider"
          label={t('questions.decider')}
          value={form.deciderId}
          options={[none, ...props.staff.map((s) => ({ value: s.id, label: s.name }))]}
          onChange={set('deciderId')}
        />
        <TextField id="q-due" type="date" label={t('questions.due')} value={form.due} onChange={set('due')} />
        <SelectField
          id="q-client"
          label={t('questions.client')}
          value={form.clientId}
          options={[
            none,
            ...props.clients.map((c) => ({ value: c.id, label: `${c.shortCode} — ${c.name}` })),
          ]}
          onChange={set('clientId')}
        />
        {form.clientId ? (
          <SelectField
            id="q-site"
            label={t('questions.store')}
            value={form.siteId}
            options={[none, ...stores.map((s) => ({ value: s.id, label: `${s.projectId} · ${s.name}` }))]}
            onChange={set('siteId')}
          />
        ) : null}
        <Button type="submit">{t('questions.ask')}</Button>
      </Form>
      {outcome ? (
        <FormMessage tone={outcome === 'ok' ? 'ok' : 'error'}>
          {t(`questions.outcome.${outcome}`)}
        </FormMessage>
      ) : null}
    </Card>
  );
}
