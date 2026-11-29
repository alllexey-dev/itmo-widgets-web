// The force-directed layout of the network: d3-force, stepped by the scene (no timer of its own),
// so the simulation, the camera and the highlight move in one frame loop.

import {
  forceCollide,
  forceLink,
  forceManyBody,
  forceSimulation,
  forceX,
  forceY,
  type Simulation,
  type SimulationLinkDatum,
  type SimulationNodeDatum,
} from 'd3-force';
import type { Network } from './model';

/** A person as a body of the simulation: a circle at `x`, `y` in the layout's own units. */
export interface Dot extends SimulationNodeDatum {
  isu: number;
  /** The place in `Network.people`. */
  place: number;
  r: number;
  x: number;
  y: number;
}

/** A link between two dots. */
export interface Wire {
  source: Dot;
  target: Dot;
  isPending: boolean;
}

export interface Point {
  x: number;
  y: number;
}

/** The radius of a dot: it grows with the number of friends, slower and slower. */
export function radiusOf(friends: number): number {
  return 4 + 2.2 * Math.sqrt(friends);
}

/** The rest length of a link beyond the two radii, and how far apart unlinked dots settle. */
const LINK_LENGTH = 34;
const REPULSION = 46;
/** Beyond this distance dots no longer push each other: far components do not drift apart forever. */
const REPULSION_REACH = 520;
/** The pull to the middle that keeps separate groups and people on their own in one picture. */
const GRAVITY = 0.055;
/** How much weaker a pending request holds than a friendship. */
const PENDING_STRENGTH = 0.35;
/** Where people who join a picture start: this far beyond it, spread by the golden angle. */
const JOIN_GAP = 40;
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
/** Below this the layout is at rest. */
const REST = 0.004;
/** The heat a drag keeps the layout at, and the heat a change of people starts it with. */
export const DRAG_HEAT = 0.3;
const CHANGE_HEAT = 0.6;

/** What `Layout` promises the scene; the tests of the scene use a still one. */
export interface Bodies {
  dots: Dot[];
  wires: Wire[];
  /** One step; false once the layout is at rest. */
  step(): boolean;
  /** Keeps the layout moving while a dot is dragged, or lets it cool again. */
  heat(target: number): void;
  hold(dot: Dot, at: Point): void;
  release(dot: Dot): void;
}

/**
 * The layout of one network. Dots that were on screen before keep their place (`previous`, by
 * ISU), so showing more people moves the picture instead of redrawing it.
 */
export class Layout implements Bodies {
  readonly dots: Dot[];
  readonly wires: Wire[];
  private readonly simulation: Simulation<Dot, SimulationLinkDatum<Dot>>;

  constructor(network: Network, previous: ReadonlyMap<number, Point> = new Map()) {
    // People who join a picture that is already there start around it, not in the middle of it:
    // from the middle they would have to squeeze out through everybody else.
    let reach = 0;
    for (const at of previous.values()) reach = Math.max(reach, Math.hypot(at.x, at.y));
    let joined = 0;
    this.dots = network.people.map((person, place) => {
      const r = radiusOf(person.friends);
      const was = previous.get(person.isu);
      if (was) return { isu: person.isu, place, r, x: was.x, y: was.y };
      if (previous.size === 0) {
        // A dot without coordinates is placed by d3-force on its sunflower spiral, by index.
        return { isu: person.isu, place, r, x: Number.NaN, y: Number.NaN };
      }
      joined += 1;
      const angle = joined * GOLDEN_ANGLE;
      const distance = reach + JOIN_GAP + 3 * Math.sqrt(joined);
      return {
        isu: person.isu,
        place,
        r,
        x: Math.cos(angle) * distance,
        y: Math.sin(angle) * distance,
      };
    });
    const dotAt = (place: number) => this.dots[place] as Dot;
    this.wires = network.links.map((link) => ({
      source: dotAt(link.source),
      target: dotAt(link.target),
      isPending: link.isPending,
    }));
    const degree = this.dots.map((dot) => network.neighbours[dot.place]?.length ?? 0);
    const links = forceLink<Dot, Wire>(this.wires)
      .distance((wire) => LINK_LENGTH + wire.source.r + wire.target.r)
      .strength((wire) => {
        const busiest = Math.min(degree[wire.source.place] ?? 1, degree[wire.target.place] ?? 1);
        return (wire.isPending ? PENDING_STRENGTH : 1) / Math.max(1, busiest);
      });
    this.simulation = forceSimulation<Dot>(this.dots)
      .force('links', links)
      .force(
        'charge',
        forceManyBody<Dot>()
          .strength((dot) => -REPULSION - dot.r * 6)
          .distanceMax(REPULSION_REACH),
      )
      .force('x', forceX<Dot>(0).strength(GRAVITY))
      .force('y', forceY<Dot>(0).strength(GRAVITY))
      .force(
        'collide',
        forceCollide<Dot>((dot) => dot.r + 3),
      )
      .alphaMin(REST)
      .stop();
    if (previous.size > 0) this.simulation.alpha(CHANGE_HEAT);
  }

  step(): boolean {
    if (this.simulation.alpha() < this.simulation.alphaMin()) return false;
    this.simulation.tick();
    return true;
  }

  heat(target: number): void {
    this.simulation.alphaTarget(target);
    if (target > 0 && this.simulation.alpha() < target) this.simulation.alpha(target);
  }

  hold(dot: Dot, at: Point): void {
    dot.fx = at.x;
    dot.fy = at.y;
  }

  release(dot: Dot): void {
    dot.fx = null;
    dot.fy = null;
  }
}
