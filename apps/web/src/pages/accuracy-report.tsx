// /accuracy-report/$siteId — SOP-DEL-04 CIP-L §5, D-108: the Accuracy Test Report of a store, to print or save as PDF. What OCS
// does not hold (report number, contract, site contact) is typed here and not stored. A person checks it and sends it.
import { useEffect, useState } from 'react';
import {
  Button,
  Card,
  FormMessage,
  LoadFailed,
  PageHeader,
  ReportPage,
  ReportSection,
  TextField,
  useI18n,
} from '@ocs/ui';
import { accuracyReport, type ReportGroup, type ReportRow } from '../accuracy-report.ts';
import { loadAccuracy, loadSite } from '../api.ts';
import { countryName } from '../dates.ts';

async function load(siteId: string) {
  const [found, accuracy] = await Promise.all([loadSite(siteId), loadAccuracy(siteId)]);
  if (!found || accuracy === 'forbidden') return 'forbidden' as const;
  const { site } = found;
  return {
    ...{ projectId: site.projectId, store: site.name, client: found.client?.name ?? '' },
    ...{ city: site.cityName, countryCode: site.countryCode },
    report: accuracyReport(accuracy, site.countryCode),
  };
}
const TYPED = { number: 'ATR-01', contract: '', contact: '', author: '' };

export function AccuracyReportPage(props: { siteId: string }) {
  const { t, language } = useI18n();
  const [data, setData] = useState<Awaited<ReturnType<typeof load>> | 'failed' | null>(null);
  const [version, setVersion] = useState(0);
  const [typed, setTyped] = useState(TYPED);
  useEffect(() => {
    let current = true;
    load(props.siteId).then(
      (r) => {
        if (current) setData(r);
      },
      () => {
        if (current) setData('failed');
      },
    );
    return () => {
      current = false;
    };
  }, [props.siteId, version]);
  if (data === null) return <p>{t('common.loading')}</p>;
  if (data === 'forbidden') return <FormMessage tone="error">{t('accuracy.noAccess')}</FormMessage>;
  if (data === 'failed')
    return (
      <LoadFailed
        onRetry={() => {
          setVersion((v) => v + 1);
        }}
      />
    );
  const { report } = data;
  const day = (iso: string) =>
    new Date(iso).toLocaleDateString(language === 'en' ? 'en-GB' : language, {
      dateStyle: 'medium',
      timeZone: 'UTC',
    });
  const today = day(new Date().toISOString());
  const print = () => {
    // The browser offers the page title as the PDF file name (SOP-DEL-02: PROJECT-ID_DOC-CODE_Title).
    const before = document.title;
    document.title = `${data.projectId}_${typed.number}_Accuracy-Test-Report`;
    window.print();
    document.title = before;
  };
  const field = (key: keyof typeof TYPED) => (
    <TextField
      id={`ar-${key}`}
      label={t(`accuracyReport.${key}`)}
      value={typed[key]}
      onChange={(e) => {
        setTyped({ ...typed, [key]: e.currentTarget.value });
      }}
    />
  );
  const facts: readonly (readonly [string, string])[] = [
    [t('accuracyReport.number'), typed.number],
    [t('accuracyReport.client'), data.client],
    [t('accuracyReport.contact'), typed.contact],
    [t('accuracyReport.location'), `${data.store}, ${data.city}, ${countryName(data.countryCode, language)}`],
    [t('accuracyReport.contract'), typed.contract],
    [
      t('accuracyReport.dates'),
      report.from && report.to ? [...new Set([day(report.from), day(report.to)])].join(' – ') : '',
    ],
    [t('accuracyReport.author'), typed.author],
  ];
  const what = (g: ReportGroup) => [g.level, t(`accuracy.metric.${g.metric}`)].filter(Boolean).join(' · ');
  const className = (name: string) =>
    name === 'male' || name === 'female' ? t(`accuracy.class.${name}`) : name.replace('-', '\u2011');
  const line = (r: ReportRow, label: string) => (
    <tr key={label}>
      <th scope="row">{r.low ? `${label} *` : label}</th>
      <td>{r.windows.map((w) => `${day(w.day)}, ${w.time}`).join('; ')}</td>
      {r.classes.map((c, n) => (
        <td key={n}>{`${String(c.system)}/${String(c.manual)}`}</td>
      ))}
      <td>{r.system}</td>
      <td>{r.manual}</td>
      <td>{r.percent} %</td>
    </tr>
  );
  const levels = (['L1', 'L2', 'LD'] as const).filter((l) => report.groups.some((g) => g.level === l));
  const points = String(report.tested);
  return (
    <>
      <div className="ocs-no-print ocs-stack">
        <PageHeader eyebrow={data.projectId} title={t('accuracyReport.title')} />
        <Card title={t('accuracyReport.check')} titleId="ar-check">
          {report.missing.length === 0 ? <p>{t('accuracyReport.checkOk')}</p> : null}
          <ul>
            {report.missing.map((m) => (
              <li key={m}>{t(`accuracyReport.missing.${m}`)}</li>
            ))}
          </ul>
          {field('number')}
          {field('contract')}
          {field('contact')}
          {field('author')}
          <p>
            <Button onClick={print}>{t('clientQuotes.print')}</Button>
          </p>
        </Card>
      </div>
      <ReportPage
        title={t('accuracyReport.sheet', { store: data.store })}
        client={data.client}
        date={today}
        foot={t('accuracyReport.foot', { project: data.projectId, number: typed.number, date: today })}
      >
        <ReportSection id="ar-facts" title={t('accuracyReport.scope')}>
          <table className="ocs-table">
            <tbody>
              {facts.map(([label, value]) =>
                value.trim() ? (
                  <tr key={label}>
                    <th scope="row">{label}</th>
                    <td>{value}</td>
                  </tr>
                ) : null,
              )}
            </tbody>
          </table>
          <p>{t('accuracyReport.scopeText', { points, out: String(report.out.length) })}</p>
        </ReportSection>
        <ReportSection id="ar-method" title={t('accuracyReport.method')}>
          <p>{t('accuracyReport.formula')}</p>
          <ul>
            {levels.map((l) => (
              <li key={l}>{t(`accuracyReport.level.${l}`)}</li>
            ))}
          </ul>
          {levels.includes('LD') ? <p>{t('accuracyReport.classFormula')}</p> : null}
        </ReportSection>
        {report.groups.map((g, n) => (
          <ReportSection key={what(g)} id={`ar-group-${String(n)}`} title={what(g)}>
            <table className="ocs-table">
              <thead>
                <tr>
                  <th scope="col">{t('accuracy.place')}</th>
                  <th scope="col">{t('accuracy.window')}</th>
                  {g.classes.map((c) => (
                    <th key={c} scope="col">
                      {className(c)}
                    </th>
                  ))}
                  <th scope="col">{t('accuracyReport.system')}</th>
                  <th scope="col">{t('accuracyReport.manual')}</th>
                  <th scope="col">{t('accuracy.percent')}</th>
                </tr>
              </thead>
              <tbody>
                {g.rows.map((r) => line(r, r.name))}
                {line(g.total, t('accuracyReport.overall'))}
              </tbody>
            </table>
            {g.classes.length > 0 ? <p>{t('accuracyReport.classNote')}</p> : null}
          </ReportSection>
        ))}
        {report.low ? <p>{t('accuracyReport.low')}</p> : null}
        {report.summed ? <p>{t('accuracyReport.summed')}</p> : null}
        {report.out.length > 0 ? (
          <ReportSection id="ar-out" title={t('accuracyReport.out')}>
            <ul>
              {report.out.map((p) => (
                <li key={p.place}>
                  {p.place}: {p.reason}
                </li>
              ))}
            </ul>
          </ReportSection>
        ) : null}
        <ReportSection id="ar-conclusion" title={t('accuracyReport.conclusion')}>
          <ul>
            {report.groups.map((g) => (
              <li key={what(g)}>
                {t(g.min === null ? 'accuracyReport.resultOnly' : 'accuracyReport.result', {
                  ...{ what: what(g), points: String(g.rows.length), percent: String(g.total.percent) },
                  min: String(g.min),
                })}
              </li>
            ))}
          </ul>
          {report.reached ? <p>{t('accuracyReport.reached')}</p> : null}
          {report.retest.length > 0 ? (
            <p>
              {t('accuracyReport.retest', {
                points: report.retest.map((x) => `${x.name} (${String(x.percent)} %)`).join(', '),
              })}
            </p>
          ) : null}
        </ReportSection>
        <ReportSection id="ar-sign" title={t('accuracyReport.sign')}>
          <table className="ocs-table">
            <thead>
              <tr>
                <td />
                <th scope="col">{data.client}</th>
                <th scope="col">{t('brand.name')}</th>
              </tr>
            </thead>
            <tbody>
              {(['name', 'signature', 'date'] as const).map((k) => (
                <tr key={k}>
                  <th scope="row">{t(`accuracyReport.sign.${k}`)}</th>
                  <td />
                  <td />
                </tr>
              ))}
            </tbody>
          </table>
        </ReportSection>
      </ReportPage>
    </>
  );
}
