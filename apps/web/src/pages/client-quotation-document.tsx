// /client-quotations/$quotationId — E15 AC3, AC4: the quotation as the client gets it. Print → save as PDF (as the weekly
// report, E11 AC1). The document is always English; what staff see around it is never printed. OCS does not send it: a
// person does, then records it here.
import { Link, useNavigate } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { translate, type MessageKey } from '@ocs/i18n';
import { Button, Card, Form, FormMessage, PageHeader, TextField, useI18n } from '@ocs/ui';
import {
  archiveQuotation,
  loadQuotation,
  markQuotationSent,
  type QuotationDocument,
} from '../quotations-api.ts';

const en = (key: MessageKey, params?: Record<string, string>) => translate('en', key, params);

function Party(props: { title: string; values: Record<string, string>; keys: readonly string[] }) {
  return (
    <section>
      <h3>{props.title}</h3>
      {props.keys.map((k) => (props.values[k] ? <div key={k}>{props.values[k]}</div> : null))}
    </section>
  );
}

/** A wrong draft leaves the list, with a reason; a quotation the client has stays. */
function ArchiveDraft(props: { quotationId: string; onCancel: () => void }) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [reason, setReason] = useState('');
  const [failed, setFailed] = useState(false);
  const submit = async () => {
    const r = await archiveQuotation(props.quotationId, reason.trim()).catch(() => 'failed' as const);
    setFailed(r === 'failed');
    if (r === 'ok') await navigate({ to: '/client-quotations' });
  };
  return (
    <Form onSubmit={submit}>
      <TextField
        id="quote-archive-reason"
        label={t('clientQuotes.archiveReason')}
        hint={t('clientQuotes.archiveHint')}
        value={reason}
        onChange={(e) => {
          setReason(e.currentTarget.value);
        }}
      />
      <div>
        <Button type="submit" disabled={reason.trim() === ''}>
          {t('clientQuotes.archiveYes')}
        </Button>{' '}
        <Button variant="secondary" onClick={props.onCancel}>
          {t('commercial.cancel')}
        </Button>
      </div>
      {failed ? <FormMessage tone="error">{t('clientQuotes.notArchived')}</FormMessage> : null}
    </Form>
  );
}

export function ClientQuotationDocumentPage(props: { quotationId: string }) {
  const { t } = useI18n();
  const [q, setQ] = useState<QuotationDocument | 'forbidden' | 'failed' | null>(null);
  const [version, setVersion] = useState(0);
  const [asking, setAsking] = useState<'sent' | 'archive' | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    loadQuotation(props.quotationId).then(setQ, () => {
      setQ('failed');
    });
  }, [props.quotationId, version]);
  if (q === null) return <p>{t('common.loading')}</p>;
  if (q === 'forbidden') return <p>{t('commercial.noAccess')}</p>;
  if (q === 'failed') return <FormMessage tone="error">{t('clientQuotes.failed')}</FormMessage>;
  const print = () => {
    // The browser offers the page title as the PDF file name.
    const before = document.title;
    document.title = q.number;
    window.print();
    document.title = before;
  };
  const sent = async () => {
    setAsking(null);
    const r = await markQuotationSent(q.id).catch(() => 'failed' as const);
    setFailed(r !== 'ok');
    setVersion((v) => v + 1);
  };
  const { standardHours, quotedHours, hoursReason } = q.internal;
  return (
    <>
      <div className="ocs-no-print">
        <PageHeader eyebrow={`/ ${t('commercial.title')}`} title={q.number} />
        <p>
          <Link to="/client-quotations">{t('clientQuotes.back')}</Link>
        </p>
        <p>
          {t(q.status === 'sent' ? 'clientQuotes.isSent' : 'clientQuotes.isDraft')}{' '}
          {t('clientQuotes.hours', { quoted: String(quotedHours), standard: String(standardHours) })}
          {hoursReason ? ` — ${hoursReason}` : ''}
        </p>
        <p>
          <Button variant="primary" onClick={print}>
            {t('clientQuotes.print')}
          </Button>{' '}
          {q.status === 'draft' && asking === null ? (
            <>
              <Button
                variant="secondary"
                onClick={() => {
                  setAsking('sent');
                }}
              >
                {t('clientQuotes.markSent')}
              </Button>{' '}
              <Button
                variant="quiet"
                onClick={() => {
                  setAsking('archive');
                }}
              >
                {t('clientQuotes.archive')}
              </Button>
            </>
          ) : null}
        </p>
        {asking === 'archive' ? (
          <ArchiveDraft
            quotationId={q.id}
            onCancel={() => {
              setAsking(null);
            }}
          />
        ) : null}
        {asking === 'sent' ? (
          <p>
            {t('clientQuotes.markSentAsk')}{' '}
            <Button onClick={() => void sent()}>{t('clientQuotes.markSentYes')}</Button>{' '}
            <Button
              variant="secondary"
              onClick={() => {
                setAsking(null);
              }}
            >
              {t('commercial.cancel')}
            </Button>
          </p>
        ) : null}
        {failed ? <FormMessage tone="error">{t('clientQuotes.notMarked')}</FormMessage> : null}
      </div>
      <Card>
        <article lang="en" aria-label={en('quoteDoc.title')}>
          <h2>{en('quoteDoc.title')}</h2>
          <p>
            {en('quoteDoc.number', { number: q.number })}
            <br />
            {en('quoteDoc.date', { date: q.issueDate })}
          </p>
          <Party title={en('quoteDoc.seller')} values={q.seller} keys={['name', 'address', 'taxId']} />
          <Party title={en('quoteDoc.buyer')} values={q.buyer} keys={['name', 'address', 'taxId']} />
          <h3>{q.title}</h3>
          <p>{q.stores.map((s) => `${s.projectId} ${s.name}, ${s.cityName}`).join('; ')}</p>
          <table className="ocs-table">
            <thead>
              <tr>
                <th scope="col">{en('quoteDoc.item')}</th>
                <th scope="col">{en('quoteDoc.unitPrice', { currency: q.currency })}</th>
                <th scope="col">{en('quoteDoc.units')}</th>
                <th scope="col">{en('quoteDoc.amount', { currency: q.currency })}</th>
              </tr>
            </thead>
            <tbody>
              {q.lines.map((l) => (
                <tr key={l.label}>
                  <td>{l.label}</td>
                  <td>{l.unitPrice}</td>
                  <td>{String(l.units)}</td>
                  <td>{l.subtotal}</td>
                </tr>
              ))}
              <tr>
                <td colSpan={3}>{en('quoteDoc.vat')}</td>
                <td>{en(`quoteDoc.vat.${q.taxMode}`)}</td>
              </tr>
              <tr>
                <th scope="row" colSpan={3}>
                  {en('quoteDoc.total')}
                </th>
                <td>
                  <strong>{`${q.total} ${q.currency}`}</strong>
                </td>
              </tr>
            </tbody>
          </table>
          {q.terms.length > 0 ? <h3>{en('quoteDoc.terms')}</h3> : null}
          <ul>
            {q.terms.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
          <Party
            title={en('quoteDoc.bank')}
            values={q.bank}
            keys={['beneficiary', 'name', 'iban', 'swift']}
          />
        </article>
      </Card>
    </>
  );
}
