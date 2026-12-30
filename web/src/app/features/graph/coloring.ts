// The colouring of the people on screen, by faculty or by course. Pure data: which shade every
// person takes and what the legend says. The colours themselves are design tokens in `graph.css`,
// named here by their ink.

import type { Census, Network, Person } from './model';

/** What the dots are coloured by. The page without a colouring has none. */
export type ColorMode = 'faculty' | 'course';

export function isColorMode(value: string): value is ColorMode {
  return value === 'faculty' || value === 'course';
}

/**
 * The faculties that get a colour of their own, the largest first: as many as colours that stay
 * apart as small dots. The rest share the neutral of `other`.
 */
export const FACULTY_INKS = [
  'f1',
  'f2',
  'f3',
  'f4',
  'f5',
  'f6',
  'f7',
  'f8',
  'f9',
  'f10',
  'f11',
] as const;
/** The courses of the ordered scale: `c1` is the first course. */
export const COURSE_INKS = ['c1', 'c2', 'c3', 'c4', 'c5', 'c6'] as const;

/**
 * A colour of the graph by its name in `graph.css` (`fg-ink-<name>`). `none` is not a colour: a
 * person without a group is a hollow dot.
 */
export type Ink = (typeof FACULTY_INKS)[number] | (typeof COURSE_INKS)[number] | 'other' | 'none';

/** One entry of the legend: the people who share a colour. */
export interface Shade {
  /** The same for the same people whoever else is on screen: `ФПИиКТ`, `3`, `other`, `none`. */
  key: string;
  ink: Ink;
  label: string;
  /** People of the shade on screen. */
  count: number;
}

export interface Coloring {
  mode: ColorMode;
  /** The shades with somebody on screen, in the order of the legend. */
  shades: Shade[];
  /** Per place of `Network.people`: the place of the person's shade in `shades`. */
  shadeOf: Uint8Array;
  /**
   * Per place: the cluster the layout gathers the person into, 0 for none. A cluster is a faculty
   * or a course itself, not its shade: the faculties that share the colour of the others each
   * keep to themselves, and people without a group are left to their friends.
   */
  clusterOf: Uint16Array;
}

type Slot = Omit<Shade, 'count'>;

const OTHER: Slot = { key: 'other', ink: 'other', label: 'Другие' };
const NONE: Slot = { key: 'none', ink: 'none', label: 'Без группы' };

/**
 * The faculties by the number of users, counted over everybody Backend sent and not over who is
 * on screen: a faculty keeps its colour when the people nobody is linked to are shown or hidden.
 */
function facultySlots(census: Census): Map<string, Slot> {
  const sizes = new Map<string, number>();
  for (const { group } of census.people) {
    if (group) sizes.set(group.facultyShortName, (sizes.get(group.facultyShortName) ?? 0) + 1);
  }
  const ranked = [...sizes].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ru'));
  return new Map(
    ranked.map(([name], rank) => {
      const ink = FACULTY_INKS[rank];
      return [name, ink ? { key: name, ink, label: name } : OTHER];
    }),
  );
}

function courseSlot(course: number): Slot {
  const ink = COURSE_INKS[course - 1];
  return ink ? { key: String(course), ink, label: `${course} курс` } : OTHER;
}

/** The colours as the palette lists them, then the rest, then nobody's. */
const INK_ORDER: readonly Ink[] = [...FACULTY_INKS, ...COURSE_INKS, 'other', 'none'];
const isOwn = (shade: Shade) => shade.ink !== 'other' && shade.ink !== 'none';

/**
 * Colours the people on screen. By faculty: the largest faculties in a colour each, the others
 * together; a faculty has the colour of its rank among all users, and the legend lists them by the
 * people on screen. By course: one step of the scale per course from 1 to 6, any other course with the
 * others. A person without a group is in neither.
 */
export function coloringOf(census: Census, network: Network, mode: ColorMode): Coloring {
  const faculties = mode === 'faculty' ? facultySlots(census) : null;
  const slotOf = ({ group }: Person): Slot => {
    if (!group) return NONE;
    if (faculties) return faculties.get(group.facultyShortName) ?? OTHER;
    return courseSlot(group.course);
  };
  const counted = new Map<string, Shade>();
  const slots = network.people.map((person) => {
    const slot = slotOf(person);
    const shade = counted.get(slot.key) ?? { ...slot, count: 0 };
    shade.count += 1;
    counted.set(slot.key, shade);
    return slot.key;
  });
  // The legend: courses in their order, faculties by the people on screen; the others and the
  // people without a group close it either way.
  const byInk = (a: Shade, b: Shade) => INK_ORDER.indexOf(a.ink) - INK_ORDER.indexOf(b.ink);
  const shades = [...counted.values()].sort((a, b) =>
    faculties && isOwn(a) && isOwn(b) ? b.count - a.count || byInk(a, b) : byInk(a, b),
  );
  const place = new Map(shades.map((shade, index) => [shade.key, index]));
  const clusters = new Map<string | number, number>();
  const clusterOf = Uint16Array.from(network.people, ({ group }) => {
    if (!group) return 0;
    const own = faculties ? group.facultyShortName : group.course;
    const cluster = clusters.get(own) ?? clusters.size + 1;
    clusters.set(own, cluster);
    return cluster;
  });
  return {
    mode,
    shades,
    shadeOf: Uint8Array.from(slots, (key) => place.get(key) ?? 0),
    clusterOf,
  };
}

/** The place of the shade with [key] in the legend, null when nobody on screen has it. */
export function placeOfShade(coloring: Coloring, key: string | null): number | null {
  const place = coloring.shades.findIndex((shade) => shade.key === key);
  return place < 0 ? null : place;
}

/** The colour of a person on screen, null for somebody who is not there. */
export function inkOf(coloring: Coloring, network: Network, isu: number): Ink | null {
  const place = network.people.findIndex((person) => person.isu === isu);
  return coloring.shades[coloring.shadeOf[place] ?? -1]?.ink ?? null;
}
