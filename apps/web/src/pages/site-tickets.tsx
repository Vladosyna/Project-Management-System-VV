// Open items of a store: its open platform tickets, the ones linked to its whole country included (D-65). A role that may
// not read tickets sees nothing here.
import { Link } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { useI18n } from '@ocs/ui';
import { loadTickets, type PlatformTicket } from '../api.ts';
import { platformWord } from '../record-words.ts';

export function SiteTickets(props: { siteId: string }) {
  const { t } = useI18n();
  const [tickets, setTickets] = useState<readonly PlatformTicket[] | 'failed' | null>(null);
  useEffect(() => {
    loadTickets(props.siteId).then(
      (r) => {
        setTickets(r.tickets);
      },
      () => {
        setTickets('failed');
      },
    );
  }, [props.siteId]);
  if (tickets === null) return <p>{t('common.loading')}</p>;
  if (tickets === 'failed') return <p>{t('tickets.failed')}</p>;
  if (tickets.length === 0) return <p>{t('tickets.site.none')}</p>;
  return (
    <ul className="ocs-facts ui-table">
      {tickets.map((x) => (
        <li key={x.id}>
          <Link to="/tickets" search={{ view: 'all', ticket: x.id }}>
            {x.number} {x.title}
          </Link>
          <span className="ocs-muted">
            {[x.priority, platformWord(x.status)].filter(Boolean).join(' · ')}
          </span>
        </li>
      ))}
    </ul>
  );
}
