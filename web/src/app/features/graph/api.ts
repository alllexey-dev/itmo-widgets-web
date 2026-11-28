/** Every user and every friendship in one answer; admin only. */
export const GRAPH_PATH = '/api/admin/friends/graph';

/** The card of a user in Пользователи, as an app path. */
export function userHref(isu: number): string {
  return `/admin/users/${isu}`;
}
