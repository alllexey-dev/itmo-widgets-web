import { describe, expect, it } from 'vitest';
import { datesOf, sportStatsOf } from '../../test/stats';
import { daysBefore, moscowToday } from './day';
import { changeOfSum, dayMarks, withTrend, type Chart } from './model';
import { daysPerActive, slotWeek } from './periodModel';

/** A chart of one daily series that ends with [end]. */
function daily(values: number[], end = '2026-09-30'): Chart {
  const dates = datesOf(values.length, end);
  return {
    kind: 'bars',
    unit: 'count',
    series: [{ key: 'count', label: 'Штук', color: 'blue' }],
    points: values.map((count, index) => ({
      label: dates[index] ?? '',
      full: dates[index] ?? '',
      values: { count },
      ...dayMarks(dates[index] ?? ''),
    })),
    label: 'Штук по дням',
    per: 'day',
  };
}

const keys = (chart: Chart) => chart.series.map((series) => series.key);
const line = (chart: Chart, key: string) => chart.points.map((point) => point.values[key]);

describe('withTrend', () => {
  it('starts the average where seven days are known', () => {
    const chart = withTrend(daily([7, 0, 0, 0, 0, 0, 0, 14, 0]), 'count');

    expect(keys(chart)).toEqual(['count', 'average']);
    expect(line(chart, 'average')).toEqual([...Array<undefined>(6), 1, 2, 2]);
  });

  it('continues both lines from the days before the period', () => {
    const chart = withTrend(daily(Array(8).fill(2)), 'count', Array(16).fill(1));

    expect(keys(chart)).toEqual(['count', 'average', 'previous']);
    // The first day averages itself and six days of the period before.
    expect(line(chart, 'average')[0]).toBeCloseTo(8 / 7);
    expect(line(chart, 'average')[7]).toBe(2);
    expect(line(chart, 'previous')).toEqual(Array(8).fill(1));
  });

  it('compares a week with the week before day by day', () => {
    const chart = withTrend(daily([1, 1, 1, 1, 1, 1, 1]), 'count', [7, 6, 5, 4, 3, 2, 1]);

    expect(chart.series.map((series) => series.label)).toEqual(['Штук', 'Неделей раньше']);
    expect(line(chart, 'previous')).toEqual([7, 6, 5, 4, 3, 2, 1]);
  });

  it('leaves today out of the average, and an empty period before out of the chart', () => {
    const chart = withTrend(daily(Array(8).fill(3), moscowToday()), 'count', Array(8).fill(0));

    expect(keys(chart)).toEqual(['count', 'average']);
    expect(line(chart, 'average').at(-1)).toBeUndefined();
    expect(line(chart, 'average').at(-2)).toBeCloseTo((6 * 3 + 3) / 7);
  });

  it('adds nothing to months', () => {
    const chart: Chart = { ...daily(Array(12).fill(1)), per: 'month' };

    expect(withTrend(chart, 'count')).toBe(chart);
  });
});

describe('changeOfSum', () => {
  it('leaves the unfinished day out of both periods', () => {
    expect(changeOfSum([10, 20, 1], [10, 10, 500])).toBe(50);
  });

  it('is unknown without a full period before or with an empty one', () => {
    expect(changeOfSum([1, 2, 3], [1, 2])).toBeNull();
    expect(changeOfSum([1, 2, 3], [0, 0, 5])).toBeNull();
  });
});

describe('dayMarks', () => {
  it('knows the weekend and today', () => {
    expect(dayMarks('2026-09-26')).toEqual({ isRest: true, isOpen: false });
    expect(dayMarks('2026-09-28')).toEqual({ isRest: false, isOpen: false });
    expect(dayMarks(moscowToday()).isOpen).toBe(true);
    expect(dayMarks(daysBefore(moscowToday(), 1)).isOpen).toBe(false);
  });
});

describe('daysPerActive', () => {
  it('adds up the last seven days over everybody of the week', () => {
    const history = Array.from({ length: 10 }, () => ({ active1d: 30, active7d: 70 }));

    expect(daysPerActive(history)).toBe(3);
  });

  it('needs a week of history', () => {
    expect(daysPerActive([{ active1d: 30, active7d: 70 }])).toBeNull();
  });
});

describe('slotWeek', () => {
  it('puts the lesson times on a week, earliest first', () => {
    const slot = { entries: 10, satisfied: 5 };
    const week = slotWeek(
      sportStatsOf({
        slots: [
          { ...slot, weekday: 7, timeStart: '18:40' },
          { ...slot, weekday: 1, timeStart: '08:20', entries: 30 },
          { ...slot, weekday: 3, timeStart: '08:20' },
        ],
      }),
    );

    expect(week.max).toBe(30);
    expect(week.rows.map((row) => row.time)).toEqual(['08:20', '18:40']);
    expect(week.rows[0]?.days.map((day) => day?.entries ?? null)).toEqual([
      30,
      null,
      10,
      null,
      null,
      null,
      null,
    ]);
    expect(week.rows[1]?.days[6]).toEqual({ entries: 10, share: 20, success: 50 });
  });
});
