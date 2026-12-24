// /case-mail — E7 AC2–AC3: letters that no tag or thread led to a case. A person puts each into a case, or says why it is not
// about one. Staff only; OCS answers nobody. CaseLetters shows the letters of one case in its panel.
import { useEffect, useState } from 'react';
import {
  Button,
  DataTable,
  Form,
  FormMessage,
  LoadFailed,
  PageHeader,
  SelectField,
  StatusChip,
  TextField,
  useI18n,
} from '@ocs/ui';
import {
  installerWrite,
  loadCaseLetters,
  loadCases,
  loadMailInbox,
  loadPortfolio,
  type CaseLetter,
  type CaseRow,
  type InboxLetter,
  type SiteSummary,
} from '../api.ts';
import { withBase } from '../base-path.ts';
import { dayLabel } from '../dates.ts';
import { plainSubject, suggestFor } from '../mail-suggest.ts';
import { loadPart } from '../load-part.ts';
import { CASE_TABS, SectionTabs } from '../section-tabs.tsx';
import { WithPanel } from '../with-panel.tsx';
import { LetterToAction } from './letter-to-action.tsx';
import { OpenCase } from './open-case.tsx';

type Outcome = Awaited<ReturnType<typeof installerWrite>> | 'failed';
const sender = (m: CaseLetter) => (m.fromName ? `${m.fromName} <${m.fromAddress}>` : m.fromAddress);

/** The text as it came: plain text, line by line. HTML and pictures are never shown. */
function Letter({ m }: { m: CaseLetter }) {
  const { t, language } = useI18n();
  return (
    <>
      <p className="ocs-muted">{`${sender(m)} · ${dayLabel(m.sentAt.slice(0, 10), language)}`}</p>
      <p className="ocs-letter">{m.body}</p>
      {m.attachmentNames.length > 0 ? (
        <>
          <p className="ocs-muted">{t('caseMail.files')}</p>
          <ul className="ocs-lines">
            {m.attachmentNames.map((name, n) => {
              const kept = m.files.find((f) => f.position === n);
              return (
                <li key={n}>
                  {kept ? (
                    <a
                      href={withBase(`/api/case-mail/files/${kept.id}/content`)}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {name}
                    </a>
                  ) : (
                    <>
                      {name} <span className="ocs-muted">{t('caseMail.notKept')}</span>
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      ) : null}
    </>
  );
}

export function CaseLetters({ caseId }: { caseId: string }) {
  const { t } = useI18n();
  const [letters, setLetters] = useState<CaseLetter[] | 'failed'>([]);
  useEffect(() => {
    let here = true;
    loadCaseLetters(caseId).then(
      (l) => {
        if (here) setLetters(l ?? []);
      },
      () => {
        if (here) setLetters('failed');
      },
    );
    return () => {
      here = false;
    };
  }, [caseId]);
  if (letters === 'failed') return <FormMessage tone="error">{t('caseMail.lettersFailed')}</FormMessage>;
  if (letters.length === 0) return null;
  return (
    <details className="ocs-more">
      <summary>{t('caseMail.letters', { count: String(letters.length) })}</summary>
      {letters.map((m) => (
        <details key={m.id}>
          <summary>{`${t(`caseMail.${m.direction}`)}: ${m.subject || t('caseMail.noSubject')}`}</summary>
          <Letter m={m} />
        </details>
      ))}
    </details>
  );
}

export function CaseMailPage() {
  const { t, language } = useI18n();
  const [rows, setRows] = useState<InboxLetter[] | 'forbidden' | 'failed' | null>(null);
  const [cases, setCases] = useState<readonly CaseRow[]>([]);
  const [sites, setSites] = useState<readonly SiteSummary[]>([]);
  const [chosen, setChosen] = useState('');
  const [caseId, setCaseId] = useState('');
  const [reason, setReason] = useState('');
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [version, setVersion] = useState(0);
  const reload = () => {
    setVersion((n) => n + 1);
  };
  useEffect(() => {
    loadMailInbox().then(
      (r) => {
        setRows(r ?? 'forbidden');
      },
      () => {
        setRows('failed');
      },
    );
  }, [version]);
  useEffect(() => {
    void loadPart(loadCases(), undefined).then((r) => {
      setCases(r.value ?? []);
    });
  }, [version]);
  useEffect(() => {
    void loadPart(loadPortfolio(), undefined).then((r) => {
      setSites(r.value?.sites ?? []);
    });
  }, []);
  const show = (id: string) => {
    setChosen(id);
    setCaseId('');
    setReason('');
    setOutcome(null);
  };
  const decide = async (step: 'link' | 'dismiss' | 'action', body: Record<string, unknown>) => {
    const r = await installerWrite(`case-mail/${encodeURIComponent(chosen)}/${step}`, body).catch(
      () => 'failed' as const,
    );
    if (r === 'ok') show('');
    // Also after a refusal: a case just opened from the letter must be in the list to choose.
    reload();
    setOutcome(r);
  };
  const letter = Array.isArray(rows) ? rows.find((m) => m.id === chosen) : undefined;
  const hint = letter ? suggestFor(letter, cases, sites) : null;
  const caseName = (c: CaseRow) => `${c.number} · ${c.clientCode} · ${c.title}`;
  const said = outcome ? (
    <FormMessage tone={outcome === 'ok' ? 'ok' : 'error'}>{t(`caseMail.outcome.${outcome}`)}</FormMessage>
  ) : null;
  return (
    <>
      <PageHeader
        eyebrow={`/ ${t('cases.title')}`}
        title={t('caseMail.title')}
        {...(Array.isArray(rows) ? { count: rows.length } : {})}
      />
      <SectionTabs tabs={CASE_TABS} section="cases" />
      <p>{t('caseMail.intro')}</p>
      {rows === null ? <p>{t('common.loading')}</p> : null}
      {rows === 'forbidden' ? <p>{t('caseMail.noAccess')}</p> : null}
      {rows === 'failed' ? <LoadFailed onRetry={reload} /> : null}
      {letter ? null : said}
      {Array.isArray(rows) && rows.length === 0 ? <p>{t('caseMail.none')}</p> : null}
      {Array.isArray(rows) && rows.length > 0 ? (
        <WithPanel
          open={letter !== undefined}
          title={letter ? letter.subject || t('caseMail.noSubject') : ''}
          onClose={() => {
            show('');
          }}
          panel={
            letter ? (
              <>
                <Letter m={letter} />
                {said}
                {hint?.site ? (
                  <p>{t('caseMail.store', { store: `${hint.site.projectId} · ${hint.site.name}` })}</p>
                ) : null}
                {hint?.cases.map((c) => (
                  <Button
                    key={c.id}
                    size="sm"
                    onClick={() => {
                      setCaseId(c.id);
                    }}
                  >
                    {t('caseMail.maybe', { case: caseName(c) })}
                  </Button>
                ))}
                <Form onSubmit={() => decide('link', { caseId })}>
                  <SelectField
                    id="mail-case"
                    label={t('caseMail.case')}
                    required
                    value={caseId}
                    options={[
                      { value: '', label: '—' },
                      ...cases.map((c) => ({
                        value: c.id,
                        label: caseName(c),
                      })),
                    ]}
                    onChange={(e) => {
                      setCaseId(e.currentTarget.value);
                    }}
                  />
                  <p className="ocs-muted">{t('caseMail.threadHint')}</p>
                  <Button type="submit" variant="primary">
                    {t('caseMail.link')}
                  </Button>
                </Form>
                <details className="ocs-more" key={`new-${letter.id}-${hint?.site?.id ?? ''}`}>
                  <summary>{t('caseMail.newCase')}</summary>
                  <OpenCase
                    start={{
                      ...{ source: 'mail', title: plainSubject(letter.subject) },
                      ...(hint?.site ? { siteId: hint.site.id, clientId: hint.site.clientId } : {}),
                    }}
                    onOpened={(id) => {
                      setCaseId(id);
                      void decide('link', { caseId: id });
                    }}
                  />
                </details>
                <details className="ocs-more" key={`task-${letter.id}-${hint?.site?.id ?? ''}`}>
                  <summary>{t('caseMail.task')}</summary>
                  <LetterToAction
                    sites={sites}
                    start={{ siteId: hint?.site?.id ?? '', title: plainSubject(letter.subject) }}
                    onSave={(body) => decide('action', body)}
                  />
                </details>
                <details className="ocs-more">
                  <summary>{t('caseMail.notCase')}</summary>
                  <Form onSubmit={() => decide('dismiss', { reason })}>
                    <TextField
                      id="mail-reason"
                      label={t('caseMail.reason')}
                      required
                      maxLength={500}
                      value={reason}
                      onChange={(e) => {
                        setReason(e.currentTarget.value);
                      }}
                    />
                    <Button type="submit">{t('caseMail.dismiss')}</Button>
                  </Form>
                </details>
              </>
            ) : null
          }
        >
          <DataTable
            caption={t('caseMail.title')}
            rows={rows}
            rowId={(m) => m.id}
            currentId={chosen}
            onOpen={(m) => {
              show(m.id);
            }}
            columns={[
              {
                key: 'subject',
                label: t('caseMail.subject'),
                phone: 'title',
                wrap: true,
                render: (m) => (
                  <Button
                    size="sm"
                    onClick={() => {
                      show(m.id);
                    }}
                  >
                    {m.subject || t('caseMail.noSubject')}
                  </Button>
                ),
              },
              { key: 'from', label: t('caseMail.from'), clip: true, render: sender },
              {
                key: 'received',
                label: t('caseMail.received'),
                wrap: true,
                sortValue: (m) => m.receivedAt,
                render: (m) => (
                  <>
                    {dayLabel(m.receivedAt.slice(0, 10), language)}{' '}
                    {m.late ? <StatusChip tone="risk">{t('caseMail.late')}</StatusChip> : null}
                  </>
                ),
              },
            ]}
          />
        </WithPanel>
      ) : null}
    </>
  );
}
