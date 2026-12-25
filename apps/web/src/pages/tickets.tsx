// /tickets — E6 AC7, D-65: the tickets of the platform's ticket centre, linked to clients, countries and stores. The list
// says when the centre was last read, so old data is never taken for current. Staff only.
import { Link } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { DataTable, FormMessage, LoadFailed, PageHeader, useI18n, type Column } from '@ocs/ui';
import {
  loadPortfolio,
  loadTickets,
  type ClientSummary,
  type PlatformTicket,
  type SiteSummary,
  type TicketList,
} from '../api.ts';
import { platformWord } from '../record-words.ts';
import { dayLabel } from '../dates.ts';
import { loadPart } from '../load-part.ts';
import { CASE_TABS, SectionTabs } from '../section-tabs.tsx';
import { inTicketView, isStale, TICKET_VIEWS, ticketViewOf } from '../ticket-views.ts';
import { useAddress } from '../use-address.ts';
import { TicketPanel } from './ticket-panel.tsx';

export function TicketsPage(props: { userId: string; roles: readonly string[] }) {
  const { t, language } = useI18n();
  const address = useAddress();
  const view = ticketViewOf(address.get('view'));
  const [list, setList] = useState<TicketList | 'failed' | null>(null);
  const [places, setPlaces] = useState<{ clients: ClientSummary[]; sites: SiteSummary[] }>({
    clients: [],
    sites: [],
  });
  const [version, setVersion] = useState(0);
  const reload = () => {
    setVersion((n) => n + 1);
  };
  useEffect(() => {
    loadTickets().then(setList, () => {
      setList('failed');
    });
  }, [version]);
  useEffect(() => {
    void loadPart(loadPortfolio(), { clients: [], sites: [] }).then((r) => {
      setPlaces(r.value);
    });
  }, []);

  const loaded = list === 'failed' ? null : list;
  const all = loaded?.tickets ?? [];
  const within = (v: (typeof TICKET_VIEWS)[number]) =>
    all.filter((x) => inTicketView(x, v, places.sites, props.userId));
  const shown = within(view);
  const chosen = all.find((x) => x.id === address.get('ticket'));
  const clientName = (id: string | undefined | null) => places.clients.find((c) => c.id === id)?.name;
  const linkedTo = (x: PlatformTicket) => x.links.map((l) => l.projectId ?? l.countryCode).join(', ');
  const columns: Column<PlatformTicket>[] = [
    {
      key: 'number',
      label: t('tickets.number'),
      sortValue: (x) => x.number,
      render: (x) => (
        <Link
          className="ui-code"
          to="/tickets"
          search={(prev: Record<string, unknown>) => ({ ...prev, ticket: x.id }) as never}
        >
          {x.number}
        </Link>
      ),
    },
    {
      key: 'title',
      label: t('tickets.title.col'),
      phone: 'title',
      sortValue: (x) => x.title,
      render: (x) => x.title,
    },
    {
      key: 'priority',
      label: t('tickets.priority'),
      sortValue: (x) => x.priority ?? '9',
      render: (x) => x.priority ?? '—',
    },
    {
      key: 'status',
      label: t('tickets.status'),
      sortValue: (x) => x.status,
      render: (x) => platformWord(x.status),
    },
    {
      key: 'links',
      label: t('tickets.links'),
      sortValue: linkedTo,
      render: (x) => {
        const likely = clientName(x.candidateClientIds[0]);
        if (x.links.length > 0) return linkedTo(x);
        return <span className="ocs-muted">{likely ? t('tickets.likely', { client: likely }) : '—'}</span>;
      },
    },
    {
      key: 'created',
      label: t('tickets.created'),
      sortValue: (x) => x.createdAt,
      render: (x) => dayLabel(x.createdAt.slice(0, 10), language),
    },
  ];
  const read = loaded?.sync.lastOkAt;
  const when = read
    ? new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(read))
    : null;
  return (
    <>
      <PageHeader eyebrow={`/ ${t('nav.cases')}`} title={t('nav.tickets')} />
      <SectionTabs tabs={CASE_TABS} section="cases" />
      {list === null ? <p>{t('common.loading')}</p> : null}
      {list === 'failed' ? <LoadFailed onRetry={reload} /> : null}
      {loaded ? (
        <>
          {isStale(loaded.sync, Date.now()) ? (
            <FormMessage tone="error">
              {when ? t('tickets.stale', { time: when }) : t('tickets.neverRead')}
            </FormMessage>
          ) : (
            <p className="ocs-muted">{t('tickets.read', { time: when ?? '' })}</p>
          )}
          <nav className="ocs-tabs" aria-label={t('tickets.views')}>
            {TICKET_VIEWS.map((v) => (
              <Link key={v} to="/tickets" search={{ view: v }} aria-current={v === view ? 'page' : undefined}>
                {t(`tickets.view.${v}`)} <span className="ocs-tabs__count">{within(v).length}</span>
              </Link>
            ))}
          </nav>
          {loaded.more ? <p className="ocs-muted">{t('tickets.more')}</p> : null}
          <div className={chosen ? 'ocs-split ocs-split--panel' : undefined}>
            <div>
              {shown.length === 0 ? (
                <p>{t('tickets.none')}</p>
              ) : (
                <DataTable
                  caption={t('nav.tickets')}
                  columns={
                    chosen ? columns.filter((c) => c.key !== 'status' && c.key !== 'created') : columns
                  }
                  rows={shown}
                  rowId={(x) => x.id}
                  currentId={chosen?.id}
                  sort={{ key: 'created', dir: 'desc' }}
                  onOpen={(x) => {
                    address.open({ ticket: x.id });
                  }}
                />
              )}
            </div>
            {chosen ? (
              <TicketPanel
                key={chosen.id}
                ticket={chosen}
                clients={places.clients}
                sites={places.sites}
                canLink={props.roles.some((r) => r === 'director' || r === 'pm')}
                onChanged={reload}
                onClose={() => {
                  address.open({ ticket: '' });
                }}
              />
            ) : null}
          </div>
        </>
      ) : null}
    </>
  );
}
