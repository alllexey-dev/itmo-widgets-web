// The Moscow day: the day boundary of every statistic.

const DAY = 86_400_000;
const MOSCOW = 3 * 3_600_000;

/** Today in Moscow, `YYYY-MM-DD`. */
export function moscowToday(now: number = Date.now()): string {
  return new Date(now + MOSCOW).toISOString().slice(0, 10);
}

/** The Moscow day [back] days before [day]. */
export function daysBefore(day: string, back: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) - back * DAY).toISOString().slice(0, 10);
}
