import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router';
import { BASE } from './router';

/** How often an open tab asks whether the site was deployed again. */
const CHECK_MS = 5 * 60_000;
const ENTRY = /<script[^>]+type="module"[^>]+src="([^"]+)"/;

/** The entry script of a page; its name carries the hash of the build. */
function entryOf(html: string): string | null {
  return ENTRY.exec(html)?.[1] ?? null;
}

/**
 * An open tab keeps the build it started with, and nothing tells it about a deploy. It asks for the
 * page now and then; once the entry script has another name, the next move to another section loads
 * the document instead, so nothing the user is typing is lost.
 */
export function useFreshBuild(reload: () => void = () => window.location.reload()): void {
  const { pathname } = useLocation();
  const isOld = useRef(false);

  useEffect(() => {
    const running = document.querySelector('script[type="module"][src]')?.getAttribute('src');
    if (!running) return;
    let checkedAt = Date.now();
    const check = async () => {
      if (isOld.current || document.visibilityState === 'hidden') return;
      if (Date.now() - checkedAt < CHECK_MS) return;
      checkedAt = Date.now();
      try {
        const response = await fetch(`${BASE}/`, { cache: 'no-store' });
        const entry = response.ok ? entryOf(await response.text()) : null;
        if (entry && entry !== running) isOld.current = true;
      } catch {
        // No connection: the next check asks again.
      }
    };
    const timer = setInterval(() => void check(), CHECK_MS);
    const onReturn = () => void check();
    document.addEventListener('visibilitychange', onReturn);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onReturn);
    };
  }, []);

  const opened = useRef(pathname);
  useEffect(() => {
    if (opened.current === pathname) return;
    opened.current = pathname;
    if (isOld.current) reload();
  }, [pathname, reload]);
}
