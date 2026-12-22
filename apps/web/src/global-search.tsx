// Top-bar search (Vlad, 22 Dec: the box did nothing). Searches what the person may already see, in the browser:
// projects / stores (Project ID, name, city), clients, cases (number, title), shipments (AWB, carrier, stores) and
// staff. The lists load once, on first focus, through the same permission-checked endpoints as their pages; a list
// the role may not read is simply left out. Enter opens the first result, Escape closes the list.
import { useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useI18n } from '@ocs/ui';
import type { MessageKey } from '@ocs/i18n';
import { loadCases, loadPortfolio, loadShipments, loadStaff } from './api.ts';

interface Hit {
  readonly kind: 'project' | 'client' | 'case' | 'shipment' | 'person';
  readonly text: string;
  readonly href: string;
  readonly hay: string;
}

async function loadIndex(): Promise<Hit[]> {
  const [p, cases, shipments, staff] = await Promise.all([
    loadPortfolio().catch(() => ({ clients: [], sites: [] })),
    loadCases().catch(() => null),
    loadShipments().catch(() => undefined),
    loadStaff().catch(() => []),
  ]);
  const hits: Hit[] = [];
  for (const s of p.sites) {
    const text = `${s.projectId} · ${s.name} · ${s.cityName}`;
    hits.push({ kind: 'project', text, href: `/sites/${s.id}/overview`, hay: text });
  }
  for (const c of p.clients) {
    const text = `${c.shortCode} · ${c.name}`;
    hits.push({ kind: 'client', text, href: `/projects`, hay: text });
  }
  for (const c of Array.isArray(cases) ? cases : []) {
    const text = `${c.number} · ${c.title}`;
    hits.push({ kind: 'case', text, href: `/cases?case=${c.id}`, hay: `${text} ${c.clientCode}` });
  }
  for (const s of shipments ?? []) {
    const text = `${s.carrier} ${s.awb} · ${s.stores.join(', ')}`;
    hits.push({ kind: 'shipment', text, href: '/shipments', hay: text });
  }
  for (const m of staff) hits.push({ kind: 'person', text: m.name, href: '/actions', hay: m.name });
  return hits;
}

export function GlobalSearch() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [index, setIndex] = useState<Hit[] | null>(null);
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const hits =
    index && words.length > 0
      ? index.filter((h) => words.every((w) => h.hay.toLowerCase().includes(w))).slice(0, 12)
      : [];
  const go = (h: Hit) => {
    setOpen(false);
    setQ('');
    if (h.href.includes('?')) window.location.assign(h.href);
    else void navigate({ to: h.href });
  };
  return (
    <div className="ocs-search">
      <label htmlFor="ocs-search" className="ocs-visually-hidden">
        {t('shell.search.label')}
      </label>
      <input
        id="ocs-search"
        type="search"
        role="combobox"
        aria-expanded={open && hits.length > 0}
        aria-controls="ocs-search-results"
        className="ocs-topbar__search"
        placeholder={t('shell.search.placeholder')}
        value={q}
        onFocus={() => {
          if (!index) void loadIndex().then(setIndex);
          setOpen(true);
        }}
        onBlur={() => {
          setTimeout(() => {
            setOpen(false);
          }, 150);
        }}
        onChange={(e) => {
          setQ(e.currentTarget.value);
          setOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') setOpen(false);
          if (e.key === 'Enter' && hits[0]) {
            e.preventDefault();
            go(hits[0]);
          }
        }}
      />
      {open && words.length > 0 ? (
        <ul
          id="ocs-search-results"
          role="listbox"
          aria-label={t('shell.search.results')}
          className="ocs-search__results"
        >
          {index === null ? <li>{t('common.loading')}</li> : null}
          {index && hits.length === 0 ? <li>{t('shell.search.none')}</li> : null}
          {hits.map((h) => (
            <li key={`${h.kind}:${h.href}:${h.text}`} role="option" aria-selected={false}>
              <a
                href={h.href}
                onMouseDown={(e) => {
                  e.preventDefault();
                  go(h);
                }}
              >
                <span className="ocs-search__kind">{t(`shell.search.kind.${h.kind}` as MessageKey)}</span>{' '}
                {h.text}
              </a>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
