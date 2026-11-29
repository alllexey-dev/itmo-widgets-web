import { http, type RequestHandler } from 'msw';
import type { FriendsGraph, GraphGroup, GraphLink, GraphUser } from '../features/graph/types';
import { ok, server } from './server';

/**
 * A user of the graph: invented, like everybody in the tests. Without [group] the user is as
 * Backend sends them today, with no word about a group; null is a user known to have none.
 */
export function graphUserOf(
  isu: number,
  name: string,
  pictureUrl: string | null = null,
  group?: GraphGroup | null,
): GraphUser {
  return group === undefined ? { isu, name, pictureUrl } : { isu, name, pictureUrl, group };
}

/** An answer of `GET /api/admin/friends/graph`; links are pairs of ISU numbers. */
export function graphOf(
  users: readonly GraphUser[],
  friendships: readonly (readonly [number, number])[] = [],
  requests: readonly (readonly [number, number])[] = [],
): FriendsGraph {
  const linkOf = ([from, to]: readonly [number, number]): GraphLink => ({ from, to });
  return {
    users: [...users],
    friendships: friendships.map(linkOf),
    requests: requests.map(linkOf),
  };
}

/** Backend's graph route answering [graph], with the number of times it was read. */
export function graphBackend(graph: FriendsGraph): {
  handlers: RequestHandler[];
  reads: () => number;
} {
  let reads = 0;
  return {
    handlers: [
      http.get('*/api/admin/friends/graph', () => {
        reads += 1;
        return ok(graph);
      }),
    ],
    reads: () => reads,
  };
}

export function mockGraph(graph: FriendsGraph): { reads: () => number } {
  const backend = graphBackend(graph);
  server.use(...backend.handlers);
  return backend;
}

/** A repeatable stream of numbers in [0, 1): the invented network is the same on every load. */
function sequence(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

/**
 * An invented friendship network over [users], shaped like the real one: about half of the people
 * have no friends yet; the rest keep to companies of a few classmates (people of one [circleOf],
 * a group name, in the order given), with some friends elsewhere in the group and a few outside
 * it; one in forty knows people everywhere; some requests wait for an answer. Most people have one
 * or two friends. With [widerOf] (wider circles of a user, the nearest first: the course of the
 * faculty, the faculty) more friends are outside the company, and those outside the group are
 * mostly from these circles and not from anywhere, so the network falls into the widest of them.
 */
export function networkOver(
  users: readonly GraphUser[],
  circleOf: (user: GraphUser) => string,
  seed = 2026,
  widerOf: (user: GraphUser) => readonly string[] = () => [],
): FriendsGraph {
  const next = sequence(seed);
  const pick = <T>(items: readonly T[]): T => items[Math.floor(next() * items.length)] as T;
  const social = users.filter(() => next() < 0.52);
  const groups = new Map<string, GraphUser[]>();
  const wider = new Map<string, GraphUser[]>();
  for (const user of social) {
    const circle = circleOf(user);
    groups.set(circle, [...(groups.get(circle) ?? []), user]);
    for (const wide of widerOf(user)) wider.set(wide, [...(wider.get(wide) ?? []), user]);
  }
  const hubSet = new Set<GraphUser>();
  /**
   * Where somebody from outside the group comes from: a wider circle, the nearest most often;
   * [anywhere] when the user has none or, now and then, all the same.
   */
  const outside = (user: GraphUser, anywhere: readonly GraphUser[]): readonly GraphUser[] => {
    const circles = widerOf(user);
    for (const [index, wide] of circles.entries()) {
      const isLast = index === circles.length - 1;
      if (next() < (isLast ? 0.94 : 0.55)) return wider.get(wide) ?? anywhere;
    }
    return anywhere;
  };
  /** The people of the widest circle of a user who know everybody, or else all such people. */
  const hubsNear = (user: GraphUser, all: readonly GraphUser[]): readonly GraphUser[] => {
    const widest = widerOf(user).at(-1);
    if (widest === undefined || next() >= 0.85) return all;
    const near = (wider.get(widest) ?? []).filter((other) => hubSet.has(other));
    return near.length > 0 ? near : all;
  };
  // Companies of three to seven inside a group.
  const companyOf = new Map<number, GraphUser[]>();
  for (const members of groups.values()) {
    for (let start = 0; start < members.length;) {
      const company = members.slice(start, start + 3 + Math.floor(next() * 5));
      for (const member of company) companyOf.set(member.isu, company);
      start += company.length;
    }
  }
  const seen = new Set<string>();
  const pair = (target: [number, number][], a: GraphUser, b: GraphUser) => {
    const key = a.isu < b.isu ? `${a.isu}-${b.isu}` : `${b.isu}-${a.isu}`;
    if (a.isu === b.isu || seen.has(key)) return;
    seen.add(key);
    target.push([a.isu, b.isu]);
  };
  const friendships: [number, number][] = [];
  const requests: [number, number][] = [];
  const hubs = social.filter(() => next() < 0.025);
  for (const hub of hubs) hubSet.add(hub);
  for (const user of social) {
    const company = companyOf.get(user.isu) ?? [];
    const group = groups.get(circleOf(user)) ?? [];
    const hasWider = widerOf(user).length > 0;
    const [inCompany, inGroup] = hasWider ? [0.5, 0.72] : [0.78, 0.94];
    const wanted = next() < 0.7 ? 1 : 2 + Math.floor(next() * 2);
    for (let count = 0; count < wanted; count += 1) {
      const where = next();
      const from =
        where < inCompany && company.length > 1
          ? company
          : where < inGroup
            ? group
            : outside(user, social);
      pair(friendships, user, pick(from));
    }
    // Somebody who knows everybody is first of all known in their own circles.
    if (hubs.length > 0 && next() < 0.07) pair(friendships, user, pick(hubsNear(user, hubs)));
    if (next() < 0.07) pair(requests, user, pick(hasWider ? outside(user, users) : users));
  }
  return graphOf(users, friendships, requests);
}
