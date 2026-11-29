// Draws a scene on a 2D canvas. Shapes of one look go into one path, so a frame costs a handful
// of fills and strokes whatever the number of people; labels are drawn only for dots in view.

import type { Dot, Wire } from './layout';
import { nameOf } from './model';
import type { Scene } from './scene';

/** The colours of the graph, resolved from the design tokens by the canvas component. */
export interface Palette {
  /** A person. */
  dot: string;
  /** A link. */
  line: string;
  /** The highlighted person and their links. */
  accent: string;
  /**
   * Under a colouring: how each shade is drawn, by its place in `Coloring.shades`. Null when the
   * dots are one colour.
   */
  shades: readonly Tint[] | null;
  /** A name. */
  text: string;
  /** The surface under the graph: the outline that keeps a name readable over lines. */
  surface: string;
  /** The font family of names. */
  font: string;
}

/** How the people of one shade are drawn. */
export interface Tint {
  /** The colour of the dots; null draws them hollow (people without a group). */
  color: string | null;
  /** The name written over the people when they are gathered in one place; null for none. */
  caption: string | null;
}

/** How visible a link is at rest, and how much everything outside a highlight fades. */
const LINE_ALPHA = 0.34;
const DIM = 0.82;
/** The dashes of a pending request, in screen pixels. */
const DASH = [4, 4];
/** The arrowhead of a request at the person who was asked, in screen pixels. */
const ARROW_LENGTH = 7;
const ARROW_HALF = 3.5;
const LABEL_SIZE = 11;
const LABEL_GAP = 4;
const LABEL_LIMIT = 26;
/** The free space a name keeps around itself; a name that would touch another one is left out. */
const LABEL_MARGIN = 3;
/** The outline of a hollow dot and the ring of the highlighted one under a colouring, in screen pixels. */
const HOLLOW = 1.5;
const RING = 1.5;
/** The name of a cluster: its size, the fewest people that get one, the padding of its plate. */
const CAPTION_SIZE = 13;
const CAPTION_MIN = 12;
const CAPTION_PAD_X = 8;
const CAPTION_PAD_Y = 4;
/** How much of the people under the plate of a cluster name it hides. */
const CAPTION_PLATE = 0.86;

const TAU = Math.PI * 2;

function short(text: string): string {
  return text.length > LABEL_LIMIT ? `${text.slice(0, LABEL_LIMIT - 1).trimEnd()}…` : text;
}

/**
 * How visible the name of a dot is at a zoom: names of the best connected people are there from
 * afar, the rest fade in as the camera comes closer.
 */
export function labelAlpha(radius: number, zoom: number): number {
  return Math.min(1, Math.max(0, ((zoom * radius) / 6 - 1.5) / 0.6));
}

function trace(context: CanvasRenderingContext2D, wires: readonly Wire[]): void {
  context.beginPath();
  for (const wire of wires) {
    context.moveTo(wire.source.x, wire.source.y);
    context.lineTo(wire.target.x, wire.target.y);
  }
}

/**
 * Arrowheads of requests: a small triangle on the line, its tip at the edge of the dot of the one
 * who was asked. `zoom` keeps it one size on screen.
 */
function arrows(context: CanvasRenderingContext2D, wires: readonly Wire[], zoom: number): void {
  const length = ARROW_LENGTH / zoom;
  const half = ARROW_HALF / zoom;
  context.beginPath();
  for (const { source, target } of wires) {
    const dx = target.x - source.x;
    const dy = target.y - source.y;
    const distance = Math.hypot(dx, dy);
    if (distance < target.r + length) continue;
    const ux = dx / distance;
    const uy = dy / distance;
    const tipX = target.x - ux * target.r;
    const tipY = target.y - uy * target.r;
    const baseX = tipX - ux * length;
    const baseY = tipY - uy * length;
    context.moveTo(tipX, tipY);
    context.lineTo(baseX - uy * half, baseY + ux * half);
    context.lineTo(baseX + uy * half, baseY - ux * half);
    context.closePath();
  }
}

/** Widths of names as drawn, by font and text: measuring is the costly part of a label. */
const widths = new Map<string, number>();

function widthOf(context: CanvasRenderingContext2D, font: string, text: string): number {
  const key = `${font}\n${text}`;
  let width = widths.get(key);
  if (width === undefined) {
    width = context.measureText(text).width;
    widths.set(key, width);
  }
  return width;
}

function circles(context: CanvasRenderingContext2D, dots: readonly Dot[], grow = 0): void {
  context.beginPath();
  for (const dot of dots) {
    // A circle drawn smaller than its dot (a hollow one, from afar) never shrinks to nothing.
    const r = Math.max(dot.r + grow, dot.r / 2);
    context.moveTo(dot.x + r, dot.y);
    context.arc(dot.x, dot.y, r, 0, TAU);
  }
}

/** One frame: links, people, the ring of the picked person, names. `ratio` is the device pixel ratio. */
export function paint(
  context: CanvasRenderingContext2D,
  scene: Scene,
  palette: Palette,
  ratio: number,
): void {
  const { width, height, view, marks, glow } = scene;
  const { x, y, k } = view;
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  context.clearRect(0, 0, width, height);
  const wires = scene.bodies?.wires ?? [];
  if (scene.dots.length === 0) return;

  // What is in view, with a margin for the largest dot.
  const left = -x / k - 24;
  const top = -y / k - 24;
  const right = (width - x) / k + 24;
  const bottom = (height - y) / k + 24;
  const isInView = (dot: Dot) => dot.x >= left && dot.x <= right && dot.y >= top && dot.y <= bottom;

  context.setTransform(ratio * k, 0, 0, ratio * k, ratio * x, ratio * y);
  context.lineCap = 'round';

  // Links: the quiet ones first, the links of the highlighted person over them. Under the light of
  // a legend entry the links inside its shade stay as they are while the rest fade.
  const isSpotlit = scene.isSpotlit;
  const isLit = (wire: Wire) =>
    glow > 0 && (marks[wire.source.place] === 2 || marks[wire.target.place] === 2);
  const isKept = (wire: Wire) =>
    isSpotlit && marks[wire.source.place] === 1 && marks[wire.target.place] === 1;
  const dash = DASH.map((length) => length / k);
  for (const isPending of [false, true]) {
    const kind = wires.filter((wire) => wire.isPending === isPending);
    context.setLineDash(isPending ? dash : []);
    context.strokeStyle = palette.line;
    context.lineWidth = 1 / k;
    context.globalAlpha = LINE_ALPHA * (1 - DIM * glow);
    const quiet = kind.filter((wire) => !isLit(wire) && !isKept(wire));
    trace(context, quiet);
    context.stroke();
    if (isPending) {
      context.fillStyle = palette.line;
      arrows(context, quiet, k);
      context.fill();
    }
    const kept = isSpotlit ? kind.filter(isKept) : [];
    if (kept.length > 0) {
      context.globalAlpha = LINE_ALPHA;
      trace(context, kept);
      context.stroke();
      if (isPending) {
        arrows(context, kept, k);
        context.fill();
      }
    }
    const lit = kind.filter(isLit);
    if (lit.length > 0) {
      context.strokeStyle = palette.accent;
      context.lineWidth = (1 + 0.5 * glow) / k;
      context.globalAlpha = LINE_ALPHA + (1 - LINE_ALPHA) * glow;
      trace(context, lit);
      context.stroke();
      if (isPending) {
        context.fillStyle = palette.accent;
        arrows(context, lit, k);
        context.fill();
      }
    }
  }
  context.setLineDash([]);

  const seen = scene.dots.filter(isInView);
  const shadeOf = scene.shadeOf;
  const shades = shadeOf ? palette.shades : null;
  if (shadeOf && shades) {
    // People in the colours of their shades: per shade one path for those who fade and one for
    // those who stay, so a frame is two fills per colour whatever the number of people.
    const faded: Dot[][] = shades.map(() => []);
    const kept: Dot[][] = shades.map(() => []);
    for (const dot of seen) {
      const group = marks[dot.place] === 0 ? faded : kept;
      group[shadeOf[dot.place] ?? 0]?.push(dot);
    }
    shades.forEach(({ color }, shade) => {
      for (const [dots, alpha] of [
        [faded[shade] ?? [], 1 - DIM * glow],
        [kept[shade] ?? [], 1],
      ] as const) {
        if (dots.length === 0) continue;
        context.globalAlpha = alpha;
        if (color === null) {
          // Without a group there is no colour to take: an outline over the surface.
          context.fillStyle = palette.surface;
          context.strokeStyle = palette.dot;
          context.lineWidth = HOLLOW / k;
          circles(context, dots, -HOLLOW / 2 / k);
          context.fill();
          context.stroke();
        } else {
          context.fillStyle = color;
          circles(context, dots);
          context.fill();
        }
      }
    });
    // The highlighted person keeps the colour of their shade: a ring marks them.
    const lit = seen.filter((dot) => marks[dot.place] === 2 && dot !== scene.selected);
    if (lit.length > 0 && glow > 0) {
      context.globalAlpha = glow;
      context.strokeStyle = palette.accent;
      context.lineWidth = RING / k;
      circles(context, lit, RING / k);
      context.stroke();
    }
  } else {
    // People: everybody else faded, the neighbours as they are, the highlighted one in the accent.
    context.fillStyle = palette.dot;
    context.globalAlpha = 1 - DIM * glow;
    circles(
      context,
      seen.filter((dot) => marks[dot.place] === 0),
    );
    context.fill();
    context.globalAlpha = 1;
    circles(
      context,
      seen.filter((dot) => marks[dot.place] !== 0),
    );
    context.fill();
    const lit = seen.filter((dot) => marks[dot.place] === 2);
    if (lit.length > 0 && glow > 0) {
      context.fillStyle = palette.accent;
      context.globalAlpha = glow;
      circles(context, lit);
      context.fill();
    }
  }
  if (scene.selected && isInView(scene.selected)) {
    context.globalAlpha = 1;
    context.strokeStyle = palette.accent;
    context.lineWidth = 2 / k;
    circles(context, [scene.selected], 3.5 / k);
    context.stroke();
  }

  // Names, in screen pixels so they stay one size at any zoom. The people of a highlight always
  // get theirs; of the rest the larger dots go first, and a name that would touch one already
  // drawn is left out, so a dense part reads as a few names instead of a pile of them. The people
  // of a shade under a light are many: their names follow the zoom like everybody's.
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  context.textAlign = 'center';
  context.textBaseline = 'top';
  context.lineJoin = 'round';
  context.lineWidth = 3;
  context.strokeStyle = palette.surface;
  context.fillStyle = palette.text;
  const taken: { left: number; top: number; right: number; bottom: number }[] = [];

  // Under a colouring the layout gathers the people of a shade: its name stands in the middle of
  // them, on a plate of the surface, so the picture reads without the legend and without telling
  // the colours apart. It fades under a highlight, which is about people, and the names of people
  // keep clear of it.
  if (shadeOf && shades && glow < 1) {
    const count = shades.map(() => 0);
    const midX = shades.map(() => 0);
    const midY = shades.map(() => 0);
    for (const dot of scene.dots) {
      const shade = shadeOf[dot.place] ?? 0;
      count[shade] = (count[shade] ?? 0) + 1;
      midX[shade] = (midX[shade] ?? 0) + dot.x;
      midY[shade] = (midY[shade] ?? 0) + dot.y;
    }
    const captionFont = `600 ${CAPTION_SIZE}px ${palette.font}`;
    context.font = captionFont;
    context.textBaseline = 'middle';
    shades.forEach(({ caption }, shade) => {
      const people = count[shade] ?? 0;
      if (caption === null || people < CAPTION_MIN) return;
      const atX = ((midX[shade] ?? 0) / people) * k + x;
      const atY = ((midY[shade] ?? 0) / people) * k + y;
      const halfWidth = widthOf(context, captionFont, caption) / 2 + CAPTION_PAD_X;
      const halfHeight = CAPTION_SIZE / 2 + CAPTION_PAD_Y;
      taken.push({
        left: atX - halfWidth,
        right: atX + halfWidth,
        top: atY - halfHeight,
        bottom: atY + halfHeight,
      });
      context.globalAlpha = CAPTION_PLATE * (1 - glow);
      context.fillStyle = palette.surface;
      context.beginPath();
      context.roundRect(
        atX - halfWidth,
        atY - halfHeight,
        2 * halfWidth,
        2 * halfHeight,
        halfHeight,
      );
      context.fill();
      context.globalAlpha = 1 - glow;
      context.fillStyle = palette.text;
      context.fillText(caption, atX, atY);
    });
    context.textBaseline = 'top';
  }

  const font = `500 ${LABEL_SIZE}px ${palette.font}`;
  context.font = font;
  const order = [...seen].sort(
    (a, b) => (marks[b.place] ?? 0) - (marks[a.place] ?? 0) || b.r - a.r || a.isu - b.isu,
  );
  for (const dot of order) {
    const mark = marks[dot.place] ?? 0;
    // Under a highlight only its people keep their names: the rest would be noise around them.
    const byZoom = labelAlpha(dot.r, k);
    const alpha = mark === 0 ? byZoom * (1 - glow) : isSpotlit ? byZoom : Math.max(byZoom, glow);
    if (alpha < 0.04) continue;
    const person = scene.people[dot.place];
    if (!person) continue;
    const label = short(nameOf(person));
    const at = scene.screenOf(dot);
    const half = widthOf(context, font, label) / 2 + LABEL_MARGIN;
    const boxAt = (y: number) => ({
      left: at.x - half,
      right: at.x + half,
      top: y - LABEL_MARGIN,
      bottom: y + LABEL_SIZE + LABEL_MARGIN,
    });
    const isFree = (box: ReturnType<typeof boxAt>) =>
      !taken.some(
        (other) =>
          box.left < other.right &&
          box.right > other.left &&
          box.top < other.bottom &&
          box.bottom > other.top,
      );
    const below = at.y + at.r + LABEL_GAP;
    const above = at.y - at.r - LABEL_GAP - LABEL_SIZE;
    let y = below;
    if (!isFree(boxAt(below))) {
      // A name of the highlight is never left out: it moves above its dot when that is free.
      if (mark === 0 || glow === 0 || isSpotlit) continue;
      if (isFree(boxAt(above))) y = above;
    }
    taken.push(boxAt(y));
    context.globalAlpha = alpha;
    context.strokeText(label, at.x, y);
    context.fillText(label, at.x, y);
  }
  context.globalAlpha = 1;
}
