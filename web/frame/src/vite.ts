import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Plugin } from 'vite';

const FILE = 'astryx-layer-slide-rules.css';

/**
 * What the page of a service needs from its build:
 * - Astryx positions menus and tooltips with `@position-try` rules that it adds as an inline
 *   `<style>` on first use. The site's CSP blocks inline styles, and Astryx skips adding the rules
 *   when an element with their id is there, so the page links them as a file under that id;
 * - the entry script holds the first paint (`blocking="render"`): the browser keeps the previous
 *   page on the screen until the next one has its header.
 *
 * `isPage` picks the documents by file name; by default every HTML file of the build is one.
 */
export function framePage({
  isPage = () => true,
}: { isPage?: (file: string) => boolean } = {}): Plugin[] {
  let css = '';
  let id = '';
  let base = '/';
  let root = '';
  return [
    {
      name: 'frame-layer-rules',
      configResolved(config) {
        base = config.base;
        root = config.root;
      },
      async buildStart() {
        // Not among the package's exports: the module is read by its path.
        const file = resolve(root, 'node_modules/@astryxdesign/core/dist/Layer/layerSlideRules.js');
        const rules = (await import(pathToFileURL(file).href)) as {
          slideRulesCss: () => string;
          SLIDE_RULES_ID: string;
        };
        css = rules.slideRulesCss();
        id = rules.SLIDE_RULES_ID;
      },
      configureServer(server) {
        server.middlewares.use(`${base}${FILE}`, (_request, response) => {
          response.setHeader('Content-Type', 'text/css');
          response.end(css);
        });
      },
      generateBundle() {
        this.emitFile({ type: 'asset', name: FILE, source: css });
      },
      transformIndexHtml: {
        order: 'post',
        handler(_html, context) {
          if (!isPage(context.filename)) return;
          const built = Object.values(context.bundle ?? {}).find(
            (file) => file.type === 'asset' && file.names.includes(FILE),
          );
          const href = base + (built ? built.fileName : FILE);
          return [{ tag: 'link', attrs: { rel: 'stylesheet', id, href }, injectTo: 'head' }];
        },
      },
    },
    {
      name: 'frame-hold-paint',
      transformIndexHtml: {
        order: 'post',
        handler: (html, context) =>
          isPage(context.filename)
            ? html.replace(/<script type="module" crossorigin src="[^"]*"/, '$& blocking="render"')
            : html,
      },
    },
  ];
}
