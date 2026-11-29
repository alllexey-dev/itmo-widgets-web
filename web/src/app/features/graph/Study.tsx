import { Text } from '@astryxdesign/core/Text';
import type { Ink } from './coloring';
import { studyOf } from './labels';
import type { Person } from './model';

/**
 * A sample of a colour of the graph: the same token the canvas draws with (`fg-ink-*` in
 * `graph.css`). People without a group are hollow dots, and so is their sample.
 */
export function Swatch({ ink }: { ink: Ink }) {
  return (
    <span
      className={ink === 'none' ? 'fg-swatch fg-swatch-hollow' : `fg-swatch fg-ink-${ink}`}
      aria-hidden="true"
    />
  );
}

/**
 * Where a person studies, in words: `ФПИиКТ · 2 курс · P3212`. Under a colouring the sample of
 * their shade stands before it, so the card and the legend agree without the meaning being in
 * the colour.
 */
export function Study({ person, ink }: { person: Person; ink: Ink | null }) {
  return (
    <Text type="supporting" color="secondary" hasTabularNumbers className="fg-study">
      {ink ? <Swatch ink={ink} /> : null}
      {studyOf(person)}
    </Text>
  );
}
