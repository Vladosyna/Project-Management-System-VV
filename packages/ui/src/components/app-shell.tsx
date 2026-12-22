// The app shell from the Main mockup: navy sidebar (logo, tagline, navigation, signed-in user) and a
// top bar (search, three clocks, EN/中文 switch, notifications).
import { useEffect, useState, type ReactNode } from 'react';
import type { MessageKey } from '@ocs/i18n';
import logoWhite from '../assets/vionvision-logo-white.svg';
import { useI18n } from '../i18n-context.tsx';

export interface NavItem {
  readonly label: MessageKey;
  readonly href: string;
  readonly active?: boolean;
  /** The section the entry belongs to (Vlad, 7 Dec: grouped by purpose); none = always shown at the top. */
  readonly group?: MessageKey;
}

/** Sections the person opened, remembered in this browser; the section of the current page is always open. */
const OPEN_KEY = 'ocs.nav.open';
function useOpenGroups(): [ReadonlySet<string>, (group: string, open: boolean) => void] {
  const [open, setOpen] = useState<ReadonlySet<string>>(() => {
    try {
      return new Set(JSON.parse(localStorage.getItem(OPEN_KEY) ?? '[]') as string[]);
    } catch {
      return new Set();
    }
  });
  const toggle = (group: string, isOpen: boolean) => {
    const next = new Set(open);
    if (isOpen) next.add(group);
    else next.delete(group);
    setOpen(next);
    localStorage.setItem(OPEN_KEY, JSON.stringify([...next]));
  };
  return [open, toggle];
}

export interface ShellUser {
  readonly name: string;
  /** Role keys, e.g. ['director', 'admin']; shown translated. */
  readonly roles: readonly string[];
}

/** How the app renders a link (e.g. its router's Link); defaults to a plain anchor. */
export type LinkRenderer = (props: {
  href: string;
  className: string;
  current: boolean;
  children: ReactNode;
}) => ReactNode;

const plainLink: LinkRenderer = ({ href, className, current, children }) => (
  <a href={href} className={className} aria-current={current ? 'page' : undefined}>
    {children}
  </a>
);

const CLOCKS = [
  { label: 'shell.clock.beijing', zone: 'Asia/Shanghai' },
  { label: 'shell.clock.madrid', zone: 'Europe/Madrid' },
  { label: 'shell.clock.london', zone: 'Europe/London' },
] as const;

function useMinuteClock(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => {
      setNow(new Date());
    }, 30_000);
    return () => {
      clearInterval(id);
    };
  }, []);
  return now;
}

export function AppShell(props: {
  nav: readonly NavItem[];
  user: ShellUser;
  renderLink?: LinkRenderer;
  /** The signed-in user's own links and buttons (AI agents, passkey, sign out), under their name. */
  userMenu?: ReactNode;
  /** The top-bar search box with its results (the app supplies it; a plain box otherwise). */
  search?: ReactNode;
  children: ReactNode;
}) {
  const { t, language, setLanguage } = useI18n();
  const renderLink = props.renderLink ?? plainLink;
  const now = useMinuteClock();
  const time = (zone: string) =>
    new Intl.DateTimeFormat(language === 'zh' ? 'zh-CN' : 'en-GB', {
      timeZone: zone,
      hour: '2-digit',
      minute: '2-digit',
    }).format(now);
  const roleKey = (role: string) => `role.${role}` as MessageKey;
  // On a narrow screen the menu opens by its button and closes once a page is chosen.
  const [menuOpen, setMenuOpen] = useState(false);
  const page = props.nav.find((n) => n.active === true)?.href;
  useEffect(() => {
    setMenuOpen(false);
  }, [page]);
  const [openGroups, toggleGroup] = useOpenGroups();
  const link = (item: NavItem) => (
    <span key={item.href}>
      {renderLink({
        href: item.href,
        className: 'ocs-nav__link',
        current: item.active === true,
        children: t(item.label),
      })}
    </span>
  );
  const groups = [...new Set(props.nav.flatMap((n) => (n.group ? [n.group] : [])))];

  return (
    <div className="ocs-shell">
      <nav id="ocs-nav" className={`ocs-nav${menuOpen ? ' ocs-nav--open' : ''}`} aria-label={t('nav.label')}>
        <div className="ocs-nav__brand">
          <img className="ocs-nav__logo" src={logoWhite} alt={t('brand.name')} />
          <span className="ocs-nav__tagline">{t('app.tagline')}</span>
        </div>
        {props.nav.filter((n) => !n.group).map(link)}
        {groups.map((group) => {
          const items = props.nav.filter((n) => n.group === group);
          const current = items.some((n) => n.active === true);
          return (
            <details
              key={group}
              className="ocs-nav__group"
              open={current || openGroups.has(group)}
              onToggle={(e) => {
                if (!current) toggleGroup(group, e.currentTarget.open);
              }}
            >
              <summary className="ocs-nav__group-title">{t(group)}</summary>
              {items.map(link)}
            </details>
          );
        })}
        <div className="ocs-nav__user" data-testid="signed-in-user">
          {t('shell.signedInAs', { name: props.user.name })}
          <br />
          {props.user.roles.map((r) => t(roleKey(r))).join(' · ')}
          {props.userMenu ? <div className="ocs-nav__user-menu">{props.userMenu}</div> : null}
        </div>
      </nav>
      <main className="ocs-main">
        <header className="ocs-topbar">
          <button
            type="button"
            className="ocs-button ocs-button--secondary ocs-topbar__menu"
            aria-expanded={menuOpen}
            aria-controls="ocs-nav"
            onClick={() => {
              setMenuOpen(!menuOpen);
              window.scrollTo(0, 0);
            }}
          >
            {t('shell.menu')}
          </button>
          {props.search ?? (
            <>
              <label htmlFor="ocs-search" className="ocs-visually-hidden">
                {t('shell.search.label')}
              </label>
              <input
                id="ocs-search"
                type="search"
                className="ocs-topbar__search"
                placeholder={t('shell.search.placeholder')}
              />
            </>
          )}
          <span className="ocs-topbar__clocks">
            {CLOCKS.map((c) => `${t(c.label)} ${time(c.zone)}`).join(' · ')}
          </span>
          <button
            type="button"
            className="ocs-button ocs-button--secondary"
            aria-label={t('shell.language.toggleLabel')}
            onClick={() => {
              setLanguage(language === 'en' ? 'zh' : 'en');
            }}
          >
            {t('shell.language.toggle')}
          </button>
          <span className="ocs-icon-box" role="img" aria-label={t('shell.notifications')}>
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              aria-hidden="true"
            >
              <path d="M6 16V11a6 6 0 1 1 12 0v5l2 2H4z" />
              <path d="M10 20h4" />
            </svg>
          </span>
        </header>
        <div className="ocs-content">{props.children}</div>
      </main>
    </div>
  );
}
