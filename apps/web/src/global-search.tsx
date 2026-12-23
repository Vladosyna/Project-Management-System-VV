// Top-bar search (Vlad, 22 Dec: the box did nothing). Searches what the person may already see, in the browser:
// projects / stores (Project ID, name, city), clients, cases (number, title), shipments (AWB, carrier, stores) and
// staff. The lists load once, on first focus, through the same permission-checked endpoints as their pages; a list
// the role may not read is simply left out. Enter opens the first result, Escape closes the list.
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { Icon, useI18n } from '@ocs/ui';
import type { MessageKey } from '@ocs/i18n';
import { pageHref } from './base-path.ts';
import { loadPart } from './load-part.ts';
import { loadCases, loadPortfolio, loadShipments, loadStaff, searchServer } from './api.ts';

interface Hit {
  readonly kind: 'project' | 'client' | 'case' | 'shipment' | 'person' | 'device' | 'commercial';
  readonly text: string;
  readonly href: string;
  readonly hay: string;
}

async function loadIndex(): Promise<{ hits: Hit[]; failed: boolean }> {
  const parts = await Promise.all([
    loadPart(loadPortfolio(), { clients: [], sites: [] }),
    loadPart(loadCases(), []),
    loadPart(loadShipments(), []),
    loadPart(loadStaff(), []),
  ]);
  const [p, cases, shipments, staff] = [parts[0].value, parts[1].value, parts[2].value, parts[3].value];
  const hits: Hit[] = [];
  for (const s of p.sites) {
    const text = `${s.projectId} · ${s.name} · ${s.cityName}`;
    hits.push({ kind: 'project', text, href: `/sites/${s.id}/overview`, hay: text });
  }
  for (const c of p.clients) {
    const text = `${c.shortCode} · ${c.name}`;
    hits.push({ kind: 'client', text, href: `/projects`, hay: text });
  }
  for (const c of cases) {
    const text = `${c.number} · ${c.title}`;
    hits.push({ kind: 'case', text, href: `/cases?case=${c.id}`, hay: `${text} ${c.clientCode}` });
  }
  for (const s of shipments) {
    const text = `${s.carrier} ${s.awb} · ${s.stores.join(', ')}`;
    hits.push({ kind: 'shipment', text, href: '/shipments', hay: text });
  }
  for (const m of staff) hits.push({ kind: 'person', text: m.name, href: '/actions', hay: m.name });
  return { hits, failed: parts.some((x) => x.failed) };
}

export function GlobalSearch() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [index, setIndex] = useState<Hit[] | null>(null);
  const [indexFailed, setIndexFailed] = useState(false);
  const [remoteFailed, setRemoteFailed] = useState(false);
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [remote, setRemote] = useState<Hit[]>([]);
  const box = useRef<HTMLInputElement>(null);
  // "/" goes to the search from anywhere but a field.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '/' || (e.target as HTMLElement).closest('input,textarea,select')) return;
      e.preventDefault();
      box.current?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, []);
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  // SN / MAC / PO are searched on the server, after a short pause in typing.
  useEffect(() => {
    const text = q.trim();
    if (text.length < 3) {
      setRemote([]);
      setRemoteFailed(false);
      return;
    }
    let current = true; // an older, slower answer must not replace a newer one
    const timer = setTimeout(() => {
      void loadPart(searchServer(text), []).then(({ value: rows, failed }) => {
        if (!current) return;
        setRemoteFailed(failed);
        setRemote(
          rows.map((r) => {
            const tab = r.kind === 'device' ? 'technical' : 'commercial';
            return { kind: r.kind, text: r.label, href: `/sites/${r.siteId}/${tab}`, hay: r.label };
          }),
        );
      });
    }, 250);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [q]);
  const local =
    index && words.length > 0 ? index.filter((h) => words.every((w) => h.hay.toLowerCase().includes(w))) : [];
  const hits = [...local, ...remote].slice(0, 15);
  const go = (h: Hit) => {
    setOpen(false);
    setQ('');
    if (h.href.includes('?')) window.location.assign(pageHref(h.href));
    else void navigate({ to: h.href });
  };
  return (
    <div className="ocs-search">
      <label htmlFor="ocs-search" className="ocs-visually-hidden">
        {t('shell.search.label')}
      </label>
      <span className="ocs-topbar__box">
        <Icon name="search" />
        <input
          ref={box}
          id="ocs-search"
          type="search"
          role="combobox"
          aria-expanded={open && hits.length > 0}
          aria-controls="ocs-search-results"
          className="ocs-topbar__search"
          placeholder={t('shell.search.placeholder')}
          value={q}
          onFocus={() => {
            if (!index || indexFailed)
              void loadIndex().then((r) => {
                setIndex(r.hits);
                setIndexFailed(r.failed);
              });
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
        <kbd className="ocs-kbd" aria-hidden="true">
          /
        </kbd>
      </span>
      {open && words.length > 0 ? (
        <ul
          id="ocs-search-results"
          role="listbox"
          aria-label={t('shell.search.results')}
          className="ocs-search__results"
        >
          {index === null ? <li>{t('common.loading')}</li> : null}
          {indexFailed || remoteFailed ? <li>{t('shell.search.incomplete')}</li> : null}
          {index && hits.length === 0 && !indexFailed && !remoteFailed ? (
            <li>{t('shell.search.none')}</li>
          ) : null}
          {hits.map((h) => (
            <li key={`${h.kind}:${h.href}:${h.text}`} role="option" aria-selected={false}>
              <a
                href={pageHref(h.href)}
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
