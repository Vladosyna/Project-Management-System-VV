// The review of a store's form (MI-6, D-37 decision 5): a PM or director accepts what the market submitted, or returns it
// with what to fix under each question, and sees every submission and later change. The market reads the comments on
// its page; OCS sends nothing. The API decides who may.
import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { Button, FormMessage, SelectField, StatusChip, TextArea, useI18n } from '@ocs/ui';
import type { MessageKey } from '@ocs/i18n';
import { reviewForm, type MarketForm } from '../api.ts';
import { answerText } from '../market-input.ts';
import { withBase } from '../base-path.ts';

const TONE: Record<string, 'ok' | 'wait' | 'risk' | 'progress'> = {
  submitted: 'wait',
  changed_review_needed: 'wait',
  returned: 'risk',
  reviewed: 'ok',
};

export function FormReview(props: { form: MarketForm; onDone: () => void }) {
  const { t, language } = useI18n();
  const { form } = props;
  const [toFix, setToFix] = useState<{ field: string; body: string }[] | null>(null);
  const [error, setError] = useState<MessageKey | null>(null);
  const label = (key: string) => {
    const f = form.fields.find((x) => x.key === key);
    return f ? (language === 'zh' ? f.labelZh : f.labelEn) : key;
  };
  const typeOf = (key: string) => form.fields.find((x) => x.key === key)?.type ?? 'text';
  const send = async (decision: 'reviewed' | 'returned') => {
    const lines = (toFix ?? []).map((x) => ({ field: x.field, body: x.body.trim() }));
    const r = await reviewForm(form.id, decision, decision === 'returned' ? lines : []).catch(
      () => 'failed' as const,
    );
    setError(r === 'ok' ? null : r === 'forbidden' ? 'mi.review.forbidden' : 'mi.review.failed');
    if (r !== 'ok') return;
    setToFix(null);
    props.onDone();
  };
  const set = (n: number, more: Partial<{ field: string; body: string }>) => {
    setToFix((all) => (all ?? []).map((x, i) => (i === n ? { ...x, ...more } : x)));
  };
  const ready = toFix?.every((x) => x.field !== '' && x.body.trim() !== '') ?? false;
  return (
    <section aria-label={t('mi.review.title')} className="ocs-stack">
      <div>
        <StatusChip tone={TONE[form.status] ?? 'progress'}>
          {t(`mi.status.${form.status}` as MessageKey)}
        </StatusChip>{' '}
        {form.submitted && form.status !== 'reviewed' && toFix === null ? (
          <Button size="sm" onClick={() => void send('reviewed')}>
            {t('mi.review.accept')}
          </Button>
        ) : null}{' '}
        {form.submitted && toFix === null ? (
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              setToFix([{ field: '', body: '' }]);
            }}
          >
            {t('mi.review.return')}
          </Button>
        ) : null}
      </div>
      {form.recheck.length > 0 ? (
        <div>
          <strong>{t('mi.recheck.title')}</strong>
          <ul>
            {(['date', 'readiness', 'visit', 'network'] as const).flatMap((topic) => {
              const changed = form.recheck.filter((r) => r.topic === topic).map((r) => label(r.key));
              return changed.length > 0
                ? [
                    <li key={topic}>
                      {t(`mi.recheck.${topic}`)}: {changed.join(', ')}
                    </li>,
                  ]
                : [];
            })}
          </ul>
        </div>
      ) : null}
      {toFix ? (
        <>
          <p>{t('mi.review.returnHint')}</p>
          {toFix.map((x, n) => (
            <div key={n} className="ocs-stack">
              <SelectField
                id={`fix-${String(n)}`}
                label={t('mi.review.question')}
                value={x.field}
                options={[
                  { value: '', label: t('mi.choose') },
                  ...form.fields
                    .filter((f) => f.applies && f.answeredBy === 'market')
                    .map((f) => ({ value: f.key, label: label(f.key) })),
                ]}
                onChange={(e) => {
                  set(n, { field: e.currentTarget.value });
                }}
              />
              <TextArea
                id={`fix-${String(n)}-text`}
                label={t('mi.review.toFix')}
                value={x.body}
                onChange={(e) => {
                  set(n, { body: e.currentTarget.value });
                }}
              />
            </div>
          ))}
          <div>
            <Button disabled={!ready} onClick={() => void send('returned')}>
              {t('mi.review.send')}
            </Button>{' '}
            <Button
              variant="secondary"
              onClick={() => {
                setToFix([...toFix, { field: '', body: '' }]);
              }}
            >
              {t('mi.review.another')}
            </Button>{' '}
            <Button
              variant="quiet"
              onClick={() => {
                setToFix(null);
              }}
            >
              {t('mi.proposal.cancel')}
            </Button>
          </div>
        </>
      ) : null}
      {error ? <FormMessage tone="error">{t(error)}</FormMessage> : null}
      {form.revisions.length > 0 ? (
        <details>
          <summary>{t('mi.review.history', { count: String(form.revisions.length) })}</summary>
          <ul>
            {form.revisions.map((r) => (
              <li key={r.revision}>
                {t('mi.review.revision', { n: String(r.revision), at: r.at.slice(0, 16).replace('T', ' ') })}{' '}
                ·{' '}
                {r.via === 'link'
                  ? t('mi.review.byMarket', { name: r.by ?? '' })
                  : t(r.via === 'agent' ? 'mi.review.byAgent' : 'mi.review.byStaff')}
                {' · '}
                <a
                  href={withBase(
                    `/api/forms/requests/${form.id}/revisions/${String(r.revision)}/export.xlsx`,
                  )}
                  download
                  aria-label={t('mi.review.fileOf', { n: String(r.revision) })}
                >
                  {t('mi.review.file')}
                </a>
                {' · '}
                <Link
                  to="/submissions/$requestId/$revision"
                  params={{ requestId: form.id, revision: String(r.revision) }}
                  aria-label={t('mi.review.pageOf', { n: String(r.revision) })}
                >
                  {t('mi.review.page')}
                </Link>
                {r.changes.length === 0 ? ` · ${t('mi.review.submission')}` : ''}
                {r.changes.map((c, n) => (
                  <div key={n} className="ocs-board__meta">
                    {c.file
                      ? t(c.file.added ? 'mi.review.fileAdded' : 'mi.review.fileTakenBack', {
                          field: label(c.key),
                          name: c.file.name,
                        })
                      : t('mi.review.change', {
                          field: label(c.key),
                          old: answerText(typeOf(c.key), c.old, t),
                          new: answerText(typeOf(c.key), c.new, t),
                        })}
                    {c.reason ? ` · ${t('mi.review.reason', { reason: c.reason })}` : ''}
                  </div>
                ))}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </section>
  );
}
