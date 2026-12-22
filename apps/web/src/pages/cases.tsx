// /cases — E6 / D-53 (mockups Cases, Case): staff list of cases, and the chosen case with its internal thread. Staff and
// R&D write under a team label; a comment is internal until a delivery person publishes it to the client, which needs
// the case open to the client with a client-facing title. OCS sends nothing outside OCS. Every string is an i18n key.
import { useEffect, useState } from 'react';
import {
  Button,
  Card,
  Form,
  FormMessage,
  LoadFailed,
  PageHeader,
  SelectField,
  TextArea,
  TextField,
  useI18n,
} from '@ocs/ui';
import {
  addCaseComment,
  loadCase,
  loadCases,
  loadCaseThread,
  openCaseToClient,
  publishCaseComment,
  type CaseComment,
  type CaseDetail,
  type CaseRow,
} from '../api.ts';
import { OpenCase } from './open-case.tsx';

type Outcome = 'ok' | 'forbidden' | 'invalid' | 'failed';
const TEAMS = ['delivery', 'platform', 'algorithms', 'firmware', 'testing'] as const;

export function CasesPage() {
  const { t } = useI18n();
  const [rows, setRows] = useState<CaseRow[] | 'forbidden' | 'failed' | null>(null);
  // The top-bar search opens a case with ?case=<id> (Vlad, 22 Dec).
  const [chosen, setChosen] = useState<string | null>(
    () => new URLSearchParams(window.location.search).get('case') ?? null,
  );
  const [opened, setOpened] = useState(0);
  useEffect(() => {
    loadCases().then(
      (r) => {
        setRows(r ?? 'forbidden');
      },
      () => {
        setRows('failed');
      },
    );
  }, [chosen, opened]);
  return (
    <>
      <PageHeader eyebrow={`/ ${t('cases.title')}`} title={t('cases.title')} />
      <Card>
        {rows === null ? <p>{t('common.loading')}</p> : null}
        {rows === 'forbidden' ? <p>{t('cases.noAccess')}</p> : null}
        {rows === 'failed' ? (
          <LoadFailed
            onRetry={() => {
              setOpened((n) => n + 1);
            }}
          />
        ) : null}
        {Array.isArray(rows) && rows.length === 0 ? <p>{t('cases.none')}</p> : null}
        {Array.isArray(rows) && rows.length > 0 ? (
          <table className="ocs-table">
            <thead>
              <tr>
                {(['number', 'client', 'caseTitle', 'priority', 'status', 'visibility'] as const).map((c) => (
                  <th key={c} scope="col">
                    {t(`cases.col.${c}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td>
                    <Button
                      variant="secondary"
                      onClick={() => {
                        setChosen(r.id);
                      }}
                    >
                      {r.number}
                    </Button>
                  </td>
                  <td>{r.clientCode}</td>
                  <td>{r.title}</td>
                  <td>{r.priority}</td>
                  <td>{t(`cases.status.${r.status}` as never)}</td>
                  <td>{t(`cases.visibility.${r.visibility}`)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : null}
      </Card>
      <Card title={t('cases.open.heading')} titleId="open-case">
        <OpenCase
          onOpened={() => {
            setOpened((n) => n + 1);
          }}
        />
      </Card>
      {chosen ? <CaseCard caseId={chosen} key={chosen} /> : null}
    </>
  );
}

function CaseCard(props: { caseId: string }) {
  const { t } = useI18n();
  const [c, setCase] = useState<CaseDetail | null>(null);
  const [thread, setThread] = useState<CaseComment[]>([]);
  const [reload, setReload] = useState(0);
  const [broken, setBroken] = useState(false);
  const [team, setTeam] = useState<string>('delivery');
  const [body, setBody] = useState('');
  const [clientTitle, setClientTitle] = useState('');
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  useEffect(() => {
    Promise.all([loadCase(props.caseId), loadCaseThread(props.caseId)]).then(
      ([d, m]) => {
        setCase(d ?? null);
        setThread(m ?? []);
        setBroken(false);
      },
      () => {
        setBroken(true);
      },
    );
  }, [props.caseId, reload]);
  const run = async (write: () => Promise<Outcome>) => {
    setOutcome(null);
    try {
      const r = await write();
      setOutcome(r);
      if (r === 'ok') setReload((n) => n + 1);
    } catch {
      setOutcome('failed');
    }
  };
  if (broken)
    return (
      <LoadFailed
        onRetry={() => {
          setReload((n) => n + 1);
        }}
      />
    );
  if (!c) return null;
  const shared = c.visibility === 'client';
  return (
    <Card title={`${c.number} · ${c.title}`} titleId="case-card">
      <p>
        {t('cases.summary', {
          priority: c.priority,
          status: t(`cases.status.${c.status}` as never),
          eta: c.eta ?? '—',
        })}
      </p>
      {shared ? (
        <p>{t('cases.sharedAs', { title: c.clientTitle ?? '' })}</p>
      ) : (
        <Form
          onSubmit={() =>
            run(async () => {
              const r = await openCaseToClient(c.id, clientTitle.trim());
              if (r === 'ok') setClientTitle('');
              return r;
            })
          }
        >
          <TextField
            id="case-client-title"
            label={t('cases.clientTitle')}
            value={clientTitle}
            onChange={(e) => {
              setClientTitle(e.currentTarget.value);
            }}
          />
          <Button type="submit" variant="secondary">
            {t('cases.openToClient')}
          </Button>
        </Form>
      )}
      <h3>{t('cases.thread')}</h3>
      {thread.length === 0 ? <p>{t('cases.noComments')}</p> : null}
      <ul aria-label={t('cases.thread')}>
        {thread.map((m) => (
          <li key={m.id}>
            <strong>{m.team ? t(`cases.team.${m.team}` as never) : t('cases.fromClient')}</strong> {m.body}{' '}
            <em>{m.audience === 'client' ? t('cases.shown') : t('cases.internal')}</em>{' '}
            {m.audience === 'internal' && shared ? (
              <Button variant="secondary" onClick={() => void run(() => publishCaseComment(m.id))}>
                {t('cases.publish')}
              </Button>
            ) : null}
          </li>
        ))}
      </ul>
      <Form
        onSubmit={() =>
          run(async () => {
            const r = await addCaseComment(c.id, { team, body: body.trim() });
            if (r === 'ok') setBody('');
            return r;
          })
        }
      >
        <SelectField
          id="case-team"
          label={t('cases.asTeam')}
          value={team}
          options={TEAMS.map((x) => ({ value: x, label: t(`cases.team.${x}`) }))}
          onChange={(e) => {
            setTeam(e.currentTarget.value);
          }}
        />
        <TextArea
          id="case-comment"
          label={t('cases.comment')}
          value={body}
          onChange={(e) => {
            setBody(e.currentTarget.value);
          }}
        />
        <Button type="submit">{t('cases.addComment')}</Button>
      </Form>
      {outcome ? (
        <FormMessage tone={outcome === 'ok' ? 'ok' : 'error'}>{t(`cases.outcome.${outcome}`)}</FormMessage>
      ) : null}
    </Card>
  );
}
