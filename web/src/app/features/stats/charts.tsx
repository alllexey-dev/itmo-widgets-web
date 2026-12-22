// The small marks of the statistics page: a sparkline, a segmented bar and a meter. The time chart
// is in TimeChart.tsx. Colours are Astryx data visualisation tokens behind the `--st-c-*` variables
// of stats.css. Marks get their colour from a `data-series` attribute and their geometry from SVG
// attributes: no inline styles.

import { formatInt, formatPct, shareOf } from './format';
import type { SeriesColor } from './labels';
import { sum, type Segment } from './model';

export { TimeChart } from './TimeChart';

export type SparkKind = 'line' | 'bars';

// ---------------------------------------------------------------- sparkline

const SPARK_WIDTH = 100;
const SPARK_HEIGHT = 28;

/**
 * The trend of a tile, without axes: decoration next to a number that is already there. A level is
 * a line that ends in a dot on the latest value; counts of separate days are columns from zero.
 */
export function Sparkline({ values, as = 'line' }: { values: readonly number[]; as?: SparkKind }) {
  if (values.length < 2) return null;
  const min = as === 'bars' ? 0 : Math.min(...values);
  const max = Math.max(...values);
  const yOf = (value: number) =>
    max === min
      ? SPARK_HEIGHT / 2
      : SPARK_HEIGHT - 3 - ((value - min) / (max - min)) * (SPARK_HEIGHT - 6);
  const points = values.map(
    (value, index) =>
      `${((index / (values.length - 1)) * SPARK_WIDTH).toFixed(2)},${yOf(value).toFixed(2)}`,
  );
  const line = `M${points.join('L')}`;
  const band = SPARK_WIDTH / values.length;
  return (
    <svg
      className="st-spark"
      viewBox={`0 0 ${SPARK_WIDTH} ${SPARK_HEIGHT}`}
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      {as === 'bars' ? (
        values.map((value, index) => {
          const height = max > 0 ? (value / max) * SPARK_HEIGHT : 0;
          return (
            // The columns of a sparkline are told apart by their order alone.
            <rect
              key={index}
              className="st-spark-bar"
              x={index * band + band * 0.15}
              width={band * 0.7}
              y={SPARK_HEIGHT - height}
              height={height}
            />
          );
        })
      ) : (
        <>
          <path className="st-spark-line" d={line} vectorEffect="non-scaling-stroke" />
          {/* A line of no length with round caps: a dot the stretched box does not squash. */}
          <path
            className="st-spark-end"
            d={`M${points.at(-1)}h0.01`}
            vectorEffect="non-scaling-stroke"
          />
        </>
      )}
    </svg>
  );
}

// ---------------------------------------------------------------- segmented bar

/** One whole split into parts: a thin bar over a list that carries every name, value and share. */
export function SegmentBar({ segments, label }: { segments: Segment[]; label: string }) {
  const total = sum(segments.map((segment) => segment.value));
  const present = segments.filter((segment) => segment.value > 0);
  const parts = present.reduce<(Segment & { start: number; width: number })[]>((list, segment) => {
    const previous = list.at(-1);
    const start = previous ? previous.start + previous.width : 0;
    return [...list, { ...segment, start, width: shareOf(segment.value, total) }];
  }, []);
  return (
    <div className="st-seg">
      <svg className="st-seg-bar" role="img" aria-label={label}>
        <rect className="st-seg-track" width="100%" height="100%" />
        {parts.map((part) => (
          <rect
            key={part.key}
            x={`${part.start}%`}
            width={`${part.width}%`}
            height="100%"
            data-series={part.color}
          />
        ))}
        {parts.slice(1).map((part) => (
          <rect
            key={`gap-${part.key}`}
            className="st-seg-gap"
            x={`${part.start}%`}
            width="2"
            height="100%"
          />
        ))}
      </svg>
      <ul className="st-seg-list">
        {present.map((segment) => (
          <li key={segment.key}>
            <span className="st-key-box" data-series={segment.color} />
            <span className="st-seg-label">{segment.label}</span>
            <span className="st-seg-value">{formatInt(segment.value)}</span>
            <span className="st-seg-share">{formatPct(shareOf(segment.value, total))}</span>
          </li>
        ))}
        <Absent segments={segments} />
      </ul>
    </div>
  );
}

/** The parts with nothing in them, named in one quiet line instead of a row of zeros each. */
function Absent({ segments }: { segments: Segment[] }) {
  const names = segments.filter((segment) => segment.value === 0).map((segment) => segment.label);
  return names.length ? <li className="st-absent">Нет: {names.join(', ')}</li> : null;
}

// ---------------------------------------------------------------- ranked list

/**
 * Parts whose names are not a state and need no colour of their own: one row each, the largest
 * first, with a bar as long as its share. Colours would only have to be looked up here.
 */
export function RankList({
  segments,
  label,
  isOrdered,
}: {
  segments: Segment[];
  label: string;
  /** The parts have an order of their own, as steps of time do: it is kept. */
  isOrdered?: boolean;
}) {
  const total = sum(segments.map((segment) => segment.value));
  return (
    <ul className="st-rank" aria-label={label}>
      {segments
        .filter((segment) => segment.value > 0)
        .sort((a, b) => (isOrdered ? 0 : b.value - a.value))
        .map((segment) => (
          <li key={segment.key}>
            <span className="st-seg-label">{segment.label}</span>
            <span className="st-seg-value">{formatInt(segment.value)}</span>
            <span className="st-seg-share">{formatPct(shareOf(segment.value, total))}</span>
            <Meter value={segment.value} max={total} />
          </li>
        ))}
      <Absent segments={segments} />
    </ul>
  );
}

// ---------------------------------------------------------------- meter

/** A bar next to a number that is already written: the value as a share of a maximum. */
export function Meter({
  value,
  max,
  color = 'blue',
}: {
  value: number;
  max: number;
  color?: SeriesColor;
}) {
  const share = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
  return (
    <svg className="st-meter" aria-hidden="true">
      <rect className="st-meter-track" width="100%" height="100%" />
      <rect width={`${share * 100}%`} height="100%" rx="3" data-series={color} />
    </svg>
  );
}
