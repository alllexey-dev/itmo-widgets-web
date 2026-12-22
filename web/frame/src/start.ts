import type { ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';

/**
 * Draws a service at once. The entry script blocks the first paint (`blocking="render"`), so the
 * browser keeps the previous page on the screen until this one has its header and content.
 */
export function start(page: ReactNode) {
  const root = createRoot(document.getElementById('root') as HTMLElement);
  flushSync(() => root.render(page));
}
