import { useEffect, useSyncExternalStore } from 'react';

/** `GET /api/nav` of Backend: the visitor and the services they may open. */
export interface NavService {
  id: string;
  name: string;
  /** The service's path on the site, `/map/`. */
  path: string;
  /** A `data:` URI. */
  icon?: string;
}
export interface NavUser {
  isu: number;
  /** Null until ITMO.ID has told it to Backend. */
  name: string | null;
}
export interface Nav {
  user: NavUser | null;
  services: NavService[];
}

const PATH = '/api/nav';
/** The last answer of this tab: the next page shows its header at once and asks again behind it. */
const KEY = 'iw-nav';

function isNav(value: unknown): value is Nav {
  const nav = value as Partial<Nav> | null;
  return typeof nav === 'object' && nav !== null && Array.isArray(nav.services) && 'user' in nav;
}

function kept(): Nav | null {
  try {
    const value: unknown = JSON.parse(sessionStorage.getItem(KEY) ?? 'null');
    return isNav(value) ? value : null;
  } catch {
    return null;
  }
}

let elsewhere: string | undefined;

/**
 * For a service that still answers on a domain of its own: links lead to the site, and the menu of the
 * visitor, which only the site can ask for, is left out. Call it before `start`.
 */
export function configureSite(origin: string) {
  elsewhere = origin === window.location.origin ? undefined : origin;
}

/** The site's origin while this page is on another one. */
export const siteElsewhere = () => elsewhere;

/** Services are separate documents: an absolute address leaves the router of the current one. */
export const siteUrl = (path: string) => (elsewhere ?? window.location.origin) + path;

let current: Nav | null | undefined;
let asked = 0;
const listeners = new Set<() => void>();

function publish(next: Nav | null) {
  current = next;
  try {
    if (next) sessionStorage.setItem(KEY, JSON.stringify(next));
    else sessionStorage.removeItem(KEY);
  } catch {
    // Storage is closed: the next page asks before it knows the menu.
  }
  listeners.forEach((listener) => listener());
}

function read(): Nav | null {
  if (current === undefined) current = kept();
  return current;
}

/** Asks again: after a sign-in, and once per page. A failure keeps the last answer. */
export async function refreshNav(): Promise<void> {
  if (elsewhere) return;
  const turn = ++asked;
  try {
    const response = await fetch(PATH, {
      headers: { Accept: 'application/json' },
      credentials: 'same-origin',
    });
    const body = (await response.json()) as { success?: boolean; data?: unknown };
    if (turn === asked && response.ok && body.success && isNav(body.data)) publish(body.data);
  } catch {
    // Backend is down: a public service still opens, with the menu it knows.
  }
}

/** Forgets the visitor and all this tab kept for them: on a sign-out, before anybody else uses it. */
export function forgetNav() {
  asked += 1;
  startVisit();
  try {
    sessionStorage.clear();
  } catch {
    // Storage is closed: nothing was kept.
  }
  publish(null);
}

/** Changes with every sign-in and sign-out in this browser, in any tab. */
const VISIT_KEY = 'iw-visit';

/** What a page keeps for its visitor is good only while this stays the same. */
export function currentVisit(): string | null {
  try {
    return localStorage.getItem(VISIT_KEY);
  } catch {
    return null;
  }
}

/** Another person may be here from now on. */
export function startVisit() {
  try {
    localStorage.setItem(VISIT_KEY, `${Date.now()}-${Math.random().toString(36).slice(2)}`);
  } catch {
    // Storage is closed: nothing is kept there either.
  }
}

/** The visitor in the last answer of this tab. */
export const keptUser = (): NavUser | null => kept()?.user ?? null;

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

let isFresh = false;

/** The visitor and the menu; null until the first answer of this tab. */
export function useNav(): Nav | null {
  useEffect(() => {
    if (isFresh) return;
    isFresh = true;
    void refreshNav();
  }, []);
  return useSyncExternalStore(subscribe, read, () => null);
}

/** A test starts as a new page. */
export function resetNavForTests() {
  current = undefined;
  elsewhere = undefined;
  isFresh = false;
  asked += 1;
}

/** Ends this browser's connection. Throws when Backend did not confirm it. */
export async function signOut(): Promise<void> {
  const response = await fetch('/api/client/self', {
    method: 'DELETE',
    headers: { Accept: 'application/json', 'X-Web-Request': '1' },
    credentials: 'same-origin',
  });
  // 401: the connection is gone already.
  if (!response.ok && response.status !== 401) throw new Error(`HTTP ${response.status}`);
  forgetNav();
}
