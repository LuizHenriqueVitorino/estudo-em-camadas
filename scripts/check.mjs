import { readFile, readdir, access } from 'node:fs/promises';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const readJson = async name => JSON.parse(await readFile(path.join(root, name), 'utf8'));
const manifest = await readJson('manifest.json');
const pkg = await readJson('package.json');
if (manifest.version !== pkg.version) throw new Error('Versões de manifest.json e package.json divergentes');

const references = [
  manifest.background.service_worker, manifest.side_panel.default_path,
  ...Object.values(manifest.icons), ...Object.values(manifest.action.default_icon),
  ...manifest.content_scripts.flatMap(script => [...(script.js || []), ...(script.css || [])])
];
for (const file of references) await access(path.join(root, file));

const panelPath = path.join(root, manifest.side_panel.default_path);
const html = await readFile(panelPath, 'utf8');
for (const match of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
  if (!/^(?:https?:|#)/.test(match[1])) await access(path.resolve(path.dirname(panelPath), match[1]));
}

async function checkScripts(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) await checkScripts(file);
    else if (/\.(?:js|cjs|mjs)$/.test(entry.name)) {
      const result = spawnSync(process.execPath, ['--check', file], { stdio: 'inherit' });
      if (result.status !== 0) throw new Error('Falha de sintaxe em ' + file);
    }
  }
}
for (const dir of ['src', 'tests', 'scripts']) await checkScripts(path.join(root, dir));
console.log('Manifesto, referências do painel e sintaxe verificados.');
