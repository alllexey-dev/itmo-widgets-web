// The cabinet, the map and the other services are separate documents, so coming back to the cabinet
// starts it anew. The tab keeps its last answers: they show at once and fresh ones replace them.
import type { QueryClient } from '@tanstack/react-query';
import { currentVisit, keptUser } from '../../../frame/src/nav';
import { SESSION_KEY } from './data';
import type { User } from './session';

const KEY = 'iw-cabinet';
/** Older answers would rather mislead than help. */
const MAX_AGE_MS = 10 * 60_000;
/** The storage of a tab is about 5 MB for the whole site. */
const MAX_LENGTH = 1_000_000;
/** What staff see about other people never leaves memory. */
const NEVER = ['/api/admin', '/api/moderation'];

interface Remembered {
  at: number;
  /** The sign-in the answers belong to, see `currentVisit`. */
  visit: string | null;
  user: User;
  pages: { key: string; data: unknown; at: number }[];
}

/** Keeps the answers of a signed-in user as the page goes away. */
export function remember(client: QueryClient): void {
  const user = client.getQueryData<User | null>(SESSION_KEY);
  if (!user) {
    forgetRemembered();
    return;
  }
  const pages = client
    .getQueryCache()
    .getAll()
    .flatMap(({ queryKey: [key], state }) =>
      typeof key === 'string' &&
      key.startsWith('/') &&
      !NEVER.some((prefix) => key.startsWith(prefix)) &&
      state.status === 'success' &&
      !state.isInvalidated
        ? [{ key, data: state.data, at: state.dataUpdatedAt }]
        : [],
    );
  const kept: Remembered = { at: Date.now(), visit: currentVisit(), user, pages };
  try {
    const text = JSON.stringify(kept);
    if (text.length > MAX_LENGTH) throw new Error('Too much to keep');
    sessionStorage.setItem(KEY, text);
  } catch {
    // Closed or full storage: the cabinet loads as on a first visit.
    forgetRemembered();
  }
}

/**
 * Puts the kept answers into a new cache; true when there were some. They are used only within the
 * same sign-in and for the person the site's menu in this tab names: a sign-out in any tab or service
 * changes one or the other. The session is asked for again at once.
 */
export function recall(client: QueryClient): boolean {
  let kept: Remembered | null;
  try {
    kept = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as Remembered | null;
  } catch {
    kept = null;
  }
  forgetRemembered();
  if (
    !kept ||
    Date.now() - kept.at > MAX_AGE_MS ||
    kept.visit !== currentVisit() ||
    kept.user.isu !== keptUser()?.isu
  )
    return false;
  client.setQueryData(SESSION_KEY, kept.user);
  for (const { key, data, at } of kept.pages) client.setQueryData([key], data, { updatedAt: at });
  void client.invalidateQueries({ queryKey: SESSION_KEY, refetchType: 'none' });
  return true;
}

export function forgetRemembered(): void {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // Nothing was kept either.
  }
}
