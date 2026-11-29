import { useCallback, useEffect, useState, type RefObject } from 'react';

/**
 * How an element fills the screen: `native` is the browser's own full screen, `css` is left to
 * the styles of the page, for a browser that has full screen for video alone (an iPhone).
 */
export type FullscreenMode = 'off' | 'native' | 'css';

/**
 * Full screen for the element of [target]. Asks the browser first; where it has none, or it
 * refuses, the mode is `css` and the page fills the viewport itself. Esc returns either way: the
 * browser does it for its own full screen, this hook for the other.
 */
export function useFullscreen(target: RefObject<HTMLElement | null>): {
  mode: FullscreenMode;
  toggle: () => void;
} {
  const [mode, setMode] = useState<FullscreenMode>('off');

  // The browser's full screen ends without this page asking (Esc, another element): follow it.
  useEffect(() => {
    const follow = () => {
      const isOurs = target.current !== null && document.fullscreenElement === target.current;
      setMode((current) => (isOurs ? 'native' : current === 'native' ? 'off' : current));
    };
    document.addEventListener('fullscreenchange', follow);
    return () => document.removeEventListener('fullscreenchange', follow);
  }, [target]);

  useEffect(() => {
    if (mode !== 'css') return undefined;
    const leave = (event: KeyboardEvent) => {
      // An Esc that closed something inside (a menu of the search) is not for the full screen.
      if (event.key === 'Escape' && !event.defaultPrevented) setMode('off');
    };
    window.addEventListener('keydown', leave);
    return () => window.removeEventListener('keydown', leave);
  }, [mode]);

  const toggle = useCallback(() => {
    if (mode === 'css') {
      setMode('off');
      return;
    }
    if (mode === 'native') {
      void document.exitFullscreen();
      return;
    }
    const element = target.current;
    if (!element) return;
    if (typeof element.requestFullscreen !== 'function') {
      setMode('css');
      return;
    }
    element.requestFullscreen().catch(() => setMode('css'));
  }, [mode, target]);

  return { mode, toggle };
}
