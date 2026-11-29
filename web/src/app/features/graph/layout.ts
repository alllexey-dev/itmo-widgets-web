// The force-directed layout of the network: d3-force, stepped by the scene (no timer of its own),
// so the simulation, the camera and the highlight move in one frame loop.

import {
  forceCollide,
  forceLink,
  forceManyBody,
  forceSimulation,
  forceX,
  forceY,
  type ForceLink,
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
/**
 * Clusters (the faculties or the courses of a colouring): a person is pulled to the middle of
 * their cluster, the middles of two clusters that sit on each other are pushed apart, and a link
 * between two clusters holds weaker. All of it gently: friendships still shape the picture, and a
 * person with friends elsewhere stays between the two.
 */
const CLUSTER_PULL = 0.07;
const CLUSTER_APART = 0.3;
const CROSS_LINK = 0.7;
/** The room a cluster of `n` people takes: a circle of this radius times the root of `n`. */
const CLUSTER_ROOM = 21;
/** The heat a change of clusters starts the layout with: enough to rearrange, not to explode. */
const CLUSTER_HEAT = 0.5;

/**
 * The force of the clusters. `clusterOf` holds a cluster per place, 0 for a person of none, who is
 * left to their friends.
 */
function forceCluster(clusterOf: Uint16Array) {
  let dots: Dot[] = [];
  const size = clusterOf.reduce((most, cluster) => Math.max(most, cluster), 0) + 1;
  const count = new Float64Array(size);
  const midX = new Float64Array(size);
  const midY = new Float64Array(size);
  const pushX = new Float64Array(size);
  const pushY = new Float64Array(size);
  const force = (alpha: number) => {
    count.fill(0);
    midX.fill(0);
    midY.fill(0);
    pushX.fill(0);
    pushY.fill(0);
    for (const dot of dots) {
      const cluster = clusterOf[dot.place] ?? 0;
      count[cluster] = (count[cluster] ?? 0) + 1;
      midX[cluster] = (midX[cluster] ?? 0) + dot.x;
      midY[cluster] = (midY[cluster] ?? 0) + dot.y;
    }
    for (let cluster = 1; cluster < size; cluster += 1) {
      const people = count[cluster] ?? 0;
      if (people === 0) continue;
      midX[cluster] = (midX[cluster] ?? 0) / people;
      midY[cluster] = (midY[cluster] ?? 0) / people;
    }
    // Two clusters whose rooms overlap move apart, the smaller one further.
    for (let a = 1; a < size; a += 1) {
      const peopleA = count[a] ?? 0;
      if (peopleA === 0) continue;
      for (let b = a + 1; b < size; b += 1) {
        const peopleB = count[b] ?? 0;
        if (peopleB === 0) continue;
        let dx = (midX[b] ?? 0) - (midX[a] ?? 0);
        let dy = (midY[b] ?? 0) - (midY[a] ?? 0);
        let distance = Math.hypot(dx, dy);
        if (distance < 1) {
          // On top of each other: any direction will do, the same one every time.
          dx = Math.cos(a * GOLDEN_ANGLE + b);
          dy = Math.sin(a * GOLDEN_ANGLE + b);
          distance = 1;
        }
        const room = CLUSTER_ROOM * (Math.sqrt(peopleA) + Math.sqrt(peopleB));
        if (distance >= room) continue;
        const push = ((room - distance) / distance) * CLUSTER_APART * alpha;
        const shareB = peopleA / (peopleA + peopleB);
        pushX[a] = (pushX[a] ?? 0) - dx * push * (1 - shareB);
        pushY[a] = (pushY[a] ?? 0) - dy * push * (1 - shareB);
        pushX[b] = (pushX[b] ?? 0) + dx * push * shareB;
        pushY[b] = (pushY[b] ?? 0) + dy * push * shareB;
      }
    }
    const pull = CLUSTER_PULL * alpha;
    for (const dot of dots) {
      const cluster = clusterOf[dot.place] ?? 0;
      if (cluster === 0) continue;
      dot.vx = (dot.vx ?? 0) + ((midX[cluster] ?? 0) - dot.x) * pull + (pushX[cluster] ?? 0);
      dot.vy = (dot.vy ?? 0) + ((midY[cluster] ?? 0) - dot.y) * pull + (pushY[cluster] ?? 0);
    }
  };
  force.initialize = (nodes: Dot[]) => {
    dots = nodes;
  };
  return force;
}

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
  /**
   * Gathers the people by cluster (one per place, 0 for none), or lets them go (null). Returns
   * true when that is news and the layout moves again.
   */
  cluster(clusterOf: Uint16Array | null): boolean;
}

/**
 * The layout of one network. Dots that were on screen before keep their place (`previous`, by
 * ISU), so showing more people moves the picture instead of redrawing it. With `clusterOf` the
 * people gather by cluster from the first step; without it the layout is that of friendships alone.
 */
export class Layout implements Bodies {
  readonly dots: Dot[];
  readonly wires: Wire[];
  private readonly simulation: Simulation<Dot, SimulationLinkDatum<Dot>>;
  private readonly links: ForceLink<Dot, Wire>;
  private readonly degree: number[];
  private clusterOf: Uint16Array | null = null;

  constructor(
    network: Network,
    previous: ReadonlyMap<number, Point> = new Map(),
    clusterOf: Uint16Array | null = null,
  ) {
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
    this.degree = this.dots.map((dot) => network.neighbours[dot.place]?.length ?? 0);
    this.links = forceLink<Dot, Wire>(this.wires)
      .distance((wire) => LINK_LENGTH + wire.source.r + wire.target.r)
      .strength((wire) => this.strengthOf(wire));
    this.simulation = forceSimulation<Dot>(this.dots)
      .force('links', this.links)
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
    if (clusterOf) this.gather(clusterOf);
  }

  /** How strongly a link holds: weaker for a request, and for a link between two clusters. */
  private strengthOf(wire: Wire): number {
    const busiest = Math.min(
      this.degree[wire.source.place] ?? 1,
      this.degree[wire.target.place] ?? 1,
    );
    const strength = (wire.isPending ? PENDING_STRENGTH : 1) / Math.max(1, busiest);
    const from = this.clusterOf?.[wire.source.place] ?? 0;
    const to = this.clusterOf?.[wire.target.place] ?? 0;
    return from !== 0 && to !== 0 && from !== to ? strength * CROSS_LINK : strength;
  }

  /** Puts the forces of the clusters on or takes them off; a list for other people is no list. */
  private gather(clusterOf: Uint16Array | null): boolean {
    const next = clusterOf?.length === this.dots.length ? clusterOf : null;
    if (next === this.clusterOf) return false;
    this.clusterOf = next;
    this.simulation.force('cluster', next ? forceCluster(next) : null);
    // The strengths of the links are read once: again now that the clusters changed.
    this.links.strength((wire) => this.strengthOf(wire));
    return true;
  }

  cluster(clusterOf: Uint16Array | null): boolean {
    if (!this.gather(clusterOf)) return false;
    if (this.simulation.alpha() < CLUSTER_HEAT) this.simulation.alpha(CLUSTER_HEAT);
    return true;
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
