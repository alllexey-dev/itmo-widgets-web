import { useMediaQuery } from '@astryxdesign/core/hooks';
import { IconButton } from '@astryxdesign/core/IconButton';
import { Text } from '@astryxdesign/core/Text';
import { Expand, Maximize, Shrink, ZoomIn, ZoomOut } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useThemeMode } from '../../lib/themeMode';
import { COURSE_INKS, FACULTY_INKS, inkOf, type Coloring } from './coloring';
import { factsOf } from './labels';
import { nameOf, type Network } from './model';
import { paint, type Palette } from './paint';
import { Scene, type PointerKind } from './scene';
import { Study } from './Study';

interface Props {
  /** The people and links to draw. */
  network: Network;
  /** The ISU of the picked person, null for nobody. */
  selected: number | null;
  /** The colouring of the people of `network`, null for dots of one colour. */
  coloring: Coloring | null;
  /** The shade the legend holds a light on, by its place in `coloring.shades`; null for none. */
  spot: number | null;
  /** The answer names groups: the card under the pointer says where the person studies. */
  hasGroups: boolean;
  /** The graph fills the screen; the button that asked for it takes it back. */
  isFullscreen: boolean;
  onFullscreen: () => void;
  /** What the picture is, for a reader who does not see it. */
  label: string;
  /** A click on the picked person, or a click with a modifier on anybody. */
  onOpen: (isu: number, inNewTab: boolean) => void;
  /** A click on a person, or on empty space (null). */
  onPick: (isu: number | null) => void;
}

/** What the mount effect hands to the rest of the component. */
interface Stage {
  scene: Scene;
  /** Reads the colours again and draws: the theme changed. */
  recolor: () => void;
}

const ZOOM_STEP = 1.5;
/** On a phone the zoom buttons are finger-sized. */
const PHONE = '(max-width: 640px)';
const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';
const DARK = '(prefers-color-scheme: dark)';

const INKS = [
  'dot',
  'line',
  'accent',
  'focus',
  'text',
  'surface',
  'other',
  ...FACULTY_INKS,
  ...COURSE_INKS,
] as const;

/**
 * The colours of the graph as the browser resolved them: each `fg-ink-*` element takes a design
 * token as its `color` (`graph.css`), and the canvas draws with the computed value. Under a
 * colouring the accent may be the colour of a shade, so the highlight takes the ink of the text.
 */
function paletteOf(root: HTMLElement, coloring: Coloring | null): Palette {
  const ink = (name: (typeof INKS)[number]) => {
    const probe = root.querySelector(`.fg-ink-${name}`);
    return probe ? getComputedStyle(probe).color : 'currentColor';
  };
  return {
    dot: ink('dot'),
    line: ink('line'),
    accent: ink(coloring ? 'focus' : 'accent'),
    shades: coloring
      ? coloring.shades.map((shade) => ({
          color: shade.ink === 'none' ? null : ink(shade.ink),
          // The others and the people without a group are not one place of the picture.
          caption: shade.ink === 'none' || shade.ink === 'other' ? null : shade.label,
        }))
      : null,
    text: ink('text'),
    surface: ink('surface'),
    font: getComputedStyle(root).fontFamily || 'sans-serif',
  };
}

function kindOf(event: PointerEvent): PointerKind {
  return event.pointerType === 'touch' || event.pointerType === 'pen' ? event.pointerType : 'mouse';
}

/**
 * The friendship network on a canvas: drag the background to move, the wheel or a pinch to zoom,
 * drag a person to pull them, hover to see their circle and, in the corner, who it is, click to
 * pick a person and click them again to open them. The layout, the camera and the highlight live
 * in `Scene`; this component sizes the canvas, feeds it pointer input and runs the frames.
 */
export function GraphCanvas({
  network,
  selected,
  coloring,
  spot,
  hasGroups,
  isFullscreen,
  onFullscreen,
  label,
  onOpen,
  onPick,
}: Props) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<Stage | null>(null);
  const [hovered, setHovered] = useState<number | null>(null);
  // The colouring the palette is read for, whenever the theme asks for the colours again.
  const look = useRef<Coloring | null>(null);
  const { mode } = useThemeMode();
  const buttonSize = useMediaQuery(PHONE) ? 'lg' : 'sm';

  // The latest callbacks, so the scene made once always calls the current ones.
  const actions = useRef({ onOpen, onPick });
  useEffect(() => {
    actions.current = { onOpen, onPick };
  }, [onOpen, onPick]);

  useEffect(() => {
    const root = box.current;
    const element = canvas.current;
    if (!root || !element) return undefined;
    const context = element.getContext('2d');
    let palette = paletteOf(root, look.current);
    let ratio = 1;
    let due = 0;

    const draw = (now: number) => {
      due = 0;
      const isBusy = scene.frame(now);
      if (context) paint(context, scene, palette, ratio);
      if (isBusy) invalidate();
    };
    const invalidate = () => {
      if (!due) due = requestAnimationFrame(draw);
    };
    const scene = new Scene({
      invalidate,
      onHover: setHovered,
      onOpen: (isu, inNewTab) => actions.current.onOpen(isu, inNewTab),
      onPick: (isu) => actions.current.onPick(isu),
      onCursor: (cursor) => {
        element.dataset.cursor = cursor;
      },
    });

    const measure = () => {
      const width = root.clientWidth;
      const height = root.clientHeight;
      ratio = window.devicePixelRatio || 1;
      const pixelWidth = Math.round(width * ratio);
      const pixelHeight = Math.round(height * ratio);
      if (element.width !== pixelWidth || element.height !== pixelHeight) {
        element.width = pixelWidth;
        element.height = pixelHeight;
      }
      scene.resize(width, height);
      // A resized canvas is blank: draw now, not a frame later.
      if (due) cancelAnimationFrame(due);
      draw(performance.now());
    };
    const observer = new ResizeObserver(measure);
    observer.observe(root);

    const still = window.matchMedia(REDUCED_MOTION);
    const applyStill = () => {
      scene.isStill = still.matches;
    };
    applyStill();
    still.addEventListener('change', applyStill);

    const recolor = () => {
      palette = paletteOf(root, look.current);
      invalidate();
    };
    const scheme = window.matchMedia(DARK);
    scheme.addEventListener('change', recolor);

    const at = (event: MouseEvent) => {
      const rect = element.getBoundingClientRect();
      return { x: event.clientX - rect.left, y: event.clientY - rect.top };
    };
    const down = (event: PointerEvent) => {
      // The left button drags and clicks, the middle one opens in a new tab.
      if (event.pointerType === 'mouse' && event.button > 1) return;
      element.setPointerCapture?.(event.pointerId);
      const point = at(event);
      scene.pointerDown(event.pointerId, point.x, point.y, kindOf(event));
    };
    const move = (event: PointerEvent) => {
      const point = at(event);
      scene.pointerMove(event.pointerId, point.x, point.y, kindOf(event));
    };
    const up = (event: PointerEvent) => {
      const point = at(event);
      scene.pointerUp(
        event.pointerId,
        point.x,
        point.y,
        event.ctrlKey || event.metaKey || event.button === 1,
      );
    };
    const cancel = (event: PointerEvent) => scene.pointerCancel(event.pointerId);
    const leave = () => scene.pointerLeave();
    const wheel = (event: WheelEvent) => {
      // The wheel zooms the graph instead of scrolling the page under it.
      event.preventDefault();
      const point = at(event);
      const lines = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : 1;
      scene.wheel(point.x, point.y, event.deltaY * lines, event.ctrlKey);
    };
    // The middle button would start the browser's own scrolling.
    const press = (event: MouseEvent) => {
      if (event.button === 1) event.preventDefault();
    };
    element.addEventListener('pointerdown', down);
    element.addEventListener('pointermove', move);
    element.addEventListener('pointerup', up);
    element.addEventListener('pointercancel', cancel);
    element.addEventListener('pointerleave', leave);
    element.addEventListener('wheel', wheel, { passive: false });
    element.addEventListener('mousedown', press);

    stage.current = { scene, recolor };
    measure();
    return () => {
      stage.current = null;
      if (due) cancelAnimationFrame(due);
      observer.disconnect();
      still.removeEventListener('change', applyStill);
      scheme.removeEventListener('change', recolor);
      element.removeEventListener('pointerdown', down);
      element.removeEventListener('pointermove', move);
      element.removeEventListener('pointerup', up);
      element.removeEventListener('pointercancel', cancel);
      element.removeEventListener('pointerleave', leave);
      element.removeEventListener('wheel', wheel);
      element.removeEventListener('mousedown', press);
    };
  }, []);

  // The people first, then the pick: a picked person has to be on screen to be brought into view.
  // A new pick alone leaves the layout as it is.
  // The colouring of new people comes with them, so they are laid out gathered from the start;
  // a new colouring of the same people is the business of the effect below.
  const gathering = useRef<Uint16Array | null>(null);
  useEffect(() => {
    gathering.current = coloring?.clusterOf ?? null;
  }, [coloring]);
  useEffect(() => {
    stage.current?.scene.setNetwork(network, gathering.current);
  }, [network]);
  useEffect(() => {
    stage.current?.scene.select(selected);
  }, [network, selected]);

  // After the people: a colouring names their places.
  useEffect(() => {
    look.current = coloring;
    stage.current?.scene.tint(coloring?.shadeOf ?? null, spot);
    stage.current?.scene.cluster(coloring?.clusterOf ?? null);
    stage.current?.recolor();
  }, [network, coloring, spot]);

  useEffect(() => {
    stage.current?.recolor();
  }, [mode]);

  // The picked person has a card of their own: a second one with the same lines would be noise.
  const person =
    hovered === null || hovered === selected
      ? undefined
      : network.people.find((item) => item.isu === hovered);
  const ink = coloring && person ? inkOf(coloring, network, person.isu) : null;

  return (
    <div ref={box} className="fg-box">
      <canvas ref={canvas} className="fg-canvas" role="img" aria-label={label} />
      <span className="fg-inks" aria-hidden="true">
        {INKS.map((ink) => (
          <i key={ink} className={`fg-ink-${ink}`} />
        ))}
      </span>
      {person ? (
        <div className="fg-tip" role="note" aria-label="Под указателем">
          <Text weight="medium">{nameOf(person)}</Text>
          <Text type="supporting" color="secondary" hasTabularNumbers>
            {factsOf(person)}
          </Text>
          {hasGroups ? <Study person={person} ink={ink} /> : null}
        </div>
      ) : null}
      <div className="fg-controls">
        <IconButton
          label="Приблизить"
          icon={<ZoomIn size={16} />}
          size={buttonSize}
          onClick={() => stage.current?.scene.zoomBy(ZOOM_STEP)}
        />
        <IconButton
          label="Отдалить"
          icon={<ZoomOut size={16} />}
          size={buttonSize}
          onClick={() => stage.current?.scene.zoomBy(1 / ZOOM_STEP)}
        />
        <IconButton
          label="Показать всё"
          icon={<Maximize size={16} />}
          size={buttonSize}
          onClick={() => stage.current?.scene.fit()}
        />
        <IconButton
          label={isFullscreen ? 'Выйти из полноэкранного режима' : 'На весь экран'}
          icon={isFullscreen ? <Shrink size={16} /> : <Expand size={16} />}
          size={buttonSize}
          onClick={onFullscreen}
        />
      </div>
    </div>
  );
}
