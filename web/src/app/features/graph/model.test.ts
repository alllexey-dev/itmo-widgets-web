import { describe, expect, it } from 'vitest';
import { graphOf, graphUserOf } from '../../test/graph';
import { censusOf, findPeople, nameOf, networkOf, topPeople } from './model';

const anna = graphUserOf(500001, 'Анна Смирнова');
const boris = graphUserOf(500002, 'Борис Ковалёв');
const vera = graphUserOf(500003, 'Вера Лебедева-Заречная');
const gleb = graphUserOf(500004, 'Глеб Орлов');
const nameless = graphUserOf(500005, '  ');
const zoya = graphUserOf(500006, 'Зоя Никитина');

/**
 * Анна is friends with Борис and Вера; Глеб asked Анна; the nameless one asked Глеб; nobody is
 * linked to Зоя.
 */
const graph = graphOf(
  [anna, boris, vera, gleb, nameless, zoya],
  [
    [anna.isu, boris.isu],
    [vera.isu, anna.isu],
  ],
  [
    [gleb.isu, anna.isu],
    [nameless.isu, gleb.isu],
  ],
);

describe('censusOf', () => {
  it('counts friends and the requests sent and got by every user', () => {
    const census = censusOf(graph);

    expect(census.byIsu.get(anna.isu)).toMatchObject({ friends: 2, sent: 0, received: 1 });
    expect(census.byIsu.get(boris.isu)).toMatchObject({ friends: 1, sent: 0, received: 0 });
    expect(census.byIsu.get(gleb.isu)).toMatchObject({ friends: 0, sent: 1, received: 1 });
    expect(census.byIsu.get(nameless.isu)).toMatchObject({ friends: 0, sent: 1, received: 0 });
    expect(census.totals).toEqual({ people: 6, lonely: 1, friendships: 2, requests: 2 });
  });

  it('carries the group of a user and knows whether anybody has one', () => {
    const group = { name: 'P3212', course: 2, facultyShortName: 'ФПИиКТ' };
    const withGroups = censusOf(
      graphOf([
        graphUserOf(500011, 'Анна Смирнова', null, group),
        graphUserOf(500012, '', null, null),
      ]),
    );

    expect(withGroups.byIsu.get(500011)?.group).toEqual(group);
    expect(withGroups.byIsu.get(500012)?.group).toBeNull();
    expect(withGroups.hasGroups).toBe(true);
    // An answer of a Backend that names no groups: nobody has one.
    const without = censusOf(graph);
    expect(without.byIsu.get(anna.isu)?.group).toBeNull();
    expect(without.hasGroups).toBe(false);
    // Groups that are all null are no groups either.
    expect(censusOf(graphOf([graphUserOf(500012, '', null, null)])).hasGroups).toBe(false);
  });

  it('drops a link to nobody, a link to oneself and a pair it has seen', () => {
    const census = censusOf(
      graphOf(
        [anna, boris],
        [
          [anna.isu, boris.isu],
          [boris.isu, anna.isu],
          [anna.isu, anna.isu],
          [anna.isu, 599999],
        ],
        [[boris.isu, anna.isu]],
      ),
    );

    expect(census.friendships).toEqual([[anna.isu, boris.isu]]);
    expect(census.requests).toEqual([]);
    expect(census.byIsu.get(anna.isu)).toMatchObject({ friends: 1, sent: 0, received: 0 });
  });

  it('names a user without a stored name by the ISU', () => {
    const census = censusOf(graph);

    expect(nameOf(census.byIsu.get(nameless.isu) ?? anna)).toBe('ИСУ 500005');
    expect(nameOf(census.byIsu.get(anna.isu) ?? anna)).toBe('Анна Смирнова');
  });
});

describe('networkOf', () => {
  it('shows everybody with a friend or a request and every link, a request from who asked', () => {
    const network = networkOf(censusOf(graph), false);

    expect(network.people.map((person) => person.isu)).toEqual([
      anna.isu,
      boris.isu,
      vera.isu,
      gleb.isu,
      nameless.isu,
    ]);
    expect(network.links).toEqual([
      { source: 0, target: 1, isPending: false },
      { source: 2, target: 0, isPending: false },
      { source: 3, target: 0, isPending: true },
      { source: 4, target: 3, isPending: true },
    ]);
    expect(network.neighbours).toEqual([[1, 2, 3], [0], [0], [0, 4], [3]]);
  });

  it('adds the people nobody is linked to when asked to', () => {
    const network = networkOf(censusOf(graph), true);

    expect(network.people.map((person) => person.isu)).toContain(zoya.isu);
    expect(network.people).toHaveLength(6);
    expect(network.links).toHaveLength(4);
    expect(network.neighbours[5]).toEqual([]);
  });
});

describe('findPeople', () => {
  const census = censusOf(graph);
  const found = (query: string) => findPeople(census, query, 8).map((person) => person.isu);

  it('finds by the start of any word of the name, in any case', () => {
    expect(found('смир')).toEqual([anna.isu]);
    expect(found('ВЕРА')).toEqual([vera.isu]);
    expect(found('заречная')).toEqual([vera.isu]);
    expect(found('вера леб')).toEqual([vera.isu]);
    expect(found('мирнова')).toEqual([]);
  });

  it('reads е and ё as one letter', () => {
    expect(found('ковалев')).toEqual([boris.isu]);
  });

  it('finds by the start of the ISU, the best connected first', () => {
    expect(found('50000')).toEqual([
      anna.isu,
      boris.isu,
      vera.isu,
      gleb.isu,
      zoya.isu,
      nameless.isu,
    ]);
    expect(found('500004')).toEqual([gleb.isu]);
    expect(findPeople(census, '5', 2).map((person) => person.isu)).toEqual([anna.isu, boris.isu]);
  });

  it('finds nobody for an empty query', () => {
    expect(found('   ')).toEqual([]);
  });

  it('offers the best connected people before anything is typed', () => {
    expect(topPeople(census, 2).map((person) => person.isu)).toEqual([anna.isu, boris.isu]);
  });
});
