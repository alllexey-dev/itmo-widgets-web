import { AppShell } from '@astryxdesign/core/AppShell';
import { Badge } from '@astryxdesign/core/Badge';
import { Button } from '@astryxdesign/core/Button';
import { Center } from '@astryxdesign/core/Center';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { SideNav, SideNavItem, SideNavSection } from '@astryxdesign/core/SideNav';
import { Spinner } from '@astryxdesign/core/Spinner';
import { CircleAlert } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router';
import { CABINET, Header } from '../../../frame/src/Header';
import { useNav } from '../../../frame/src/nav';
import { errorText } from '../api/errors';
import './cabinet.css';
import { useApiQuery } from './data';
import { formatNumber } from './format';
import { INCOMING_REQUESTS_PATH, NAV, OPEN_CASES_PATH, OPEN_CASES_QUERY } from './nav';
import { usePages } from './pages';
import { BASE, matchRoute, type RouteSpec, type Section } from './router';
import { useFreshBuild } from './freshBuild';
import { displayName, hasAccess, roleLabel, useSession, type User } from './session';
import { SessionDialogs } from './SessionDialogs';

/**
 * Counts next to navigation items: each is one cheap request whose answer Главная and the section
 * share, so `forget` of the area refreshes the badge too.
 */
function useNavCounts(user: User): Partial<Record<Section, number>> {
  const incoming = useApiQuery<unknown[]>(INCOMING_REQUESTS_PATH);
  const cases = useApiQuery<{ total: number }>(
    hasAccess(user, 'moderator') ? OPEN_CASES_PATH : null,
    OPEN_CASES_QUERY,
  );
  return { friends: incoming.data?.length, moderation: cases.data?.total };
}

/** Loads the chunks of the sections this user can open once the browser is idle. */
function usePrefetch(routes: readonly RouteSpec[], user: User) {
  const pages = usePages();
  useEffect(() => {
    const prefetch = () => {
      for (const spec of routes) {
        if (hasAccess(user, spec.access)) void pages.load(spec).catch(() => undefined);
      }
    };
    if ('requestIdleCallback' in window) {
      const id = requestIdleCallback(prefetch, { timeout: 3000 });
      return () => cancelIdleCallback(id);
    }
    const id = setTimeout(prefetch, 1500);
    return () => clearTimeout(id);
  }, [pages, routes, user]);
}

/** Where the cabinet keeps whether the side navigation is collapsed. */
const NAV_COLLAPSED_KEY = 'iw-nav-collapsed';

/** The collapsed state of the side navigation, kept across visits. */
function useNavCollapsed(): [boolean, (isCollapsed: boolean) => void] {
  const [isCollapsed, setState] = useState(() => {
    try {
      return localStorage.getItem(NAV_COLLAPSED_KEY) === '1';
    } catch {
      // Storage can be closed (private mode, a blocked site); the choice then lives for the visit.
      return false;
    }
  });
  const setCollapsed = useCallback((next: boolean) => {
    setState(next);
    try {
      localStorage.setItem(NAV_COLLAPSED_KEY, next ? '1' : '0');
    } catch {
      // See above.
    }
  }, []);
  return [isCollapsed, setCollapsed];
}

function CabinetNav({ user, routes }: { user: User; routes: readonly RouteSpec[] }) {
  const { pathname } = useLocation();
  const section = matchRoute(routes, pathname)?.spec.section;
  const counts = useNavCounts(user);
  usePrefetch(routes, user);
  useFreshBuild();
  const [isCollapsed, setCollapsed] = useNavCollapsed();

  return (
    <SideNav collapsible={{ isCollapsed, onCollapsedChange: setCollapsed }}>
      {NAV.filter((group) => hasAccess(user, group.access)).map((group) => (
        <SideNavSection key={group.id} title={group.title} isHeaderHidden={group.id === 'mine'}>
          {group.items.map((entry) => {
            const count = counts[entry.section];
            return (
              <SideNavItem
                key={entry.section}
                label={entry.label}
                icon={entry.icon}
                href={entry.href}
                isSelected={entry.section === section}
                endContent={count ? <Badge label={formatNumber(count)} /> : undefined}
              />
            );
          })}
        </SideNavSection>
      ))}
    </SideNav>
  );
}

/**
 * A visitor on an address of the shell (back from the login page, say) goes to the login page. A
 * sign-out navigates there itself, with `?next=` where it has one; the router applies that after this
 * renders, so the address bar, which changes at once, says whether there is anything left to do.
 */
function ToLogin() {
  const navigate = useNavigate();
  useEffect(() => {
    const path = window.location.pathname.slice(BASE.length).replace(/\/+$/, '');
    if (path !== '/login') void navigate('/login', { replace: true });
  }, [navigate]);
  return null;
}

/**
 * The cabinet around every section: the header of the site, the side navigation by role, the session
 * dialogs and the page column. For a signed-in tab the header is there while the session loads: it is
 * the same element before and after, so a move from another service does not blink. A visitor goes to the login page.
 */
export function CabinetShell({ routes }: { routes: readonly RouteSpec[] }) {
  const session = useSession();
  const { user } = session;
  // The site's menu remembers whether this tab is signed in: a visitor sees no shell before the login page.
  const isKnown = !!useNav()?.user;
  if (user || (session.status === 'loading' && isKnown))
    return (
      <>
        <AppShell
          contentPadding={0}
          variant="section"
          topNav={
            <Header
              current={CABINET}
              account={
                user
                  ? {
                      name: displayName(user),
                      pictureUrl: user.pictureUrl,
                      role: roleLabel(user),
                      profileHref: '/me',
                      devicesHref: '/me/devices',
                      onSignOut: session.logout,
                    }
                  : undefined
              }
            />
          }
          sideNav={user ? <CabinetNav user={user} routes={routes} /> : undefined}
        >
          {user ? (
            <div className="cabinet-page">
              <Outlet />
            </div>
          ) : (
            <Center padding={10}>
              <Spinner size="lg" aria-label="Загружаем профиль" />
            </Center>
          )}
        </AppShell>
        {user ? <SessionDialogs /> : null}
      </>
    );
  return (
    <Center className="cabinet-waiting">
      {session.status === 'signedOut' ? <ToLogin /> : null}
      {session.status === 'failed' ? (
        <EmptyState
          icon={<CircleAlert size={32} />}
          title="Не удалось загрузить профиль"
          description={errorText(session.error, 'Попробуйте ещё раз')}
          headingLevel={1}
          actions={<Button label="Повторить" variant="secondary" onClick={session.reload} />}
        />
      ) : (
        <Spinner size="lg" aria-label="Загружаем профиль" />
      )}
    </Center>
  );
}
