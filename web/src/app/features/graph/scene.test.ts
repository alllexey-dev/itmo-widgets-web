import { describe, expect, it, vi } from 'vitest';
import type { Bodies, Dot, Point } from './layout';
import type { Network, Person } from './model';
import { MAX_ZOOM, Scene, type SceneEvents } from './scene';

const person = (isu: number, friends: number): Person => ({
  isu,
  name: `Студент ${isu}`,
  pictureUrl: null,
  group: null,
  friends,
  sent: 0,
  received: 0,
});

/** Three people in a row, 100 apart: the middle one is friends with both others. */
const network: Network = {
  people: [person(520001, 1), person(520002, 2), person(520003, 1)],
  links: [
    { source: 0, target: 1, isPending: false },
    { source: 1, target: 2, isPending: false },
  ],
  neighbours: [[1], [0, 2], [1]],
};
const PLACES: Point[] = [
  { x: -100, y: 0 },
  { x: 0, y: 0 },
  { x: 100, y: 0 },
];

/** A layout at rest: the dots stay where the test puts them, and holds are recorded. */
function still(people: readonly Person[] = network.people) {
  const dots: Dot[] = people.map((item, place) => ({
    isu: item.isu,
    place,
    r: 10,
    x: PLACES[place]?.x ?? 0,
    y: PLACES[place]?.y ?? 0,
  }));
  const holds: Point[] = [];
  const heats: number[] = [];
  const released: Dot[] = [];
  /** What the layout was asked to gather by, the latest last; it starts with nothing. */
  const clusters: (Uint16Array | null)[] = [null];
  const bodies: Bodies = {
    dots,
    wires: [],
    step: () => false,
    heat: (target) => void heats.push(target),
    hold: (dot, at) => {
      dot.x = at.x;
      dot.y = at.y;
      holds.push(at);
    },
    release: (dot) => void released.push(dot),
    cluster: (clusterOf) => {
      const isNews = clusterOf !== clusters.at(-1);
      if (isNews) clusters.push(clusterOf);
      return isNews;
    },
  };
  return { bodies, dots, holds, heats, released, clusters };
}

function sceneOf(width = 800, height = 600) {
  const events = {
    invalidate: vi.fn(),
    onHover: vi.fn(),
    onOpen: vi.fn(),
    onPick: vi.fn(),
    onCursor: vi.fn(),
  } satisfies SceneEvents;
  const layout = still();
  const scene = new Scene(events, () => layout.bodies);
  scene.resize(width, height);
  scene.setNetwork(network);
  return { scene, events, ...layout };
}

/** Runs frames, 16 ms apart, until nothing moves. */
function rest(scene: Scene): void {
  let now = 1000;
  for (let frames = 0; frames < 600 && scene.frame(now); frames += 1) now += 16;
}

const at = (scene: Scene, place: number) => {
  const dot = scene.dots[place];
  if (!dot) throw new Error(`no dot ${place}`);
  return scene.screenOf(dot);
};

describe('Scene', () => {
  it('opens on the whole network, centred, with room around it', () => {
    const { scene } = sceneOf();

    const left = at(scene, 0);
    const right = at(scene, 2);

    expect(left.x - left.r).toBeGreaterThanOrEqual(48);
    expect(right.x + right.r).toBeLessThanOrEqual(800 - 48);
    expect((left.x + right.x) / 2).toBeCloseTo(400);
    expect(left.y).toBeCloseTo(300);
  });

  it('finds the dot under a point and nothing in empty space', () => {
    const { scene } = sceneOf();
    const middle = at(scene, 1);

    expect(scene.dotAt(middle.x, middle.y)?.isu).toBe(520002);
    expect(scene.dotAt(middle.x + middle.r + 2, middle.y)?.isu).toBe(520002);
    expect(scene.dotAt(middle.x, middle.y + middle.r + 30)).toBeNull();
  });

  it('picks a person on the first click and opens them on a click when picked', () => {
    const { scene, events } = sceneOf();
    const middle = at(scene, 1);
    const click = () => {
      scene.pointerDown(1, middle.x, middle.y, 'mouse');
      scene.pointerUp(1, middle.x, middle.y);
    };

    click();

    expect(events.onPick.mock.calls).toEqual([[520002]]);
    expect(events.onOpen).not.toHaveBeenCalled();

    // The page answers a pick by selecting the person.
    scene.select(520002);
    click();

    expect(events.onOpen.mock.calls).toEqual([[520002, false]]);
    expect(events.onPick).toHaveBeenCalledTimes(1);
  });

  it('leaves the camera where it is for a person picked by a click', () => {
    const { scene } = sceneOf();
    const first = at(scene, 0);

    scene.pointerDown(1, first.x, first.y, 'mouse');
    scene.pointerUp(1, first.x, first.y);
    scene.select(520001);
    rest(scene);

    expect(at(scene, 0).x).toBeCloseTo(first.x);
    expect(scene.dotAt(first.x, first.y)?.isu).toBe(520001);
    expect(scene.selected?.isu).toBe(520001);
  });

  it('opens anybody in a new tab on a click with a modifier, picked or not', () => {
    const { scene, events } = sceneOf();
    const middle = at(scene, 1);

    scene.pointerDown(1, middle.x, middle.y, 'mouse');
    scene.pointerUp(1, middle.x, middle.y, true);

    expect(events.onOpen.mock.calls).toEqual([[520002, true]]);
    expect(events.onPick).not.toHaveBeenCalled();
  });

  it('picks a person on a tap and nobody on a click in empty space', () => {
    const { scene, events } = sceneOf();
    const first = at(scene, 0);

    scene.pointerDown(7, first.x, first.y, 'touch');
    scene.pointerUp(7, first.x, first.y);
    scene.pointerDown(1, first.x, first.y + 200, 'mouse');
    scene.pointerUp(1, first.x, first.y + 200);

    expect(events.onPick.mock.calls).toEqual([[520001], [null]]);
    expect(events.onOpen).not.toHaveBeenCalled();
  });

  it('drags a person with the pointer without opening them and lets go on release', () => {
    const { scene, events, dots, heats, released } = sceneOf();
    const first = at(scene, 0);
    const before = { ...scene.view };

    scene.pointerDown(1, first.x + 3, first.y, 'mouse');
    scene.pointerMove(1, first.x + 43, first.y + 60, 'mouse');

    const moved = at(scene, 0);
    expect(moved.x).toBeCloseTo(first.x + 40);
    expect(moved.y).toBeCloseTo(first.y + 60);
    expect(scene.view).toEqual(before);
    expect(heats).toEqual([0.3]);

    scene.pointerUp(1, first.x + 43, first.y + 60);

    expect(released).toEqual([dots[0]]);
    expect(heats).toEqual([0.3, 0]);
    expect(events.onOpen).not.toHaveBeenCalled();
    expect(events.onPick).not.toHaveBeenCalled();
  });

  it('moves the picture when the background is dragged', () => {
    const { scene, events } = sceneOf();
    const middle = at(scene, 1);

    scene.pointerDown(1, middle.x, middle.y + 150, 'mouse');
    scene.pointerMove(1, middle.x + 70, middle.y + 120, 'mouse');
    scene.pointerUp(1, middle.x + 70, middle.y + 120);

    const after = at(scene, 1);
    expect(after.x).toBeCloseTo(middle.x + 70);
    expect(after.y).toBeCloseTo(middle.y - 30);
    expect(events.onPick).not.toHaveBeenCalled();
    // The camera is the visitor's now: the next frames do not pull it back.
    rest(scene);
    expect(at(scene, 1).x).toBeCloseTo(middle.x + 70);
  });

  it('treats a press that barely moves as a click', () => {
    const { scene, events } = sceneOf();
    const middle = at(scene, 1);

    scene.pointerDown(1, middle.x, middle.y, 'mouse');
    scene.pointerMove(1, middle.x + 2, middle.y + 2, 'mouse');
    scene.pointerUp(1, middle.x + 2, middle.y + 2);

    expect(events.onPick).toHaveBeenCalledWith(520002);
  });

  it('zooms about the pointer with the wheel, within limits', () => {
    const { scene } = sceneOf();
    const right = at(scene, 2);
    const zoom = scene.view.k;

    scene.wheel(right.x, right.y, -300, false);

    expect(scene.view.k).toBeGreaterThan(zoom);
    expect(at(scene, 2).x).toBeCloseTo(right.x);
    expect(at(scene, 2).y).toBeCloseTo(right.y);

    scene.wheel(right.x, right.y, -100000, false);

    expect(scene.view.k).toBe(MAX_ZOOM);
  });

  it('does not zoom out past half the size of the whole network', () => {
    const { scene } = sceneOf();
    const whole = scene.view.k;

    scene.wheel(400, 300, 100000, false);

    // Three dots fit at more than their own size; out of that the limit is half of 1.
    expect(whole).toBeGreaterThan(1);
    expect(scene.view.k).toBe(0.5);
    expect(scene.minZoom()).toBe(0.5);

    scene.zoomBy(0.1);
    rest(scene);

    expect(scene.view.k).toBe(0.5);
  });

  it('zooms about the middle from the buttons and returns to the whole network', () => {
    const { scene } = sceneOf();
    const whole = { ...scene.view };

    scene.zoomBy(2);
    rest(scene);

    expect(scene.view.k).toBeCloseTo(whole.k * 2, 2);
    expect(at(scene, 1).x).toBeCloseTo(400, 0);

    scene.fit();
    rest(scene);

    expect(scene.view.k).toBeCloseTo(whole.k, 2);
    expect(scene.view.x).toBeCloseTo(whole.x, 0);
  });

  it('zooms about the fingers on a pinch', () => {
    const { scene } = sceneOf();
    const middle = at(scene, 1);
    const zoom = scene.view.k;

    scene.pointerDown(1, middle.x - 50, middle.y, 'touch');
    scene.pointerDown(2, middle.x + 50, middle.y, 'touch');
    scene.pointerMove(1, middle.x - 100, middle.y, 'touch');
    scene.pointerMove(2, middle.x + 100, middle.y, 'touch');

    expect(scene.view.k).toBeCloseTo(zoom * 2);
    expect(at(scene, 1).x).toBeCloseTo(middle.x);

    scene.pointerUp(1, middle.x - 100, middle.y);
    scene.pointerUp(2, middle.x + 100, middle.y);
  });

  it('highlights the person under the mouse with their neighbours and lets go when it leaves', () => {
    const { scene, events } = sceneOf();
    const first = at(scene, 0);

    scene.pointerMove(1, first.x, first.y, 'mouse');
    rest(scene);

    expect(events.onHover).toHaveBeenLastCalledWith(520001);
    expect(events.onCursor).toHaveBeenLastCalledWith('pointer');
    expect([...scene.marks]).toEqual([2, 1, 0]);
    expect(scene.glow).toBe(1);

    scene.pointerLeave();
    rest(scene);

    expect(events.onHover).toHaveBeenLastCalledWith(null);
    expect(scene.glow).toBe(0);
  });

  it('brings a picked person into view with their whole circle and keeps them highlighted', () => {
    const { scene } = sceneOf();
    scene.wheel(0, 0, -2000, false);

    expect(scene.select(520002)).toBe(true);
    rest(scene);

    // Both neighbours with room for their names at the sides, under the card of the picked person.
    const left = at(scene, 0);
    const right = at(scene, 2);
    expect(left.x - left.r).toBeGreaterThanOrEqual(72 - 1);
    expect(right.x + right.r).toBeLessThanOrEqual(800 - 72 + 1);
    expect(at(scene, 1).x).toBeCloseTo(400, 0);
    expect(at(scene, 1).y).toBeGreaterThan(92);
    expect(scene.view.k).toBeLessThanOrEqual(2.2);
    expect([...scene.marks]).toEqual([1, 2, 1]);
    expect(scene.glow).toBe(1);

    expect(scene.select(null)).toBe(true);
    rest(scene);

    expect(scene.selected).toBeNull();
    expect(scene.glow).toBe(0);
  });

  it('fits the circle of a picked person on a narrow canvas too', () => {
    const { scene } = sceneOf(341, 482);

    scene.select(520002);
    rest(scene);

    const left = at(scene, 0);
    const right = at(scene, 2);
    expect(left.x - left.r).toBeGreaterThanOrEqual(52 - 1);
    expect(right.x + right.r).toBeLessThanOrEqual(341 - 52 + 1);
    // Below the two rows the card takes on a phone.
    expect(at(scene, 1).y - at(scene, 1).r).toBeGreaterThan(136);
  });

  it('shows a picked person nobody is linked to alone and close', () => {
    const everybody: Network = {
      people: [...network.people, person(520004, 0)],
      links: network.links,
      neighbours: [...network.neighbours, []],
    };
    const events = {
      invalidate: vi.fn(),
      onHover: vi.fn(),
      onOpen: vi.fn(),
      onPick: vi.fn(),
      onCursor: vi.fn(),
    } satisfies SceneEvents;
    const scene = new Scene(events, (next) => still(next.people).bodies);
    scene.resize(800, 600);
    scene.setNetwork(everybody);

    scene.select(520004);
    rest(scene);

    expect(scene.view.k).toBeGreaterThanOrEqual(1.4);
    expect(at(scene, 3).x).toBeCloseTo(400, 0);
  });

  it('does not pick a person who is not on screen', () => {
    const { scene } = sceneOf();

    expect(scene.select(529999)).toBe(false);
    expect(scene.selected).toBeNull();
  });

  it('jumps instead of moving when the visitor asked for no motion', () => {
    const { scene } = sceneOf();
    scene.isStill = true;

    scene.select(520001);

    // Already where it is heading: the person and their one neighbour, centred between the sides.
    expect((at(scene, 0).x + at(scene, 1).x) / 2).toBeCloseTo(400);
    expect(scene.frame(1000)).toBe(true);
    expect(scene.glow).toBe(1);
    expect(scene.frame(1016)).toBe(false);
  });

  it('keeps the pick and the places of the people who stay when the people change', () => {
    const events = {
      invalidate: vi.fn(),
      onHover: vi.fn(),
      onOpen: vi.fn(),
      onPick: vi.fn(),
      onCursor: vi.fn(),
    } satisfies SceneEvents;
    const seen: ReadonlyMap<number, Point>[] = [];
    const scene = new Scene(events, (next, previous) => {
      seen.push(previous);
      return still(next.people).bodies;
    });
    scene.resize(800, 600);
    scene.setNetwork(network);
    scene.select(520002);

    scene.setNetwork({
      people: [...network.people, person(520004, 0)],
      links: network.links,
      neighbours: [...network.neighbours, []],
    });

    expect(seen[0]?.size).toBe(0);
    expect(seen[1]?.get(520003)).toEqual({ x: 100, y: 0 });
    expect(scene.selected?.isu).toBe(520002);
    expect(scene.dots).toHaveLength(4);
  });

  it('lights the people of a shade for the legend and fades the rest', () => {
    const { scene } = sceneOf();

    // The two at the sides share a shade, the one in the middle has another.
    scene.tint(Uint8Array.of(0, 1, 0), 0);
    rest(scene);

    expect([...scene.marks]).toEqual([1, 0, 1]);
    expect(scene.glow).toBe(1);
    expect(scene.isSpotlit).toBe(true);

    scene.tint(scene.shadeOf, 1);
    rest(scene);

    expect([...scene.marks]).toEqual([0, 1, 0]);

    scene.tint(scene.shadeOf, null);
    rest(scene);

    expect(scene.glow).toBe(0);
    expect(scene.shadeOf).not.toBeNull();
  });

  it('shows the person under the pointer over the light of the legend, and the light over the pick', () => {
    const { scene } = sceneOf();
    scene.select(520001);
    scene.tint(Uint8Array.of(0, 1, 0), 1);
    rest(scene);

    expect([...scene.marks]).toEqual([0, 1, 0]);
    expect(scene.isSpotlit).toBe(true);

    const side = at(scene, 2);
    scene.pointerMove(1, side.x, side.y, 'mouse');
    rest(scene);

    expect([...scene.marks]).toEqual([0, 1, 2]);
    expect(scene.isSpotlit).toBe(false);

    scene.pointerLeave();
    rest(scene);

    expect([...scene.marks]).toEqual([0, 1, 0]);

    scene.tint(scene.shadeOf, null);
    rest(scene);

    // The light is off: the picked person and their circle again.
    expect([...scene.marks]).toEqual([2, 1, 0]);
    expect(scene.glow).toBe(1);
  });

  it('drops a colouring made for other people', () => {
    const { scene } = sceneOf();
    scene.tint(Uint8Array.of(0, 1, 0), 1);
    rest(scene);

    // A colouring of two people does not fit three.
    scene.tint(Uint8Array.of(0, 1), 1);

    expect(scene.shadeOf).toBeNull();
    expect(scene.spot).toBeNull();
    expect(scene.glow).toBe(0);
    expect([...scene.marks]).toEqual([0, 0, 0]);

    scene.tint(Uint8Array.of(0, 1, 0), 1);
    rest(scene);
    scene.setNetwork(network);

    // New people: the colouring comes again with them.
    expect(scene.shadeOf).toBeNull();
    expect(scene.spot).toBeNull();
  });

  it('hands the clusters of a colouring to the layout and brings the new arrangement into view', () => {
    const { scene, events, clusters } = sceneOf();
    const clusterOf = Uint16Array.of(1, 2, 1);
    // The visitor moved the camera away.
    scene.wheel(0, 0, -2000, false);
    rest(scene);
    events.invalidate.mockClear();

    scene.cluster(clusterOf);
    rest(scene);

    expect(clusters.at(-1)).toBe(clusterOf);
    expect(events.invalidate).toHaveBeenCalled();
    // Everybody moves, so the whole picture is shown again.
    expect((at(scene, 0).x + at(scene, 2).x) / 2).toBeCloseTo(400, 0);
    expect(at(scene, 1).y).toBeCloseTo(300, 0);

    events.invalidate.mockClear();
    scene.cluster(clusterOf);

    // The same clusters: nothing moves, nothing to draw.
    expect(events.invalidate).not.toHaveBeenCalled();

    scene.cluster(null);

    expect(clusters.at(-1)).toBeNull();
  });

  it('keeps the picked person in view while the clusters rearrange everybody', () => {
    const { scene, dots } = sceneOf();
    scene.select(520003);
    rest(scene);
    const picked = dots[2];
    if (!picked) throw new Error('no dot');

    scene.cluster(Uint16Array.of(1, 2, 1));
    // The layout carries the person away.
    picked.x += 400;
    rest(scene);

    const seen = at(scene, 2);
    expect(seen.x).toBeGreaterThan(72);
    expect(seen.x).toBeLessThan(800 - 72);
    expect(scene.selected?.isu).toBe(520003);
  });

  it('rearranges at once for a visitor who asked for no motion', () => {
    const events = {
      invalidate: vi.fn(),
      onHover: vi.fn(),
      onOpen: vi.fn(),
      onPick: vi.fn(),
      onCursor: vi.fn(),
    } satisfies SceneEvents;
    // A layout that needs thirty more steps after its clusters change.
    let left = 0;
    const scene = new Scene(events, (next) => ({
      ...still(next.people).bodies,
      step: () => left > 0 && (left -= 1) >= 0,
      cluster: () => {
        left = 30;
        return true;
      },
    }));
    scene.resize(800, 600);
    scene.setNetwork(network);
    scene.isStill = true;

    scene.cluster(Uint16Array.of(1, 2, 1));

    expect(left).toBe(0);
    expect(scene.frame(1000)).toBe(false);
  });

  it('lays new people out by the clusters that come with them', () => {
    const asked: (Uint16Array | null)[] = [];
    const events = {
      invalidate: vi.fn(),
      onHover: vi.fn(),
      onOpen: vi.fn(),
      onPick: vi.fn(),
      onCursor: vi.fn(),
    } satisfies SceneEvents;
    const scene = new Scene(events, (next, _previous, clusterOf) => {
      asked.push(clusterOf);
      return still(next.people).bodies;
    });
    scene.resize(800, 600);
    const clusterOf = Uint16Array.of(1, 1, 2);

    scene.setNetwork(network, clusterOf);
    scene.setNetwork(network);

    expect(asked).toEqual([clusterOf, null]);
  });
});
