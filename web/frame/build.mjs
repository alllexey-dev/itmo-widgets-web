// Builds the package other repositories install: `npm run build:frame`, then a tarball in `frame/`.
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';

const root = import.meta.dirname;
const web = resolve(root, '..');
rmSync(resolve(root, 'dist'), { recursive: true, force: true });
execFileSync(resolve(web, 'node_modules/.bin/tsc'), ['-p', root], { stdio: 'inherit' });
for (const file of ['styles.css', 'base.css', 'frame.css'])
  cpSync(resolve(root, 'src', file), resolve(root, 'dist/frame/src', file));
mkdirSync(resolve(root, 'dist/src/themes'), { recursive: true });
cpSync(resolve(web, 'src/themes/widgets'), resolve(root, 'dist/src/themes/widgets'), {
  recursive: true,
  filter: (path) => !/widgetsTheme\./.test(path),
});
execFileSync('npm', ['pack', '--silent'], { cwd: root, stdio: 'inherit' });
