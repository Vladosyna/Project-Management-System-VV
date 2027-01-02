// /handover-document/$siteId — SOP-DEL-04 CIP-L §5: the Equipment Handover List, the accuracy results and the completion summary
// of a store in one document, to print or save as PDF. A person checks it and gives it to the client; OCS does not send it.
import { useEffect, useState } from 'react';
import {
  Button,
  Card,
  FormMessage,
  LoadFailed,
  PageHeader,
  ReportPage,
  ReportSection,
  TextArea,
  useI18n,
} from '@ocs/ui';
import {
  loadAccuracy,
  loadInstallationPoints,
  loadLifecycle,
  loadSite,
  loadSiteDevices,
  loadWarranty,
  type Warranty,
} from '../api.ts';
import { countryName } from '../dates.ts';
import { handoverDocument } from '../handover-document.ts';

interface Loaded {
  readonly projectId: string;
  readonly store: string;
  readonly client: string;
  readonly place: readonly [city: string, country: string];
  readonly warranty: Warranty | undefined;
  readonly doc: ReturnType<typeof handoverDocument>;
}

async function load(siteId: string): Promise<Loaded | 'forbidden'> {
  const [found, devices, work, accuracy, life, warranty] = await Promise.all([
    loadSite(siteId),
    loadSiteDevices(siteId),
    loadInstallationPoints(siteId),
    loadAccuracy(siteId),
    loadLifecycle(siteId),
    loadWarranty(siteId),
  ]);
  if (!found || !devices || !life) return 'forbidden';
  return {
    projectId: found.site.projectId,
    store: found.site.name,
    client: found.client?.name ?? '',
    place: [found.site.cityName, found.site.countryCode],
    warranty,
    doc: handoverDocument(devices, work, accuracy === 'forbidden' ? undefined : accuracy, life),
  };
}

export function HandoverDocumentPage(props: { siteId: string }) {
  const { t, language } = useI18n();
  const [data, setData] = useState<Loaded | 'forbidden' | 'failed' | null>(null);
  const [version, setVersion] = useState(0);
  const [open, setOpen] = useState('');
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
  if (data === 'forbidden') return <FormMessage tone="error">{t('handoverDoc.forbidden')}</FormMessage>;
  if (data === 'failed')
    return (
      <LoadFailed
        onRetry={() => {
          setVersion((v) => v + 1);
        }}
      />
    );
  const { doc, warranty } = data;
  const day = (iso: string) =>
    new Date(iso).toLocaleDateString(language === 'en' ? 'en-GB' : language, {
      dateStyle: 'long',
      timeZone: 'UTC',
    });
  const today = day(new Date().toISOString());
  const print = () => {
    // The browser offers the page title as the PDF file name (SOP-DEL-02: PROJECT-ID_DOC-CODE_Title).
    const before = document.title;
    document.title = `${data.projectId}_PCS-01_Project-Completion-Summary`;
    window.print();
    document.title = before;
  };
  const head = (...labels: string[]) => (
    <thead>
      <tr>
        {labels.map((l) => (
          <th key={l} scope="col">
            {l}
          </th>
        ))}
      </tr>
    </thead>
  );
  const fact = (label: string, value: string | null) =>
    value ? (
      <tr>
        <th scope="row">{label}</th>
        <td>{value}</td>
      </tr>
    ) : null;
  const items = open.split('\n').filter((line) => line.trim() !== '');
  const terms = warranty?.terms;
  const warrantyText = terms
    ? t(warranty.until ? 'handoverDoc.warrantyUntil' : 'handoverDoc.warrantyFrom', {
        months: String(terms.months),
        start: t(`warranty.start.${terms.startsAt}`),
        until: warranty.until ? day(warranty.until) : '',
      })
    : null;
  const [city, countryCode] = data.place;
  return (
    <>
      <div className="ocs-no-print ocs-stack">
        <PageHeader eyebrow={data.projectId} title={t('handoverDoc.title')} />
        <Card title={t('handoverDoc.check')} titleId="hd-check">
          {doc.missing.length === 0 && terms ? <p>{t('handoverDoc.checkOk')}</p> : null}
          <ul>
            {doc.missing.map((m) => (
              <li key={m.key}>{t(`handoverDoc.missing.${m.key}`, { sns: m.sns.join(', ') })}</li>
            ))}
            {terms ? null : <li>{t('handoverDoc.missing.noWarranty')}</li>}
          </ul>
          <TextArea
            id="hd-open"
            label={t('handoverDoc.openLabel')}
            value={open}
            onChange={(e) => {
              setOpen(e.currentTarget.value);
            }}
          />
          <p>
            <Button onClick={print}>{t('clientQuotes.print')}</Button>
          </p>
        </Card>
      </div>
      <ReportPage
        title={t('handoverDoc.sheet', { store: data.store })}
        client={data.client}
        date={today}
        foot={t('handoverDoc.foot', { project: data.projectId, date: today })}
      >
        <ReportSection id="hd-summary" title={t('handoverDoc.summary')}>
          <table className="ocs-table">
            <tbody>
              {fact(t('handoverDoc.store'), `${data.store}, ${city}, ${countryName(countryCode, language)}`)}
              {fact(
                t('handoverDoc.scope'),
                doc.models.map((m) => `${String(m.count)} × ${m.model}`).join(', ') || null,
              )}
              {fact(t('after.installed'), doc.installedOn && day(doc.installedOn))}
              {fact(t('after.calibrated'), doc.calibratedOn && day(doc.calibratedOn))}
              {fact(t('after.accepted'), doc.acceptedOn && day(doc.acceptedOn))}
              {fact(t('warranty.title'), warrantyText)}
            </tbody>
          </table>
        </ReportSection>
        {doc.equipment.length > 0 ? (
          <ReportSection id="hd-equipment" title={t('handoverDoc.equipment')}>
            <table className="ocs-table">
              {head(
                t('handoverDoc.point'),
                t('handoverDoc.place'),
                t('handoverDoc.model'),
                t('handoverDoc.sn'),
                t('handoverDoc.mac'),
              )}
              <tbody>
                {doc.equipment.map((e) => (
                  <tr key={e.sn}>
                    <td>{e.pointNo ?? '—'}</td>
                    <td>{e.place ?? '—'}</td>
                    <td>{e.model}</td>
                    <td>{e.sn}</td>
                    <td>{e.mac ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </ReportSection>
        ) : null}
        {doc.tests.length > 0 ? (
          <ReportSection id="hd-tests" title={t('handoverDoc.tests')}>
            <table className="ocs-table">
              {head(
                t('accuracy.place'),
                t('accuracy.metric'),
                t('handoverDoc.testedOn'),
                t('accuracy.system'),
                t('accuracy.manual'),
                t('accuracy.percent'),
                t('handoverDoc.agreed'),
              )}
              <tbody>
                {doc.tests.map((x) => (
                  <tr key={`${x.name} ${x.metric}`}>
                    <td>{x.name}</td>
                    <td>{t(`accuracy.metric.${x.metric}`)}</td>
                    <td>{day(x.on)}</td>
                    <td>{x.system}</td>
                    <td>{x.manual}</td>
                    <td>{x.percent} %</td>
                    <td>{x.min === null ? '—' : `${String(x.min)} %`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </ReportSection>
        ) : null}
        <ReportSection id="hd-open-items" title={t('handoverDoc.open')}>
          {items.length === 0 ? <p>{t('handoverDoc.openNone')}</p> : null}
          <ul>
            {items.map((line, n) => (
              <li key={n}>{line}</li>
            ))}
          </ul>
        </ReportSection>
      </ReportPage>
    </>
  );
}
