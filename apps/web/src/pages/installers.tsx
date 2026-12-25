// /installers — one page per installer (visual audit of 25 Dec, step 3): the terms agreed with a company and what it holds,
// for all of them or for the one chosen. Staff only; each part says itself when a role may not see it.
import { useEffect, useState } from 'react';
import { FilterBar, PageHeader, useI18n } from '@ocs/ui';
import { loadInstallerPartners } from '../api.ts';
import { loadPart } from '../load-part.ts';
import { COMMERCIAL_TABS, SectionTabs } from '../section-tabs.tsx';
import { useAddress } from '../use-address.ts';
import { InstallerStockPart } from './installer-stock.tsx';
import { InstallerTermsPart } from './installer-terms.tsx';

export function InstallersPage() {
  const { t } = useI18n();
  const address = useAddress();
  const [partners, setPartners] = useState<{ id: string; name: string }[]>([]);
  useEffect(() => {
    void loadPart(loadInstallerPartners(), []).then((p) => {
      setPartners(p.value);
    });
  }, []);
  const one = partners.find((p) => p.id === address.get('installer'));
  return (
    <>
      <PageHeader eyebrow={one?.name ?? ''} title={t('installers.title')} />
      <SectionTabs tabs={COMMERCIAL_TABS} section="commercial" />
      {partners.length > 0 ? (
        <FilterBar
          value={{ installer: one?.id ?? '' }}
          onChange={address.set}
          filters={[
            {
              key: 'installer',
              label: t('installers.one'),
              options: partners.map((p) => ({ value: p.id, label: p.name })),
            },
          ]}
        />
      ) : null}
      <InstallerTermsPart key={`terms-${one?.id ?? ''}`} only={one} />
      <InstallerStockPart key={`stock-${one?.id ?? ''}`} only={one} partners={partners} />
    </>
  );
}
