// Data loading on @tanstack/react-query. A cache key is the request path with its query, so
// `forget(prefix)` makes a whole area stale: `/api/friends`, `/api/admin/moderation`.
import {
  keepPreviousData,
  QueryClient,
  useMutation,
  useQuery,
  useQueryClient,
  type Query,
  type UseMutationResult,
} from '@tanstack/react-query';
import { useCallback, useEffect, useRef } from 'react';
import { api, ApiError, type QueryValue } from '../api/client';
import { errorText } from '../api/errors';
import { useNotify } from './notify';

/** How old an answer on screen gets before it is loaded again by itself. */
const REFRESH_MS = 60_000;
/** A tab that was away loads again on return what is older than this. */
const RETURN_MS = 10_000;
/** How often the ages are looked at. */
const CHECK_MS = 10_000;

/** The session lives in the same cache under a key no path prefix matches. */
export const SESSION_KEY = ['session'] as const;

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        // The cached answer shows at once and a fresh one replaces it on every visit.
        staleTime: 0,
        gcTime: Infinity,
        retry: false,
        // `useResource` refreshes what is on screen itself, quietly.
        refetchOnWindowFocus: false,
        refetchOnReconnect: false,
        // A failed connection is an `ApiError` of the client, not a paused request.
        networkMode: 'always',
      },
      mutations: { retry: false, networkMode: 'always' },
    },
  });
}

/** A request path with its query, empty values dropped: `/api/admin/users?page=0&size=20`. */
export function pathKey(path: string, query?: Record<string, QueryValue>): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== null && value !== '') params.set(key, String(value));
  }
  const search = params.toString();
  return search ? `${path}?${search}` : path;
}

/** Something a page reads: the request and the key of its cached answer. */
export interface Source<T> {
  key: string;
  fetch: (signal?: AbortSignal) => Promise<T>;
}

/** The source of one GET request; its key is the path with the query. */
export function get<T>(path: string, query?: Record<string, QueryValue>): Source<T> {
  return {
    key: pathKey(path, query),
    fetch: (signal) => api.get<T>(path, { query, signal }),
  };
}

/** The state of one source on a page; render it with `Loadable`. */
export interface Resource<T> {
  data: T | undefined;
  error: unknown;
  /** A request the user waits for is running; false during polling and the background refresh. */
  loading: boolean;
  /** Loads again: "Повторить" and manual refreshes. */
  reload: () => void;
}

/** How often to reload, in milliseconds; false or 0 does not. */
type Poll<T> = number | false | ((data: T | undefined) => number | false);

export interface ResourceOptions<T = unknown> {
  /**
   * Reloads every so many milliseconds without the loading state; false or 0 stops. A function
   * decides from the loaded data, for a source that is polled only while something runs:
   * `(job) => (job?.running ? 3000 : false)`.
   */
  poll?: Poll<T>;
  /**
   * How old the answer gets on screen before it is loaded again in the background, in milliseconds: a
   * minute by default. False leaves it until the next visit, for a page a new answer would disturb.
   */
  refresh?: number | false;
}

function intervalOf<T>(poll: Poll<T> | undefined, data: T | undefined): number {
  return (typeof poll === 'function' ? poll(data) : poll) || 0;
}

/** The keys whose running request nobody asked for: it replaces the data without the loading state. */
const quietKeys = new WeakMap<QueryClient, Set<string>>();

function quietOf(client: QueryClient): Set<string> {
  let keys = quietKeys.get(client);
  if (!keys) quietKeys.set(client, (keys = new Set()));
  return keys;
}

/** Loads a key again in the background; a load that is still running is not replaced. */
function loadQuietly(client: QueryClient, key: string, refetch: () => Promise<unknown>): void {
  if (client.isFetching({ queryKey: [key], exact: true }) > 0) return;
  const quiet = quietOf(client);
  quiet.add(key);
  void refetch().finally(() => quiet.delete(key));
}

/** Without access another try changes nothing and would only raise the sign-in dialogs again. */
function isRefused(error: unknown): boolean {
  return error instanceof ApiError && (error.status === 401 || error.status === 403);
}

/**
 * Reads a source. The cached answer shows at once and a fresh one replaces it; when the source
 * changes (a filter, a page) the last data stays until the new answer arrives. What is on screen
 * loads again by itself: every minute while the tab is visible, and when the user returns to it.
 * Null reads nothing.
 */
export function useResource<T>(
  source: Source<T> | null,
  options: ResourceOptions<T> = {},
): Resource<T> {
  const query = useQuery<T>({
    queryKey: [source?.key ?? ''],
    queryFn: ({ signal }) => {
      if (!source) throw new Error('A disabled source cannot be fetched');
      return source.fetch(signal);
    },
    enabled: source !== null,
    placeholderData: keepPreviousData,
  });

  const { refetch } = query;
  const client = useQueryClient();
  const key = source?.key;
  const { poll, refresh = REFRESH_MS } = options;
  const latestPoll = useRef(poll);
  useEffect(() => {
    latestPoll.current = poll;
  });
  const interval = key !== undefined ? intervalOf(poll, query.data) : 0;
  useEffect(() => {
    if (!interval || key === undefined) return;
    const timer = setInterval(() => {
      // The answer of a poll function may change with the clock alone, without a render, so a tick
      // asks it again and idles once it says stop.
      if (!intervalOf(latestPoll.current, client.getQueryData<T>([key]))) return;
      loadQuietly(client, key, refetch);
    }, interval);
    return () => clearInterval(timer);
  }, [client, interval, key, refetch]);

  useEffect(() => {
    if (!refresh || key === undefined) return;
    const check = (limit: number) => {
      if (document.visibilityState === 'hidden') return;
      const state = client.getQueryState([key]);
      if (!state || isRefused(state.error)) return;
      const age = Date.now() - Math.max(state.dataUpdatedAt, state.errorUpdatedAt);
      if (age >= limit) loadQuietly(client, key, refetch);
    };
    const timer = setInterval(() => check(refresh), CHECK_MS);
    const onReturn = () => check(Math.min(refresh, RETURN_MS));
    document.addEventListener('visibilitychange', onReturn);
    window.addEventListener('focus', onReturn);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onReturn);
      window.removeEventListener('focus', onReturn);
    };
  }, [client, key, refetch, refresh]);

  const reload = useCallback(() => {
    if (key !== undefined) quietOf(client).delete(key);
    void refetch();
  }, [client, key, refetch]);
  return {
    data: query.data,
    error: query.error,
    loading: query.isFetching && !(key !== undefined && quietOf(client).has(key)),
    reload,
  };
}

/** Reads one GET path: `useApiQuery<Page>('/api/admin/users', { page, size })`. Null reads nothing. */
export function useApiQuery<T>(
  path: string | null,
  query?: Record<string, QueryValue>,
  options?: ResourceOptions<T>,
): Resource<T> {
  return useResource<T>(path === null ? null : get<T>(path, query), options);
}

function keyOf(query: Query): unknown {
  return query.queryKey[0];
}

/** Page answers are keyed by a path, which starts with a slash; the session key does not. */
function under(prefix = '/') {
  return (query: Query) => {
    const key = keyOf(query);
    return typeof key === 'string' && key.startsWith(prefix);
  };
}

/** Drops every cached page answer; the session is not one of them. */
export function dropPageCache(client: QueryClient): void {
  client.removeQueries({ predicate: under() });
}

/**
 * Makes cached answers stale: every key that starts with the prefix, or all of them. What is on screen
 * loads again at once (under the soft overlay); the rest loads on its next visit. The promise resolves
 * when the visible data is fresh.
 */
export function useForget(): (prefix?: string) => Promise<void> {
  const client = useQueryClient();
  return useCallback((prefix) => client.invalidateQueries({ predicate: under(prefix) }), [client]);
}

export interface ApiMutationOptions<TVars, TData> {
  /** The changing request. */
  run: (vars: TVars) => Promise<TData>;
  /** What the change makes stale: key prefixes for `forget`, or a function of the request. */
  forgets?: readonly string[] | ((vars: TVars, data: TData) => readonly string[]);
  /** The toast after a success. */
  done?: string | ((data: TData, vars: TVars) => string | null);
  /** The fallback text of the error toast; without it the caller shows the error itself. */
  failed?: string;
  /** Texts of the error toast for particular error codes. */
  errors?: Partial<Record<string, string>>;
}

/**
 * A change on Backend that names what it forgets. `mutate(vars)` never throws; `mutateAsync(vars)`
 * rejects with the `ApiError`. `isPending` stays true until the forgotten data on screen is fresh.
 */
export function useApiMutation<TVars = void, TData = unknown>(
  options: ApiMutationOptions<TVars, TData>,
): UseMutationResult<TData, unknown, TVars> {
  const forget = useForget();
  const notify = useNotify();
  // The callbacks read the options of the latest render: a page writes them inline.
  const latest = useRef(options);
  useEffect(() => {
    latest.current = options;
  });
  return useMutation<TData, unknown, TVars>({
    mutationFn: (vars) => latest.current.run(vars),
    onSuccess: async (data, vars) => {
      const { forgets, done } = latest.current;
      const prefixes = typeof forgets === 'function' ? forgets(vars, data) : (forgets ?? []);
      await Promise.all(prefixes.map((prefix) => forget(prefix)));
      const text = typeof done === 'function' ? done(data, vars) : done;
      if (text) notify.show(text);
    },
    onError: (error) => {
      const { failed, errors } = latest.current;
      if (failed) notify.error(errorText(error, failed, errors));
    },
  });
}
