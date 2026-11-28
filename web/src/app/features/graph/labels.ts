import { counted } from '../../lib/format';
import type { Person } from './model';

const FRIENDS = ['друг', 'друга', 'друзей'] as const;
const REQUESTS = ['заявка', 'заявки', 'заявок'] as const;
const PEOPLE = ['человек', 'человека', 'человек'] as const;
const FRIENDSHIPS = ['дружба', 'дружбы', 'дружб'] as const;

/** "ИСУ 412004 · 5 друзей · 1 заявка": the line under a name. */
export function factsOf(person: Person): string {
  const facts = [
    `ИСУ ${person.isu}`,
    person.friends > 0 ? counted(person.friends, FRIENDS) : 'нет друзей',
  ];
  if (person.requests > 0) facts.push(counted(person.requests, REQUESTS));
  return facts.join(' · ');
}

/** "746 человек · 880 дружб · 22 заявки": what is drawn. */
export function summaryOf(people: number, friendships: number, requests: number): string {
  const parts = [counted(people, PEOPLE), counted(friendships, FRIENDSHIPS)];
  if (requests > 0) parts.push(counted(requests, REQUESTS));
  return parts.join(' · ');
}
