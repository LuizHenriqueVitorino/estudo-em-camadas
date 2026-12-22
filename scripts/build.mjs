import { cp, mkdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const output = path.join(root, 'dist', 'extension');
await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });
for (const name of ['manifest.json', 'src', 'assets']) {
  await cp(path.join(root, name), path.join(output, name), { recursive: true });
}
console.log('Extensão gerada em dist/extension');
