// /submissions/$requestId/$revision — MI-6: one submission of a store's form as it was frozen, to print or save as PDF, as
// the Excel file next to it. Always in English; a person gives it to the client, OCS does not send it.
import { useEffect, useState } from 'react';
import { translate, type MessageKey } from '@ocs/i18n';
import { Button, FormMessage, PageHeader, useI18n } from '@ocs/ui';
import { loadSubmission, type Submission } from '../api.ts';

const en = (key: MessageKey, params?: Record<string, string>) => translate('en', key, params);

export function SubmissionDocumentPage(props: { requestId: string; revision: string }) {
  const { t } = useI18n();
  const [data, setData] = useState<Submission | 'failed' | null>(null);
  useEffect(() => {
    loadSubmission(props.requestId, props.revision).then(setData, () => {
      setData('failed');
    });
  }, [props.requestId, props.revision]);
  if (data === null) return <p>{t('common.loading')}</p>;
  if (data === 'failed') return <FormMessage tone="error">{t('submissionDoc.failed')}</FormMessage>;
  const number = `${data.projectId} · R${String(data.revision)}`;
  const print = () => {
    // The browser offers the page title as the PDF file name.
    const before = document.title;
    document.title = `${data.projectId}-R${String(data.revision)}`;
    window.print();
    document.title = before;
  };
  const sections = [...new Set(data.answers.map((a) => a.section))];
  return (
    <>
      <div className="ocs-no-print">
        <PageHeader eyebrow={t('site.tab.forms')} title={number} />
        <p>
          <Button onClick={print}>{t('clientQuotes.print')}</Button>
        </p>
      </div>
      <article lang="en" aria-label={en('submissionDoc.title')}>
        <h2>
          {data.form}: {data.store}, {data.city}
        </h2>
        <p>
          {en('submissionDoc.head', {
            number,
            by: data.by,
            at: data.at.slice(0, 16).replace('T', ' '),
          })}
        </p>
        {sections.map((s) => (
          <table key={s} className="ocs-table">
            <caption>{s}</caption>
            <tbody>
              {data.answers
                .filter((a) => a.section === s)
                .map((a, n) => (
                  <tr key={n}>
                    <th scope="row">{a.question}</th>
                    <td>{a.answer}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        ))}
        {data.changes.length > 0 ? (
          <table className="ocs-table">
            <caption>{en('submissionDoc.changes')}</caption>
            <thead>
              <tr>
                <th scope="col">{en('submissionDoc.question')}</th>
                <th scope="col">{en('submissionDoc.before')}</th>
                <th scope="col">{en('submissionDoc.after')}</th>
                <th scope="col">{en('submissionDoc.reason')}</th>
              </tr>
            </thead>
            <tbody>
              {data.changes.map((c, n) => (
                <tr key={n}>
                  <th scope="row">{c.question}</th>
                  <td>{c.before}</td>
                  <td>{c.after}</td>
                  <td>{c.reason}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : null}
      </article>
    </>
  );
}
