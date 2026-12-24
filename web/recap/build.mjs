/**
 * The year recap of the app: `recap/2026` goes to `dist/recap/2026/<hash>/`, where the hash is of all
 * its files, so nginx lets them be cached for good and a page never mixes files of two builds. Only
 * `index.html` stays at the address the app opens; it names the files of its build and loads all
 * scripts at once instead of finding them import by import.
 */
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';

const source = resolve(import.meta.dirname, '2026');
const target = resolve(import.meta.dirname, '../dist/recap/2026');
const files = readdirSync(source, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile() && entry.name !== '.DS_Store')
  .map((entry) => relative(source, resolve(entry.parentPath, entry.name)))
  .filter((file) => file !== 'index.html')
  .sort();
if (files.includes('profiles.js')) throw new Error('profiles.js holds real students');

const hash = createHash('sha256');
for (const file of files) hash.update(`${file}\0`).update(readFileSync(resolve(source, file)));
const build = hash.digest('hex').slice(0, 10);
for (const file of files) {
  mkdirSync(dirname(resolve(target, build, file)), { recursive: true });
  cpSync(resolve(source, file), resolve(target, build, file));
}

const preload = files
  .filter((file) => file.endsWith('.js'))
  .map((file) => `<link rel="modulepreload" href="${build}/${file}">`)
  .join('\n');
const html = readFileSync(resolve(source, 'index.html'), 'utf8')
  .replace(/ (href|src)="([^"]+)"/g, (whole, name, file) => {
    if (!files.includes(file)) throw new Error(`index.html names ${file}, which is not there`);
    return ` ${name}="${build}/${file}"`;
  })
  .replace('<body>', () => `${preload}\n<body>`);
writeFileSync(resolve(target, 'index.html'), html);
console.log(`Year recap: ${files.length} files in dist/recap/2026/${build}/`);
