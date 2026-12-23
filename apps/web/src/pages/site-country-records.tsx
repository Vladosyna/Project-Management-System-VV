// D-45 (3): on a store's Commercial tab, the DPIA and LPA its client agreed for the store's country. For a client that
// agrees them per country these cover the store, so the PM sees them here, not only on the country page. Read-only;
// they are entered and confirmed on the country page.
import { useEffect, useState } from 'react';
import { useI18n } from '@ocs/ui';
import { loadCountryCompliance, type CountryCompliance } from '../api.ts';
import { Day } from '../day.tsx';

export function SiteCountryRecords(props: { clientId: string; countryCode: string }) {
  const { t } = useI18n();
  const [data, setData] = useState<CountryCompliance | null>(null);
  useEffect(() => {
    loadCountryCompliance(props.clientId).then(
      (d) => {
        setData(d ?? null);
      },
      () => {
        setData(null);
      },
    );
  }, [props.clientId]);
  // D-62: a country record covers every store of the client in that country, whatever the scope setting.
  const mine = (data?.records ?? []).filter((r) => r.countryCode === props.countryCode);
  if (mine.length === 0) return null;
  return (
    <section aria-label={t('commercial.countryRecords', { country: props.countryCode })}>
      <h3>{t('commercial.countryRecords', { country: props.countryCode })}</h3>
      <table className="ocs-table">
        <thead>
          <tr>
            <th scope="col">{t('countryCompliance.kind')}</th>
            <th scope="col">{t('countryCompliance.status')}</th>
            <th scope="col">{t('commercial.col.date')}</th>
          </tr>
        </thead>
        <tbody>
          {mine.map((r) => (
            <tr key={r.id}>
              <td>{t(`countryCompliance.kind.${r.kind}`)}</td>
              <td>
                {t(`countryCompliance.status.${r.status}`)}
                {r.confirmed ? '' : ` · ${t('commercial.proposed')}`}
              </td>
              <td>
                <Day on={r.recordDate} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
