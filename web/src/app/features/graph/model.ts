// The friendship network as the page draws it: people with their number of friends, the links
// between the people on screen and who neighbours whom. Pure data, no layout and no DOM.

import type { FriendsGraph, GraphGroup, GraphUser } from './types';

/** A user of the network with the figures the page shows about them. */
export interface Person {
  isu: number;
  /** The stored name, trimmed; empty when Backend has none. */
  name: string;
  pictureUrl: string | null;
  /** The latest group; null for a user without one and for an answer that names no groups. */
  group: GraphGroup | null;
  /** Accepted friendships, whoever is on screen. */
  friends: number;
  /** Pending requests this person sent. */
  sent: number;
  /** Pending requests this person got. */
  received: number;
}

/**
 * A link between two people on screen, by their places in `Network.people`. A request goes from
 * `source`, who asked, to `target`.
 */
export interface Link {
  source: number;
  target: number;
  /** A request nobody answered yet, drawn dashed with an arrow to the one who was asked. */
  isPending: boolean;
}

/** What is on screen: the people, their links and, per person, the places of the linked ones. */
export interface Network {
  people: Person[];
  links: Link[];
  neighbours: number[][];
}

export interface Totals {
  people: number;
  /** People with neither a friend nor a request: dots without a line. */
  lonely: number;
  friendships: number;
  requests: number;
}

/** The whole answer indexed once: everyone by ISU and the links Backend sent, cleaned. */
export interface Census {
  people: Person[];
  byIsu: Map<number, Person>;
  friendships: [number, number][];
  requests: [number, number][];
  totals: Totals;
  /** Somebody has a group: the answer can be coloured by faculty and by course. */
  hasGroups: boolean;
}

/** Nobody is linked to this person: no friend, no request sent or got. */
export function isLonely(person: Person): boolean {
  return person.friends === 0 && person.sent === 0 && person.received === 0;
}

/** `Имя` as shown: the stored name, or the ISU for a user without one. */
export function nameOf(person: Pick<Person, 'isu' | 'name'>): string {
  return person.name || `ИСУ ${person.isu}`;
}

/**
 * Counts friends and requests per user. A link that names an unknown user, a user with themselves
 * or a pair already seen is dropped: the page draws one line per pair.
 */
export function censusOf(graph: FriendsGraph): Census {
  const people = graph.users.map((user: GraphUser): Person => ({
    isu: user.isu,
    name: user.name.trim(),
    pictureUrl: user.pictureUrl,
    group: user.group ?? null,
    friends: 0,
    sent: 0,
    received: 0,
  }));
  const byIsu = new Map(people.map((person) => [person.isu, person]));
  const seen = new Set<string>();
  const clean = (links: FriendsGraph['friendships'], count: (from: Person, to: Person) => void) => {
    const pairs: [number, number][] = [];
    for (const { from, to } of links) {
      const a = byIsu.get(from);
      const b = byIsu.get(to);
      const key = from < to ? `${from}-${to}` : `${to}-${from}`;
      if (!a || !b || a === b || seen.has(key)) continue;
      seen.add(key);
      count(a, b);
      pairs.push([from, to]);
    }
    return pairs;
  };
  const friendships = clean(graph.friendships, (from, to) => {
    from.friends += 1;
    to.friends += 1;
  });
  const requests = clean(graph.requests, (from, to) => {
    from.sent += 1;
    to.received += 1;
  });
  return {
    people,
    byIsu,
    friendships,
    requests,
    totals: {
      people: people.length,
      lonely: people.filter(isLonely).length,
      friendships: friendships.length,
      requests: requests.length,
    },
    hasGroups: people.some((person) => person.group !== null),
  };
}

/**
 * The network on screen: everyone with a friend or a request, or everyone when `withLonely`. Every
 * link Backend sent is on screen either way; `withLonely` only adds the dots without a line.
 */
export function networkOf(census: Census, withLonely: boolean): Network {
  const people = withLonely ? census.people : census.people.filter((person) => !isLonely(person));
  const place = new Map(people.map((person, index) => [person.isu, index]));
  const neighbours: number[][] = people.map(() => []);
  const links: Link[] = [];
  const add = (pairs: [number, number][], isPending: boolean) => {
    for (const [from, to] of pairs) {
      const source = place.get(from);
      const target = place.get(to);
      if (source === undefined || target === undefined) continue;
      links.push({ source, target, isPending });
      neighbours[source]?.push(target);
      neighbours[target]?.push(source);
    }
  };
  add(census.friendships, false);
  add(census.requests, true);
  return { people, links, neighbours };
}

/** Lower case, `ё` as `е`, spaces collapsed: what a search compares. */
function plain(text: string): string {
  return text.toLowerCase().replaceAll('ё', 'е').replace(/\s+/g, ' ').trim();
}

/**
 * People for a search: every word of the query starts a word of the name, or the query starts the
 * ISU. The best connected come first, then by name. An empty query finds nobody.
 */
export function findPeople(census: Census, query: string, limit: number): Person[] {
  const text = plain(query);
  if (!text) return [];
  const words = text.split(' ');
  const isDigits = /^\d+$/.test(text);
  const found = census.people.filter((person) => {
    if (isDigits) return String(person.isu).startsWith(text);
    const parts = plain(person.name).split(/[ -]/);
    return words.every((word) => parts.some((part) => part.startsWith(word)));
  });
  return found.sort(byFriends).slice(0, limit);
}

/** The best connected people, for a search nobody typed into yet. */
export function topPeople(census: Census, limit: number): Person[] {
  return census.people
    .filter((person) => person.friends > 0)
    .sort(byFriends)
    .slice(0, limit);
}

function byFriends(a: Person, b: Person): number {
  return b.friends - a.friends || nameOf(a).localeCompare(nameOf(b), 'ru') || a.isu - b.isu;
}
