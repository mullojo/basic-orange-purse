import { createHash } from 'node:crypto';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const site = new URL('_site/', root);
await Promise.all(['dist/', 'assets/'].map(path => mkdir(new URL(path, site), { recursive: true })));

let html = await readFile(new URL('index.html', root), 'utf8');
for (const extension of ['js', 'css']) {
  const source = `dist/purse.${extension}`;
  const bytes = await readFile(new URL(source, root));
  const hash = createHash('sha256').update(bytes).digest('hex').slice(0, 16);
  const target = `dist/purse.${hash}.${extension}`;
  if (!html.includes(`"./${source}"`)) throw new Error(`Missing asset reference for ${source}`);
  html = html.replace(`"./${source}"`, `"./${target}"`);
  await writeFile(new URL(target, site), bytes);
}

await Promise.all([
  'manifest.webmanifest', 'offline.html', 'sw.js',
  'assets/purse-192.png', 'assets/purse-512.png', 'assets/share.jpg'
].map(path => copyFile(new URL(path, root), new URL(path, site))));
await writeFile(new URL('index.html', site), html);
