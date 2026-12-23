# @itmo-widgets/frame

What the web services of ITMO.Widgets share: the theme, the header with the menu of the services and the
account, and the smooth move from one service to another. Each service stays an application of its own, with its
own repository, image and deploy (ITMO.Widgets ADR 0052, issue #890).

The site itself imports `src/` directly. Another repository installs the built package: it is not in a registry
yet, so its tarball is kept there in `vendor/`:

```bash
npm run build:frame                     # in web/: frame/itmo-widgets-frame-<version>.tgz
npm install ./vendor/itmo-widgets-frame-<version>.tgz   # in the service, after copying the file there
```

Keep the versions of Astryx, React and lucide-react equal to `peerDependencies`. Raise `version` with every
change: npm does not notice a new tarball under an old version.

## A page of a service

```tsx
import '@itmo-widgets/frame/styles.css';
import { AppShell } from '@astryxdesign/core/AppShell';
import { FrameProviders, Header, start } from '@itmo-widgets/frame';

const MAP = { id: 'map', name: 'Карта', path: '/map/' };

start(
  <FrameProviders>
    <AppShell contentPadding={0} variant="section" topNav={<Header current={MAP} />}>
      ...
    </AppShell>
  </FrameProviders>,
);
```

```ts
// vite.config.ts
import { framePage } from '@itmo-widgets/frame/vite';
export default defineConfig({ base: '/map/', plugins: [framePage(), react()] });
```

- `Header`: the open service is selected; `end` holds the page's own actions. The menu comes from
  `GET /api/nav` of Backend, so no service is named here, and a new one appears without a rebuild. While Backend is
  down the open service is still there.
- `AccountMenu withServices={MAP}`: the same menu with the services in it, for a page without a header on a phone.
- `useNav()`: the visitor (`user`) and the services. The last answer is kept in `sessionStorage` (`iw-nav`) until a
  sign-out or the end of the tab, so the next page draws its header at once. A sign-out clears the whole
  `sessionStorage` of the tab: a service may keep there what belongs to the visitor.
- `useThemeMode()`: the choice of `Оформление`, one for the whole site (`localStorage`, `iw-theme`).
- `configureSite('https://widgets.alllexey.dev')`: for a service that still has a domain of its own. Its header links to
  the site and does not ask for the visitor.
- `Missing`: the page for an address the service does not have.
- `framePage()`: the build side - a file with the rules Astryx would add inline, which the site's CSP blocks, and the
  first paint held until the header is drawn.
- `.frame-page` is the page column, `.frame-tabs` the row with the sections of a service.

The pages need the CSP of the site: scripts and styles from own files only.
