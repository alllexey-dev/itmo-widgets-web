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
