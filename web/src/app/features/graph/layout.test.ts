import { describe, expect, it } from 'vitest';
import { graphUserOf, networkOver } from '../../test/graph';
import { Layout, radiusOf } from './layout';
import { censusOf, networkOf } from './model';

const users = Array.from({ length: 120 }, (_, index) =>
  graphUserOf(510000 + index, `Студент ${index + 1}`),
);
const census = censusOf(networkOver(users, (user) => `G${user.isu % 4}`));

function settled(layout: Layout): number {
  let steps = 0;
  while (layout.step()) steps += 1;
  return steps;
}

/**
 * Clusters that have nothing to do with the friendships (those follow `isu % 4`): the hardest
 * case, every friendship may cross them.
 */
const clustersOf = (layout: Layout) => Uint16Array.from(layout.dots, (dot) => (dot.isu % 3) + 1);

/** How far a person is from the middle of their cluster, on average. */
function spreadOf(layout: Layout, clusterOf: Uint16Array): number {
  const middles = new Map<number, { x: number; y: number; people: number }>();
  for (const dot of layout.dots) {
    const middle = middles.get(clusterOf[dot.place] ?? 0) ?? { x: 0, y: 0, people: 0 };
    middle.x += dot.x;
    middle.y += dot.y;
    middle.people += 1;
    middles.set(clusterOf[dot.place] ?? 0, middle);
  }
  let total = 0;
  for (const dot of layout.dots) {
    const middle = middles.get(clusterOf[dot.place] ?? 0);
    if (!middle) continue;
    total += Math.hypot(dot.x - middle.x / middle.people, dot.y - middle.y / middle.people);
  }
  return total / layout.dots.length;
}

/** The length of a link, on average. */
function linkOf(layout: Layout): number {
  const total = layout.wires.reduce(
    (sum, wire) => sum + Math.hypot(wire.source.x - wire.target.x, wire.source.y - wire.target.y),
    0,
  );
  return total / layout.wires.length;
}

describe('Layout', () => {
  it('comes to rest with every dot placed and no two dots on each other', () => {
    const layout = new Layout(networkOf(census, false));

    const steps = settled(layout);

    expect(steps).toBeGreaterThan(50);
    expect(steps).toBeLessThan(1000);
    for (const dot of layout.dots) {
      expect(Number.isFinite(dot.x) && Number.isFinite(dot.y)).toBe(true);
    }
    for (const [index, a] of layout.dots.entries()) {
      for (const b of layout.dots.slice(index + 1)) {
        expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan((a.r + b.r) * 0.8);
      }
    }
  });

  it('lays the same network out the same way every time', () => {
    const first = new Layout(networkOf(census, false));
    const second = new Layout(networkOf(census, false));
    settled(first);
    settled(second);

    expect(second.dots.map((dot) => [dot.x, dot.y])).toEqual(
      first.dots.map((dot) => [dot.x, dot.y]),
    );
  });

  it('gives a person with more friends a larger dot', () => {
    expect(radiusOf(0)).toBeLessThan(radiusOf(1));
    expect(radiusOf(1)).toBeLessThan(radiusOf(5));
    expect(radiusOf(24)).toBeLessThan(radiusOf(1) * 3);
    const network = networkOf(census, false);
    const layout = new Layout(network);
    const busiest = network.people.reduce((a, b) => (b.friends > a.friends ? b : a));

    expect(layout.dots.find((dot) => dot.isu === busiest.isu)?.r).toBe(radiusOf(busiest.friends));
  });

  it('starts the people who were on screen where they were and the rest around them', () => {
    const before = new Layout(networkOf(census, false));
    settled(before);
    const places = new Map(before.dots.map((dot) => [dot.isu, { x: dot.x, y: dot.y }]));

    const after = new Layout(networkOf(census, true), places);

    expect(after.dots.length).toBeGreaterThan(before.dots.length);
    const reach = Math.max(...[...places.values()].map((at) => Math.hypot(at.x, at.y)));
    for (const dot of after.dots) {
      const was = places.get(dot.isu);
      if (was) expect([dot.x, dot.y]).toEqual([was.x, was.y]);
      // Those who join start around the picture, not inside it.
      else expect(Math.hypot(dot.x, dot.y)).toBeGreaterThan(reach);
    }
    expect(after.step()).toBe(true);
  });

  it('gathers the people of a cluster and still keeps friends near each other', () => {
    const plain = new Layout(networkOf(census, false));
    settled(plain);
    const clusterOf = clustersOf(plain);
    const gathered = new Layout(networkOf(census, false), new Map(), clusterOf);

    settled(gathered);

    // Visibly closer to their own than friendships alone put them...
    expect(spreadOf(gathered, clusterOf)).toBeLessThan(spreadOf(plain, clusterOf) * 0.8);
    // ...and not torn from their friends: a link is longer, not several times as long.
    expect(linkOf(gathered)).toBeLessThan(linkOf(plain) * 2);
    for (const [index, a] of gathered.dots.entries()) {
      for (const b of gathered.dots.slice(index + 1)) {
        expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan((a.r + b.r) * 0.8);
      }
    }
  });

  it('moves to the clusters from where the dots are, without a jump, and back again', () => {
    const layout = new Layout(networkOf(census, false));
    settled(layout);
    const clusterOf = clustersOf(layout);
    const plain = spreadOf(layout, clusterOf);
    const places = layout.dots.map((dot) => ({ x: dot.x, y: dot.y }));

    expect(layout.cluster(clusterOf)).toBe(true);
    expect(layout.step()).toBe(true);

    // One step from a layout at rest is a small one.
    for (const [index, dot] of layout.dots.entries()) {
      const was = places[index];
      if (was) expect(Math.hypot(dot.x - was.x, dot.y - was.y)).toBeLessThan(40);
    }

    settled(layout);

    expect(spreadOf(layout, clusterOf)).toBeLessThan(plain * 0.8);
    // The same clusters again are no news.
    expect(layout.cluster(clusterOf)).toBe(false);
    expect(layout.step()).toBe(false);

    expect(layout.cluster(null)).toBe(true);
    settled(layout);

    // Friendships alone again: as spread out as before.
    expect(spreadOf(layout, clusterOf)).toBeGreaterThan(plain * 0.9);
  });

  it('leaves the people of no cluster to their friends and ignores a list for other people', () => {
    const plain = new Layout(networkOf(census, false));
    settled(plain);

    // Nobody is of a cluster: nothing to gather.
    const loose = new Layout(
      networkOf(census, false),
      new Map(),
      new Uint16Array(plain.dots.length),
    );
    settled(loose);

    expect(loose.dots.map((dot) => [dot.x, dot.y])).toEqual(
      plain.dots.map((dot) => [dot.x, dot.y]),
    );
    expect(plain.cluster(new Uint16Array(3).fill(1))).toBe(false);
    expect(plain.step()).toBe(false);
  });

  it('holds a dragged dot where it is put and lets it go', () => {
    const layout = new Layout(networkOf(census, false));
    settled(layout);
    const dot = layout.dots[0];
    if (!dot) throw new Error('no dots');

    layout.hold(dot, { x: 300, y: -200 });
    layout.heat(0.3);
    layout.step();

    expect([dot.x, dot.y]).toEqual([300, -200]);

    layout.release(dot);
    layout.heat(0);
    settled(layout);

    expect(Math.hypot(dot.x - 300, dot.y + 200)).toBeGreaterThan(20);
  });
});
