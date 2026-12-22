// D-58: the AI proposals of one store, decided in place on its Overview and Technical sections. All stores: Decisions.
import { useEffect, useState } from 'react';
import { Card, LoadFailed, useI18n } from '@ocs/ui';
import { decideAiProposal, loadAiProposals, type AiProposal } from '../api.ts';
import { DecisionCard, useProposalNames } from './decision-card.tsx';

export function AiProposalList(props: { siteId: string; onDecided: () => void }) {
  const { t } = useI18n();
  const [list, setList] = useState<AiProposal[] | 'failed' | null>(null);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let active = true;
    loadAiProposals(props.siteId).then(
      (rows) => {
        if (active) setList(rows);
      },
      () => {
        if (active) setList('failed');
      },
    );
    return () => {
      active = false;
    };
  }, [props.siteId, version]);
  const reload = () => {
    setVersion((n) => n + 1);
  };
  const names = useProposalNames(Array.isArray(list) && list.length > 0);
  if (list === 'failed') return <LoadFailed onRetry={reload} />;
  if (!list || list.length === 0) return null;
  return (
    <Card title={t('aiProposals.title', { n: String(list.length) })} titleId="store-proposals">
      <ul className="ocs-decisions">
        {list.map((p) => (
          <li key={p.id}>
            <DecisionCard
              p={p}
              names={names}
              showStore={false}
              decide={async (d) => {
                const r = await decideAiProposal(p.id, d).catch(() => 'failed' as const);
                if (r === 'ok') {
                  reload();
                  props.onDecided();
                }
                return r;
              }}
            />
          </li>
        ))}
      </ul>
    </Card>
  );
}
