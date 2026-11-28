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
  /** A name. */
  text: string;
  /** The surface under the graph: the outline that keeps a name readable over lines. */
  surface: string;
  /** The font family of names. */
  font: string;
}

/** How visible a link is at rest, and how much everything outside a highlight fades. */
const LINE_ALPHA = 0.34;
const DIM = 0.82;
/** The dashes of a pending request, in screen pixels. */
const DASH = [4, 4];
const LABEL_SIZE = 11;
const LABEL_GAP = 4;
const LABEL_LIMIT = 26;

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

function circles(context: CanvasRenderingContext2D, dots: readonly Dot[], grow = 0): void {
  context.beginPath();
  for (const dot of dots) {
    context.moveTo(dot.x + dot.r + grow, dot.y);
    context.arc(dot.x, dot.y, dot.r + grow, 0, TAU);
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

  // Links: the quiet ones first, the links of the highlighted person over them.
  const isLit = (wire: Wire) =>
    glow > 0 && (marks[wire.source.place] === 2 || marks[wire.target.place] === 2);
  const dash = DASH.map((length) => length / k);
  for (const isPending of [false, true]) {
    const kind = wires.filter((wire) => wire.isPending === isPending);
    context.setLineDash(isPending ? dash : []);
    context.strokeStyle = palette.line;
    context.lineWidth = 1 / k;
    context.globalAlpha = LINE_ALPHA * (1 - DIM * glow);
    trace(
      context,
      kind.filter((wire) => !isLit(wire)),
    );
    context.stroke();
    const lit = kind.filter(isLit);
    if (lit.length > 0) {
      context.strokeStyle = palette.accent;
      context.lineWidth = (1 + 0.5 * glow) / k;
      context.globalAlpha = LINE_ALPHA + (1 - LINE_ALPHA) * glow;
      trace(context, lit);
      context.stroke();
    }
  }
  context.setLineDash([]);

  // People: everybody else faded, the neighbours as they are, the highlighted one in the accent.
  const seen = scene.dots.filter(isInView);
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
  if (scene.selected && isInView(scene.selected)) {
    context.globalAlpha = 1;
    context.strokeStyle = palette.accent;
    context.lineWidth = 2 / k;
    circles(context, [scene.selected], 3.5 / k);
    context.stroke();
  }

  // Names, in screen pixels so they stay one size at any zoom.
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  context.font = `500 ${LABEL_SIZE}px ${palette.font}`;
  context.textAlign = 'center';
  context.textBaseline = 'top';
  context.lineJoin = 'round';
  context.lineWidth = 3;
  context.strokeStyle = palette.surface;
  context.fillStyle = palette.text;
  for (const dot of seen) {
    const mark = marks[dot.place] ?? 0;
    // Under a highlight only its people keep their names: the rest would be noise around them.
    const byZoom = labelAlpha(dot.r, k);
    const alpha = mark === 0 ? byZoom * (1 - glow) : Math.max(byZoom, glow);
    if (alpha < 0.04) continue;
    const person = scene.people[dot.place];
    if (!person) continue;
    const label = short(nameOf(person));
    const at = scene.screenOf(dot);
    context.globalAlpha = alpha;
    context.strokeText(label, at.x, at.y + at.r + LABEL_GAP);
    context.fillText(label, at.x, at.y + at.r + LABEL_GAP);
  }
  context.globalAlpha = 1;
}
