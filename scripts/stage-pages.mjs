import { createHash } from 'node:crypto';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { buildRevision, buildVersion } from './build-version.mjs';

const root = new URL('../', import.meta.url);
const site = new URL('_site/', root);
const manifest = await readFile(new URL('dist/purse-build.json', root), 'utf8').catch(error => {
  if (error.code === 'ENOENT') throw new Error('Build the wallet before staging Pages. Run pnpm run build.');
  throw error;
});
const walletBuild = JSON.parse(manifest);
if (walletBuild.version !== buildVersion || walletBuild.revision !== buildRevision) {
  throw new Error('The wallet build metadata does not match this Pages build. Rebuild the wallet before staging.');
}
await Promise.all(['dist/', 'assets/'].map(path => mkdir(new URL(path, site), { recursive: true })));

let html = await readFile(new URL('index.html', root), 'utf8');
const buildHash = createHash('sha256');
for (const extension of ['js', 'css']) {
  const source = `dist/purse.${extension}`;
  const bytes = await readFile(new URL(source, root));
  buildHash.update(bytes);
  const hash = createHash('sha256').update(bytes).digest('hex').slice(0, 16);
  const target = `dist/purse.${hash}.${extension}`;
  if (!html.includes(`"./${source}"`)) throw new Error(`Missing asset reference for ${source}`);
  html = html.replace(`"./${source}"`, `"./${target}"`);
  await writeFile(new URL(target, site), bytes);
}

const worker = await readFile(new URL('sw.js', root), 'utf8');
const offline = await readFile(new URL('offline.html', root));
const workerVersion = buildHash.update(html).update(worker).update(offline).digest('hex').slice(0, 16);
await writeFile(new URL('sw.js', site), worker.replace("'local'", JSON.stringify(workerVersion)));
await writeFile(new URL('offline.html', site), offline);

await Promise.all([
  'manifest.webmanifest',
  'assets/purse-192.png', 'assets/purse-512.png', 'assets/share.jpg'
].map(path => copyFile(new URL(path, root), new URL(path, site))));
await writeFile(new URL('index.html', site), html);
await import('./build-docs.mjs');
