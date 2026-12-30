import { describe, expect, it } from 'vitest';
import { graphOf, graphUserOf } from '../../test/graph';
import { coloringOf, FACULTY_INKS, isColorMode } from './coloring';
import { studyOf } from './labels';
import { censusOf, networkOf } from './model';
import type { GraphUser } from './types';

let nextIsu = 530000;

/** [count] students of one faculty and course, each a friend of the next, so all are on screen. */
function classOf(faculty: string, course: number, count: number): GraphUser[] {
  return Array.from({ length: count }, () => {
    nextIsu += 1;
    return graphUserOf(nextIsu, `Студент ${nextIsu}`, null, {
      name: `${faculty}-${course}`,
      course,
      facultyShortName: faculty,
    });
  });
}

const chain = (users: readonly GraphUser[]) =>
  users.slice(1).map((user, index) => [users[index]?.isu ?? 0, user.isu] as const);

/** What the legend says: `ФПИиКТ 3` per shade, in its order. */
const legendOf = (coloring: ReturnType<typeof coloringOf>) =>
  coloring.shades.map((shade) => `${shade.label} ${shade.count}`);

describe('coloringOf', () => {
  it('gives the faculties a colour each, the largest first, and counts their people', () => {
    const big = classOf('ФПИиКТ', 2, 3);
    const small = classOf('ФИТиП', 1, 2);
    const census = censusOf(graphOf([...small, ...big], [...chain(small), ...chain(big)]));
    const network = networkOf(census, false);

    const coloring = coloringOf(census, network, 'faculty');

    expect(coloring.shades).toEqual([
      { key: 'ФПИиКТ', ink: 'f1', label: 'ФПИиКТ', count: 3 },
      { key: 'ФИТиП', ink: 'f2', label: 'ФИТиП', count: 2 },
    ]);
    // The people of the network are in the order of the answer: the small faculty first.
    expect([...coloring.shadeOf]).toEqual([1, 1, 0, 0, 0]);
  });

  it('puts the faculties beyond the palette together and the people without a group apart', () => {
    // Thirteen faculties, of 14 down to 2 people: the palette has eleven colours.
    const faculties = Array.from({ length: 13 }, (_, index) =>
      classOf(`Ф${index + 1}`, 1, 14 - index),
    );
    const nobody = [
      graphUserOf(539001, 'Без группы', null, null),
      graphUserOf(539002, 'Тоже без группы', null, null),
    ];
    const census = censusOf(
      graphOf([...faculties.flat(), ...nobody], [...faculties.flatMap(chain), ...chain(nobody)]),
    );

    const coloring = coloringOf(census, networkOf(census, false), 'faculty');

    expect(coloring.shades.map((shade) => shade.ink)).toEqual([...FACULTY_INKS, 'other', 'none']);
    expect(legendOf(coloring).slice(-3)).toEqual(['Ф11 4', 'Другие 5', 'Без группы 2']);
  });

  it('keeps the colour of a faculty when the people nobody is linked to come and go', () => {
    const linked = classOf('ФИКТ', 1, 2);
    // The larger faculty has nobody on screen until everybody is shown.
    const lonely = classOf('ФСУиР', 3, 5);
    const census = censusOf(graphOf([...linked, ...lonely], chain(linked)));

    const some = coloringOf(census, networkOf(census, false), 'faculty');
    const all = coloringOf(census, networkOf(census, true), 'faculty');

    expect(some.shades).toEqual([{ key: 'ФИКТ', ink: 'f2', label: 'ФИКТ', count: 2 }]);
    expect(legendOf(all)).toEqual(['ФСУиР 5', 'ФИКТ 2']);
    expect(all.shades.map((shade) => shade.ink)).toEqual(['f1', 'f2']);
  });

  it('lists the faculties by the people on screen, whatever their colours', () => {
    // The largest faculty has one pair on screen, the smaller one all of its people.
    const large = classOf('ФБИТ', 1, 6);
    const small = classOf('ФТМИ', 2, 4);
    const census = censusOf(
      graphOf([...large, ...small], [...chain(large.slice(0, 2)), ...chain(small)]),
    );

    const coloring = coloringOf(census, networkOf(census, false), 'faculty');

    expect(legendOf(coloring)).toEqual(['ФТМИ 4', 'ФБИТ 2']);
    expect(coloring.shades.map((shade) => shade.ink)).toEqual(['f2', 'f1']);
  });

  it('gives the courses the steps of one scale, in their order', () => {
    const third = classOf('ФПИиКТ', 3, 2);
    const first = classOf('ФИТиП', 1, 3);
    const sixth = classOf('ФИКТ', 6, 2);
    const census = censusOf(
      graphOf([...third, ...first, ...sixth], [...chain(third), ...chain(first), ...chain(sixth)]),
    );

    const coloring = coloringOf(census, networkOf(census, false), 'course');

    expect(coloring.shades).toEqual([
      { key: '1', ink: 'c1', label: '1 курс', count: 3 },
      { key: '3', ink: 'c3', label: '3 курс', count: 2 },
      { key: '6', ink: 'c6', label: '6 курс', count: 2 },
    ]);
    expect([...coloring.shadeOf]).toEqual([1, 1, 0, 0, 0, 2, 2]);
  });

  it('puts a course outside the scale with the others and a person without a group apart', () => {
    const unknown = classOf('ФПИиКТ', 0, 2);
    const seventh = classOf('ФПИиКТ', 7, 2);
    const nobody = [graphUserOf(539003, 'Без группы', null, null), ...classOf('ФПИиКТ', 2, 1)];
    const census = censusOf(
      graphOf(
        [...unknown, ...seventh, ...nobody],
        [...chain(unknown), ...chain(seventh), ...chain(nobody)],
      ),
    );

    const coloring = coloringOf(census, networkOf(census, false), 'course');

    expect(legendOf(coloring)).toEqual(['2 курс 1', 'Другие 4', 'Без группы 1']);
    expect(coloring.shades.map((shade) => shade.ink)).toEqual(['c2', 'other', 'none']);
  });
});

describe('the clusters of a colouring', () => {
  it('are the faculties themselves, also those that share the colour of the others', () => {
    const faculties = Array.from({ length: 13 }, (_, index) =>
      classOf(`К${index + 1}`, 1, 14 - index),
    );
    const nobody = [
      graphUserOf(539011, 'Без группы', null, null),
      graphUserOf(539012, 'Тоже без группы', null, null),
    ];
    const census = censusOf(
      graphOf([...faculties.flat(), ...nobody], [...faculties.flatMap(chain), ...chain(nobody)]),
    );

    const { clusterOf, shadeOf, shades } = coloringOf(census, networkOf(census, false), 'faculty');

    // Thirteen faculties are thirteen clusters, though the last two are one shade.
    expect(new Set(clusterOf).size).toBe(14);
    const lastButOne = faculties[11]?.length ?? 0;
    const lastAt = clusterOf.length - nobody.length - 1;
    expect(shades[shadeOf[lastAt] ?? 0]?.ink).toBe('other');
    expect(shadeOf[lastAt]).toBe(shadeOf[lastAt - lastButOne]);
    expect(clusterOf[lastAt]).not.toBe(clusterOf[lastAt - lastButOne]);
    // Somebody without a group is of no cluster: their friends place them.
    expect([...clusterOf.slice(-2)]).toEqual([0, 0]);
  });

  it('are the courses when the people are coloured by course', () => {
    const second = [...classOf('ФПИиКТ', 2, 2), ...classOf('ФИТиП', 2, 2)];
    const third = classOf('ФПИиКТ', 3, 2);
    const census = censusOf(graphOf([...second, ...third], [...chain(second), ...chain(third)]));

    const { clusterOf } = coloringOf(census, networkOf(census, false), 'course');

    expect([...clusterOf]).toEqual([1, 1, 1, 1, 2, 2]);
  });
});

describe('isColorMode', () => {
  it('knows the two colourings of the address and nothing else', () => {
    expect(isColorMode('faculty')).toBe(true);
    expect(isColorMode('course')).toBe(true);
    expect(isColorMode('')).toBe(false);
    expect(isColorMode('group')).toBe(false);
  });
});

describe('studyOf', () => {
  const personOf = (user: GraphUser) => {
    const person = censusOf(graphOf([user])).people[0];
    if (!person) throw new Error('no person');
    return person;
  };

  it('names the faculty, the course and the group', () => {
    const [student] = classOf('ФПИиКТ', 2, 1);

    expect(studyOf(personOf(student as GraphUser))).toBe('ФПИиКТ · 2 курс · ФПИиКТ-2');
  });

  it('leaves out a course ITMO does not name', () => {
    const [student] = classOf('ФТМИ', 0, 1);

    expect(studyOf(personOf(student as GraphUser))).toBe('ФТМИ · ФТМИ-0');
  });

  it('says when there is no group', () => {
    expect(studyOf(personOf(graphUserOf(539004, 'Ева Тихонова', null, null)))).toBe('Без группы');
  });
});
