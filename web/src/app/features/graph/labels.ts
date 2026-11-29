import { counted } from '../../lib/format';
import type { Person } from './model';

const FRIENDS = ['друг', 'друга', 'друзей'] as const;
const REQUESTS = ['заявка', 'заявки', 'заявок'] as const;
const SENT = ['исходящая заявка', 'исходящие заявки', 'исходящих заявок'] as const;
const RECEIVED = ['входящая заявка', 'входящие заявки', 'входящих заявок'] as const;
const PEOPLE = ['человек', 'человека', 'человек'] as const;
const FRIENDSHIPS = ['дружба', 'дружбы', 'дружб'] as const;

/** "ИСУ 412004 · 5 друзей · 1 исходящая заявка": the line under a name. */
export function factsOf(person: Person): string {
  const facts = [
    `ИСУ ${person.isu}`,
    person.friends > 0 ? counted(person.friends, FRIENDS) : 'нет друзей',
  ];
  if (person.sent > 0) facts.push(counted(person.sent, SENT));
  if (person.received > 0) facts.push(counted(person.received, RECEIVED));
  return facts.join(' · ');
}

/** "778 человек · 880 дружб · 54 заявки": what is drawn. */
export function summaryOf(people: number, friendships: number, requests: number): string {
  const parts = [counted(people, PEOPLE), counted(friendships, FRIENDSHIPS)];
  if (requests > 0) parts.push(counted(requests, REQUESTS));
  return parts.join(' · ');
}
