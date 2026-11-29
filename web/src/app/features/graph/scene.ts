// The graph as it is on screen, without a DOM: the dots and their layout, the camera, what is under
// the pointer and what is picked. The canvas component feeds it pointer input and sizes and asks it
// for a frame; `paint.ts` draws it. Everything that moves (the layout, the camera, the highlight)
// advances in `frame`, so there is one loop and it stops when nothing moves.

import { DRAG_HEAT, Layout, type Bodies, type Dot, type Point } from './layout';
import type { Network, Person } from './model';

/** The camera: a point of the layout is on screen at `point * k + (x, y)`. */
export interface View {
  x: number;
  y: number;
  k: number;
}

export type Cursor = 'default' | 'pointer' | 'grabbing';

/** What kind of pointer a press came from: only a mouse hovers. */
export type PointerKind = 'mouse' | 'touch' | 'pen';

export interface SceneEvents {
  /** Something changed: a frame is due. */
  invalidate(): void;
  /** The dot under the pointer, or being dragged, changed. */
  onHover(isu: number | null): void;
  /**
   * A click on the picked person, or a click with a modifier on anybody: open the person, in a new
   * tab when the modifier was held.
   */
  onOpen(isu: number, inNewTab: boolean): void;
  /** A click on a dot picks the person; a click on empty space picks nobody. */
  onPick(isu: number | null): void;
  onCursor(cursor: Cursor): void;
}

/** The closest the camera comes, and the farthest it may ever be. */
export const MAX_ZOOM = 4;
const MIN_ZOOM = 0.02;
/** How far out of the whole network the camera goes: the network at half its size on screen. */
const OUT_OF_FIT = 0.5;
/** The whole network never fills the screen with a few huge dots. */
const FIT_ZOOM = 1.8;
/** A picked person without anybody around is shown at least this close. */
const FOCUS_ZOOM = 1.4;
/** A picked person with their circle is never closer than this, however small the circle. */
const CIRCLE_ZOOM = 2.2;
/**
 * Room kept free around a picked person's circle, in screen pixels: names hang under the dots and
 * reach to the sides, and the card of the picked person covers the top (two rows on a phone).
 */
const CIRCLE_SIDE = 72;
const CIRCLE_SIDE_NARROW = 52;
const CIRCLE_BOTTOM = 64;
const CIRCLE_TOP = 92;
const CIRCLE_TOP_NARROW = 136;
const NARROW = 520;
/** Free room around the network when all of it is in view, in screen pixels. */
const FIT_PADDING = 48;
/** A press that moves less than this is a click, in screen pixels. */
const CLICK_SLOP = 5;
/** How far outside a dot a pointer still counts as on it, in screen pixels. */
const HIT_SLOP = 4;
/** Time constants of the camera and of the highlight, in milliseconds. */
const CAMERA_MS = 110;
const GLOW_MS = 80;
/** The first layout runs this long before the first frame, so the page opens on a formed picture. */
const SETTLE_MS = 60;
const SETTLE_STEPS = 400;
/** Without motion a new arrangement is computed at once, for no longer than this. */
const STILL_MS = 250;

interface Press {
  pointer: number;
  kind: PointerKind;
  startX: number;
  startY: number;
  lastX: number;
  lastY: number;
  dot: Dot | null;
  /** Where on the dot it was taken, so it does not jump under the pointer. */
  grab: Point;
  hasMoved: boolean;
}

interface Pinch {
  distance: number;
  view: View;
  /** The point of the layout between the two fingers when the pinch began. */
  anchor: Point;
}

function clamp(value: number, low: number, high: number): number {
  return Math.min(high, Math.max(low, value));
}

export class Scene {
  people: Person[] = [];
  dots: Dot[] = [];
  bodies: Bodies | null = null;
  view: View = { x: 0, y: 0, k: 1 };
  width = 0;
  height = 0;
  /** The picked person, shown with a ring and kept highlighted while nothing is hovered. */
  selected: Dot | null = null;
  hovered: Dot | null = null;
  /** How far the highlight is in, 0 to 1. */
  glow = 0;
  /**
   * Per place: 2 the highlighted dot itself, 1 a neighbour of it, 0 anybody else. Under a
   * spotlight the people of its shade are 1 and nobody is 2.
   */
  marks = new Uint8Array(0);
  /** The colouring: per place the shade of the person, null when the dots are one colour. */
  shadeOf: Uint8Array | null = null;
  /** The shade the legend holds a light on, null for none. */
  spot: number | null = null;
  /** No motion on request of the visitor: the camera and the highlight jump. */
  isStill = false;

  private neighbours: number[][] = [];
  /** What the marks show: a person with their circle, or the people of a shade. */
  private lit: Dot | number | null = null;
  private dragged: Dot | null = null;
  private press: Press | null = null;
  private pinch: Pinch | null = null;
  private readonly pointers = new Map<number, Point>();
  /** Where the mouse is over the canvas, so the hover follows dots that move under a still pointer. */
  private mouse: Point | null = null;
  /** Where the camera is heading; `keep` holds the aim after it is reached (the whole network). */
  private aim: { target: () => View; keep: boolean } | null = null;
  private lastFrame = 0;
  private cursor: Cursor = 'default';
  private hasSize = false;
  /** The person a click on the canvas just picked: the camera stays where the visitor is looking. */
  private pickedHere: number | null = null;

  constructor(
    private readonly events: SceneEvents,
    private readonly layoutOf: (
      network: Network,
      previous: ReadonlyMap<number, Point>,
      clusterOf: Uint16Array | null,
    ) => Bodies = (network, previous, clusterOf) => new Layout(network, previous, clusterOf),
  ) {}

  // ---------------------------------------------------------------- content

  /**
   * Replaces the people on screen. Those who stay keep their places, the pick and the hover.
   * `clusterOf` gathers them as a colouring asks (`cluster`), from the first layout on.
   */
  setNetwork(network: Network, clusterOf: Uint16Array | null = null): void {
    const isFirst = this.bodies === null;
    const previous = new Map(this.dots.map((dot) => [dot.isu, { x: dot.x, y: dot.y }]));
    const bodies = this.layoutOf(network, previous, clusterOf);
    this.bodies = bodies;
    this.people = network.people;
    this.dots = bodies.dots;
    this.neighbours = network.neighbours;
    this.marks = new Uint8Array(this.dots.length);
    const byIsu = new Map(this.dots.map((dot) => [dot.isu, dot]));
    const kept = (dot: Dot | null) => (dot ? (byIsu.get(dot.isu) ?? null) : null);
    this.selected = kept(this.selected);
    // A colouring names places of the people it was made for: the next one comes with `tint`.
    this.shadeOf = null;
    this.spot = null;
    this.lit = typeof this.lit === 'number' ? null : kept(this.lit);
    this.dragged = null;
    this.press = null;
    this.setHovered(kept(this.hovered));
    this.mark();
    if (isFirst) {
      const until = performance.now() + SETTLE_MS;
      for (let steps = 0; steps < SETTLE_STEPS && performance.now() < until; steps += 1) {
        if (!bodies.step()) break;
      }
      this.aim = { target: () => this.fitView(), keep: true };
      this.settleCamera();
    } else if (this.aim?.keep !== true && !this.selected) {
      // More or fewer people: bring all of them into view again.
      this.aim = { target: () => this.fitView(), keep: true };
    }
    this.events.invalidate();
  }

  /** The size of the canvas in CSS pixels. The middle of the picture stays in the middle. */
  resize(width: number, height: number): void {
    if (width === this.width && height === this.height) return;
    this.view.x += (width - this.width) / 2;
    this.view.y += (height - this.height) / 2;
    this.width = width;
    this.height = height;
    if (!this.hasSize && width > 0 && height > 0) {
      this.hasSize = true;
      this.settleCamera();
    }
    this.events.invalidate();
  }

  /**
   * Picks a person by ISU (null picks nobody) and brings them to the middle, unless a click on
   * their dot picked them. Returns false when the person is not on screen.
   */
  select(isu: number | null): boolean {
    const dot = isu === null ? null : (this.dots.find((item) => item.isu === isu) ?? null);
    if (dot !== this.selected) {
      this.selected = dot;
      this.events.invalidate();
    }
    // A person picked by a click is under the pointer already: moving the camera would take the
    // dot away from a second click. A person found elsewhere (the search, the address) is brought in.
    const isPickedHere = isu !== null && isu === this.pickedHere;
    this.pickedHere = null;
    if (dot && !isPickedHere) {
      this.aim = { target: () => this.viewOnCircle(dot), keep: false };
      if (this.hasSize && this.isStill) this.settleCamera();
    }
    return dot !== null || isu === null;
  }

  /**
   * Colours the people: `shadeOf` holds a shade per place of the network (null for one colour),
   * `spot` is the shade to hold a light on, as the legend asks. The painter maps shades to colours.
   */
  tint(shadeOf: Uint8Array | null, spot: number | null = null): void {
    const fits = shadeOf !== null && shadeOf.length === this.dots.length;
    const next = fits ? shadeOf : null;
    const isNew = next !== this.shadeOf;
    this.shadeOf = next;
    this.spot = fits ? spot : null;
    if (isNew && typeof this.lit === 'number') {
      // Other shades under a light: it moves to the new one, or goes out at once, since there is
      // nobody left to fade back from.
      this.lit = this.spot;
      if (this.lit === null) this.glow = 0;
      this.mark();
    }
    this.events.invalidate();
  }

  /**
   * Gathers the people by cluster, one per place and 0 for none (the faculties or the courses of
   * a colouring), or lets them go back to the layout of friendships alone (null). The dots move
   * to the new arrangement; a visitor who asked for no motion gets it at once.
   */
  cluster(clusterOf: Uint16Array | null): void {
    const bodies = this.bodies;
    if (!bodies?.cluster(clusterOf)) return;
    if (this.isStill) {
      const until = performance.now() + STILL_MS;
      for (let steps = 0; steps < SETTLE_STEPS && performance.now() < until; steps += 1) {
        if (!bodies.step()) break;
      }
    }
    // Everybody moves: the camera follows the picked person, or else shows the whole picture.
    const selected = this.selected;
    if (selected) this.aim = { target: () => this.viewOnCircle(selected), keep: false };
    else if (this.aim?.keep !== true) this.aim = { target: () => this.fitView(), keep: true };
    if (this.isStill) this.settleCamera();
    this.events.invalidate();
  }

  /** The marks show the people of a shade, not a person and their circle. */
  get isSpotlit(): boolean {
    return typeof this.lit === 'number';
  }

  // ---------------------------------------------------------------- camera

  /** The camera that shows the whole network with room around it. */
  fitView(): View {
    if (this.dots.length === 0 || this.width === 0 || this.height === 0) {
      return { x: this.width / 2, y: this.height / 2, k: 1 };
    }
    let left = Infinity;
    let top = Infinity;
    let right = -Infinity;
    let bottom = -Infinity;
    for (const dot of this.dots) {
      left = Math.min(left, dot.x - dot.r);
      right = Math.max(right, dot.x + dot.r);
      top = Math.min(top, dot.y - dot.r);
      bottom = Math.max(bottom, dot.y + dot.r);
    }
    const roomX = Math.max(1, this.width - 2 * FIT_PADDING);
    const roomY = Math.max(1, this.height - 2 * FIT_PADDING);
    const k = clamp(
      Math.min(roomX / Math.max(1, right - left), roomY / Math.max(1, bottom - top)),
      MIN_ZOOM,
      FIT_ZOOM,
    );
    return {
      k,
      x: this.width / 2 - ((left + right) / 2) * k,
      y: this.height / 2 - ((top + bottom) / 2) * k,
    };
  }

  /** The lowest zoom the visitor can reach: a bit out of the whole network, no farther. */
  minZoom(): number {
    return Math.max(MIN_ZOOM, Math.min(this.fitView().k, 1) * OUT_OF_FIT);
  }

  /**
   * The camera that shows a person with everybody linked to them, in the room the card of the
   * picked person and the names leave free. A person without links is shown alone, closer.
   */
  private viewOnCircle(dot: Dot): View {
    const isNarrow = this.width < NARROW;
    const top = isNarrow ? CIRCLE_TOP_NARROW : CIRCLE_TOP;
    const side = isNarrow ? CIRCLE_SIDE_NARROW : CIRCLE_SIDE;
    const roomX = Math.max(1, this.width - 2 * side);
    const roomY = Math.max(1, this.height - top - CIRCLE_BOTTOM);
    let left = dot.x - dot.r;
    let right = dot.x + dot.r;
    let up = dot.y - dot.r;
    let down = dot.y + dot.r;
    const circle = this.neighbours[dot.place] ?? [];
    for (const place of circle) {
      const other = this.dots[place];
      if (!other) continue;
      left = Math.min(left, other.x - other.r);
      right = Math.max(right, other.x + other.r);
      up = Math.min(up, other.y - other.r);
      down = Math.max(down, other.y + other.r);
    }
    const k =
      circle.length === 0
        ? Math.max(this.view.k, FOCUS_ZOOM)
        : clamp(Math.min(roomX / (right - left), roomY / (down - up)), MIN_ZOOM, CIRCLE_ZOOM);
    return {
      k,
      x: side + roomX / 2 - ((left + right) / 2) * k,
      y: top + roomY / 2 - ((up + down) / 2) * k,
    };
  }

  /** Shows the whole network and keeps it in view while the layout still moves. */
  fit(): void {
    this.aim = { target: () => this.fitView(), keep: true };
    if (this.isStill) this.settleCamera();
    this.events.invalidate();
  }

  /** Zooms about the middle of the canvas: the buttons. */
  zoomBy(factor: number): void {
    const from = this.aim && !this.aim.keep ? this.aim.target() : this.view;
    const to = this.zoomed(from, this.width / 2, this.height / 2, factor);
    this.aim = { target: () => to, keep: false };
    if (this.isStill) this.settleCamera();
    this.events.invalidate();
  }

  private zoomed(view: View, x: number, y: number, factor: number): View {
    const k = clamp(view.k * factor, Math.min(view.k, this.minZoom()), MAX_ZOOM);
    const scale = k / view.k;
    return { k, x: x - (x - view.x) * scale, y: y - (y - view.y) * scale };
  }

  /** Puts the camera where it is heading at once. */
  private settleCamera(): void {
    if (!this.aim || !this.hasSize) return;
    this.view = this.aim.target();
    if (!this.aim.keep) this.aim = null;
  }

  /** The camera is the visitor's from now on. */
  private takeCamera(): void {
    this.aim = null;
  }

  // ---------------------------------------------------------------- geometry

  toLayout(x: number, y: number): Point {
    return { x: (x - this.view.x) / this.view.k, y: (y - this.view.y) / this.view.k };
  }

  /** Where a dot is on screen, with its radius there. */
  screenOf(dot: Dot): { x: number; y: number; r: number } {
    const { x, y, k } = this.view;
    return { x: dot.x * k + x, y: dot.y * k + y, r: dot.r * k };
  }

  /** The dot at a point of the screen: the one whose edge the point is deepest inside. */
  dotAt(x: number, y: number): Dot | null {
    const point = this.toLayout(x, y);
    const slop = HIT_SLOP / this.view.k;
    let best: Dot | null = null;
    let depth = slop;
    for (const dot of this.dots) {
      const outside = Math.hypot(dot.x - point.x, dot.y - point.y) - dot.r;
      if (outside <= depth) {
        best = dot;
        depth = outside;
      }
    }
    return best;
  }

  /** The dot of a person on screen. */
  dotOf(isu: number): Dot | null {
    return this.dots.find((dot) => dot.isu === isu) ?? null;
  }

  // ---------------------------------------------------------------- pointer

  pointerDown(pointer: number, x: number, y: number, kind: PointerKind): void {
    this.pointers.set(pointer, { x, y });
    if (this.pointers.size === 2) {
      this.dropDrag();
      this.press = null;
      const [a, b] = [...this.pointers.values()] as [Point, Point];
      this.pinch = {
        distance: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
        view: { ...this.view },
        anchor: this.toLayout((a.x + b.x) / 2, (a.y + b.y) / 2),
      };
      this.takeCamera();
      return;
    }
    if (this.pointers.size > 2) return;
    const dot = this.dotAt(x, y);
    const at = this.toLayout(x, y);
    this.press = {
      pointer,
      kind,
      startX: x,
      startY: y,
      lastX: x,
      lastY: y,
      dot,
      grab: dot ? { x: at.x - dot.x, y: at.y - dot.y } : { x: 0, y: 0 },
      hasMoved: false,
    };
  }

  pointerMove(pointer: number, x: number, y: number, kind: PointerKind): void {
    const held = this.pointers.get(pointer);
    if (kind === 'mouse') this.mouse = { x, y };
    if (!held) {
      // A pointer that is not pressed only hovers, and only a mouse does that.
      if (kind === 'mouse') this.setHovered(this.dotAt(x, y));
      return;
    }
    held.x = x;
    held.y = y;
    if (this.pinch) {
      this.movePinch();
      return;
    }
    const press = this.press;
    if (!press || press.pointer !== pointer) return;
    if (!press.hasMoved) {
      if (Math.hypot(x - press.startX, y - press.startY) < CLICK_SLOP) return;
      press.hasMoved = true;
      if (press.dot) {
        this.dragged = press.dot;
        this.bodies?.heat(DRAG_HEAT);
        this.setHovered(press.dot);
      } else {
        this.takeCamera();
      }
      this.setCursor('grabbing');
    }
    if (press.dot) {
      const at = this.toLayout(x, y);
      this.bodies?.hold(press.dot, { x: at.x - press.grab.x, y: at.y - press.grab.y });
    } else {
      this.view.x += x - press.lastX;
      this.view.y += y - press.lastY;
    }
    press.lastX = x;
    press.lastY = y;
    this.events.invalidate();
  }

  /** `withModifier`: Ctrl, Cmd or the middle button, which open a person in a new tab. */
  pointerUp(pointer: number, x: number, y: number, withModifier = false): void {
    if (!this.pointers.delete(pointer)) return;
    if (this.pinch) {
      // The finger that stays does not start a pan in the middle of a gesture.
      this.pinch = null;
      this.press = null;
      return;
    }
    const press = this.press;
    if (!press || press.pointer !== pointer) return;
    this.press = null;
    if (press.hasMoved) {
      this.dropDrag();
      this.setHovered(press.kind === 'mouse' ? this.dotAt(x, y) : null);
      this.setCursor(this.hovered ? 'pointer' : 'default');
      return;
    }
    if (!press.dot) {
      this.events.onPick(null);
    } else if (withModifier || press.dot === this.selected) {
      this.events.onOpen(press.dot.isu, withModifier);
    } else {
      this.pickedHere = press.dot.isu;
      this.events.onPick(press.dot.isu);
    }
  }

  pointerCancel(pointer: number): void {
    if (!this.pointers.delete(pointer)) return;
    this.pinch = null;
    this.press = null;
    this.dropDrag();
    this.setCursor(this.hovered ? 'pointer' : 'default');
  }

  /** The pointer left the canvas. */
  pointerLeave(): void {
    this.mouse = null;
    if (this.press || this.pinch) return;
    this.setHovered(null);
  }

  /** A wheel step at a point of the screen; `isPinch` is the trackpad pinch (finer steps). */
  wheel(x: number, y: number, delta: number, isPinch: boolean): void {
    this.takeCamera();
    this.view = this.zoomed(this.view, x, y, Math.exp(-delta * (isPinch ? 0.01 : 0.0016)));
    if (!this.press) this.setHovered(this.dotAt(x, y));
    this.events.invalidate();
  }

  private movePinch(): void {
    const pinch = this.pinch;
    if (!pinch || this.pointers.size < 2) return;
    const [a, b] = [...this.pointers.values()] as [Point, Point];
    const k = clamp(
      (pinch.view.k * Math.hypot(a.x - b.x, a.y - b.y)) / pinch.distance,
      Math.min(pinch.view.k, this.minZoom()),
      MAX_ZOOM,
    );
    this.view = {
      k,
      x: (a.x + b.x) / 2 - pinch.anchor.x * k,
      y: (a.y + b.y) / 2 - pinch.anchor.y * k,
    };
    this.events.invalidate();
  }

  private dropDrag(): void {
    if (!this.dragged) return;
    this.bodies?.release(this.dragged);
    this.bodies?.heat(0);
    this.dragged = null;
    this.events.invalidate();
  }

  private setHovered(dot: Dot | null): void {
    if (this.dragged && dot !== this.dragged) return;
    if (dot === this.hovered) return;
    this.hovered = dot;
    this.events.onHover(dot ? dot.isu : null);
    if (!this.press?.hasMoved) this.setCursor(dot ? 'pointer' : 'default');
    this.events.invalidate();
  }

  private setCursor(cursor: Cursor): void {
    if (cursor === this.cursor) return;
    this.cursor = cursor;
    this.events.onCursor(cursor);
  }

  // ---------------------------------------------------------------- frame

  /** Marks the highlighted dot and its neighbours, or the people of the shade under a light. */
  private mark(): void {
    this.marks.fill(0);
    const lit = this.lit;
    if (lit === null) return;
    if (typeof lit === 'number') {
      const shadeOf = this.shadeOf;
      if (!shadeOf) return;
      for (let place = 0; place < this.marks.length; place += 1) {
        if (shadeOf[place] === lit) this.marks[place] = 1;
      }
      return;
    }
    for (const place of this.neighbours[lit.place] ?? []) this.marks[place] = 1;
    this.marks[lit.place] = 2;
  }

  /**
   * Advances everything that moves to the time `now` (milliseconds). Returns true while another
   * frame is due.
   */
  frame(now: number): boolean {
    const elapsed = this.lastFrame ? clamp(now - this.lastFrame, 0, 64) : 16;
    this.lastFrame = now;
    const isMoving = this.bodies?.step() ?? false;
    let isBusy = isMoving;
    if (isMoving && this.mouse && !this.press && !this.pinch) {
      this.setHovered(this.dotAt(this.mouse.x, this.mouse.y));
    }

    // A person under the pointer comes before the light of the legend, and that before the pick.
    const focus = this.dragged ?? this.hovered ?? this.spot ?? this.selected;
    if (focus !== null && focus !== this.lit) {
      this.lit = focus;
      this.mark();
    }
    const glowTo = focus !== null ? 1 : 0;
    if (this.glow !== glowTo) {
      const next = this.isStill
        ? glowTo
        : this.glow + (glowTo - this.glow) * (1 - Math.exp(-elapsed / GLOW_MS));
      this.glow = Math.abs(next - glowTo) < 0.01 ? glowTo : next;
      isBusy = true;
    }

    if (this.aim && this.hasSize) {
      const to = this.aim.target();
      const share = this.isStill ? 1 : 1 - Math.exp(-elapsed / CAMERA_MS);
      const view = this.view;
      const isThere =
        Math.abs(to.x - view.x) < 0.5 &&
        Math.abs(to.y - view.y) < 0.5 &&
        Math.abs(to.k / view.k - 1) < 0.002;
      if (isThere || share === 1) {
        this.view = to;
        // A person brought to the middle stays there while the layout still carries them around.
        if (!this.aim.keep && !isMoving) this.aim = null;
      } else {
        // The zoom eases in ratios, so a step looks the same at any scale.
        this.view = {
          x: view.x + (to.x - view.x) * share,
          y: view.y + (to.y - view.y) * share,
          k: view.k * Math.pow(to.k / view.k, share),
        };
        isBusy = true;
      }
    }
    if (!isBusy) this.lastFrame = 0;
    return isBusy;
  }
}
