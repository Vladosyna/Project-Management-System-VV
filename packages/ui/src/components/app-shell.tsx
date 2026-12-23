// The app shell from the Main mockup: navy sidebar (logo, tagline, navigation, signed-in user) and a
// top bar (search, three clocks, EN/中文 switch, notifications).
import { useEffect, useState, type ReactNode } from 'react';
import type { MessageKey } from '@ocs/i18n';
import logoWhite from '../assets/vionvision-logo-white.svg';
import { useI18n } from '../i18n-context.tsx';
import { Icon } from './icon.tsx';

export interface NavItem {
  readonly label: MessageKey;
  readonly href: string;
  readonly active?: boolean;
  /** What waits there; `alert` when some of it is late. */
  readonly count?: number;
  readonly alert?: boolean;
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
  // The bell counts what is late for the person and opens Today, where it stands (on a phone the menu is closed).
  const late = props.nav.find((n) => n.alert)?.count ?? 0;
  const page = props.nav.find((n) => n.active === true)?.href;
  useEffect(() => {
    setMenuOpen(false);
  }, [page]);
  const link = (item: NavItem) => (
    <span key={item.href}>
      {renderLink({
        href: item.href,
        className: 'ocs-nav__link',
        current: item.active === true,
        children: (
          <>
            {t(item.label)}
            {item.count ? (
              <span className={`ocs-nav__count ui-label${item.alert ? ' ocs-nav__count--alert' : ''}`}>
                {item.count}
              </span>
            ) : null}
          </>
        ),
      })}
    </span>
  );

  return (
    <div className="ocs-shell">
      <nav id="ocs-nav" className={`ocs-nav${menuOpen ? ' ocs-nav--open' : ''}`} aria-label={t('nav.label')}>
        <div className="ocs-nav__brand">
          <img className="ocs-nav__logo" src={logoWhite} alt={t('brand.name')} />
          <span className="ocs-nav__tagline">{t('app.tagline')}</span>
        </div>
        {props.nav.map(link)}
        <div className="ocs-nav__user" data-testid="signed-in-user">
          <span className="ocs-visually-hidden">{t('shell.signedInAs', { name: '' })}</span>
          <strong>{props.user.name}</strong>
          {props.user.roles.map((r) => t(roleKey(r))).join(' · ')}
          {props.userMenu ? <div className="ocs-nav__user-menu">{props.userMenu}</div> : null}
        </div>
      </nav>
      <button
        type="button"
        className="ocs-shell__scrim"
        aria-label={t('shell.menu.close')}
        onClick={() => {
          setMenuOpen(false);
        }}
      />
      <main className="ocs-main">
        <header className="ocs-topbar">
          <button
            type="button"
            className="ocs-icon-button ocs-topbar__menu"
            aria-label={t('shell.menu')}
            aria-expanded={menuOpen}
            aria-controls="ocs-nav"
            onClick={() => {
              setMenuOpen(!menuOpen);
            }}
          >
            <Icon name={menuOpen ? 'close' : 'menu'} size={20} />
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
            {CLOCKS.map((c) => `${t(c.label)} ${time(c.zone)}`).join(', ')}
          </span>
          <button
            type="button"
            className="ocs-button ocs-button--quiet"
            aria-label={t('shell.language.toggleLabel')}
            onClick={() => {
              setLanguage(language === 'en' ? 'zh' : 'en');
            }}
          >
            {t('shell.language.toggle')}
          </button>
          {renderLink({
            href: '/',
            className: 'ocs-icon-box ocs-bell',
            current: false,
            children: (
              <>
                <Icon
                  name="bell"
                  size={20}
                  label={late ? t('shell.late', { count: String(late) }) : t('shell.nothingLate')}
                />
                {late ? (
                  <span className="ocs-bell__count ui-label" aria-hidden="true">
                    {late > 99 ? '99+' : late}
                  </span>
                ) : null}
              </>
            ),
          })}
        </header>
        <div className="ocs-content">{props.children}</div>
      </main>
    </div>
  );
}
