import { readFile, writeFile } from 'node:fs/promises';

const load = name => readFile(new URL('src/' + name, import.meta.url), 'utf8');
const shell = await load('shell.html');
const css = await load('style.css');
const sources = ['library', 'variants', 'zip', 'documents', 'app', 'settings'];
const script = (await Promise.all(sources.map(name => load(name + '.js')))).join('\n');
if (/<\/script/i.test(script)) throw new Error('Script contains an HTML closing tag');
await writeFile(new URL('index.html', import.meta.url), shell
  .replace('/* STYLE */', () => css)
  .replace('/* SCRIPT */', () => '"use strict";\n' + script + '\nstart();'));
