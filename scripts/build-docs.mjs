import { createHash } from 'node:crypto';
import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { build } from 'esbuild';
import { compile } from 'tailwindcss';
import highlight from 'highlight.js/lib/core';
import javascript from 'highlight.js/lib/languages/javascript';
import bash from 'highlight.js/lib/languages/bash';
import { buildRevision, buildVersion } from './build-version.mjs';

highlight.registerLanguage('javascript', javascript);
highlight.registerLanguage('bash', bash);

const root = new URL('../', import.meta.url);
const docs = new URL('docs/site/', root);
const out = new URL('_site/docs/', root);
const repo = 'https://github.com/mullojo/basic-orange-purse';
const revision = buildRevision ?? 'main';
const pages = [
  ['','Overview','How the purse works','Follow a Testnet4 transaction from a fresh address to its spending witness. Then explore the code behind each step.'],
  ['design','Design for people','Design for people','An approachable purse for women, families, and people across ages and levels of technical experience.'],
  ['language','The Language of Money','The Language of Money','The words we use when money moves, and how the purse can respect the meaning people give it.'],
  ['features','Features & use cases','What you can do today','Try everyday money movements, recovery, and public-key inspection in the Testnet4 PWA.'],
  ['gallery','Mobile gallery','Basic Orange Purse on mobile','See the purse at an iPhone 14 viewport, from setup to confirmed Testnet4 activity and recovery.'],
  ['keys','Keys & vault','Keys, passkeys, and the vault','How the purse derives signing keys, encrypts its state, and unlocks locally.'],
  ['receive','Receive & activity','Receive, refresh, and track activity','From the first address reservation to a confirmed payment in the activity feed.'],
  ['send','Send & exposure','Send without leaving sibling coins behind','How the purse plans spends, validates inputs, and tracks public key exposure.'],
  ['recovery','Backup & recovery','Back up, restore, and resume','What the encrypted file preserves, what the chain can reconstruct, and when to use a full scan.'],
  ['quantum','Quantum readiness','Quantum readiness and its limits','How Phase 1 reduces public-key exposure, where classical cryptography remains, and what future phases need to prove.'],
  ['algorithms','Algorithms & ratings','Algorithms and Q assessments','A scoped inventory of cryptography, Bitcoin protocols, and purse policies.'],
  ['glossary','Glossary','Purse glossary','Plain-language explanations of terms used in the app and source.'],
  ['deployment','Build & deployment','Build, test, and publish','How the wallet and guides reach GitHub Pages and how installed copies update.'],
  ['reference','Method reference','Core method reference','Find the entry point for each operation and follow it into the source.']
];
const escape = text => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const urlFor = (base, slug) => base + (slug ? slug + '/' : '');
const sourceFiles = new Set(['wallet.js', 'purse.js', 'activity.js', 'backup-status.js', 'sw.js']);
const sources = new Map(await Promise.all([...sourceFiles].map(async file =>
  [file, (await readFile(new URL(file, root), 'utf8')).split('\n')])));

function renderSnippet(file, symbol) {
  const lines = sources.get(file);
  const definition = new RegExp('^(?:export )?(?:(?:async )?function |const )' + symbol + '\\b');
  const start = lines?.findIndex(line => definition.test(line)) ?? -1;
  if (start < 0) throw new Error(`Missing documentation source ${file}#${symbol}`);
  const end = lines[start].endsWith(';') ? start : lines.findIndex((line, index) => index > start && line === '}');
  if (end < start) throw new Error(`Unterminated documentation source ${file}#${symbol}`);
  const source = highlight.highlight(lines.slice(start, end + 1).join('\n'), { language: 'javascript' }).value;
  return `<figure class="snippet"><figcaption><a href="${repo}/blob/${revision}/${file}#L${start + 1}-L${end + 1}">${file} · ${symbol}</a><span class="copy-snippet"></span></figcaption><pre tabindex="0"><code>${source}</code></pre></figure>`;
}

await mkdir(out, { recursive: true });
await cp(new URL('docs/images/mobile/', root), new URL('images/mobile/', out), { recursive: true });
const css = await compile(await readFile(new URL('style.css', docs), 'utf8'), {
  async loadStylesheet(id) {
    const file = new URL(import.meta.resolve(id + '/index.css'));
    return { path: file.pathname, base: process.cwd(), content: await readFile(file, 'utf8') };
  }
});
const style = css.build(['flex', 'flex-wrap', 'items-center', 'justify-between', 'sr-only']);
const bundle = await build({
  entryPoints: [new URL('app.js', docs).pathname],
  bundle: true, format: 'esm', minify: true, write: false,
  define: { 'process.env.NODE_ENV': '"production"', __VUE_OPTIONS_API__: 'false',
    __VUE_PROD_DEVTOOLS__: 'false', __VUE_PROD_HYDRATION_MISMATCH_DETAILS__: 'false' }
});
async function asset(extension, content) {
  const hash = createHash('sha256').update(content).digest('hex').slice(0, 16);
  const name = `guide.${hash}.${extension}`;
  await writeFile(new URL(name, out), content);
  return name;
}
const [stylesheet, script] = await Promise.all([asset('css', style), asset('js', bundle.outputFiles[0].contents)]);

const guidesBySlug = new Map(await Promise.all(pages.map(async ([slug]) =>
  [slug, await readFile(new URL((slug || 'overview') + '.html', docs), 'utf8')])));
const sectionsIn = source => [...source.matchAll(/<h2 id="([a-z0-9-]+)">([^<]+)<\/h2>/g)];
for (const [index, [slug, , title, description]] of pages.entries()) {
  const base = slug ? '../' : './';
  const wallet = base + '../';
  const source = guidesBySlug.get(slug);
  const content = source.replaceAll(/<snippet file="([a-z.-]+)" symbol="(\w+)"\s*\/>/g,
    (_, file, symbol) => renderSnippet(file, symbol))
    .replaceAll(/<pre><code class="language-bash">([^]*?)<\/code><\/pre>/g, (_, code) =>
      `<figure class="snippet"><figcaption>Shell<span class="copy-snippet"></span></figcaption><pre tabindex="0"><code>${highlight.highlight(code.trim(), { language: 'bash' }).value}</code></pre></figure>`)
    .replaceAll('@docs/', base).replaceAll('@repo/', `${repo}/blob/${revision}/`);
  if (content.includes('<snippet')) throw new Error(`Invalid snippet on ${slug || 'overview'}`);
  const headings = sectionsIn(source);
  const guideGroups = [
    ['Start here', pages.slice(0, 5)],
    ['How it works', pages.slice(5, 9)],
    ['Reference', pages.slice(9)]
  ].map(([label, group]) => {
    const items = group.map(([path, name]) =>
      `<li><a href="${urlFor(base, path)}"${path === slug ? ' aria-current="page"' : ''}>${escape(name)}</a></li>`).join('');
    return `<h2>${label}</h2><ul class="guides">${items}</ul>`;
  }).join('');
  const sections = headings.map(([, id, label]) => `<li><a href="#${id}">${label}</a></li>`).join('');
  const searchEntries = pages.flatMap(([path, label, heading, summary]) => {
    const href = urlFor(base, path);
    return [
      { href, label, keywords: heading + ' ' + summary },
      ...sectionsIn(guidesBySlug.get(path)).map(([, id, title]) =>
        ({ href: href + '#' + id, label: title, keywords: label, guide: label }))
    ];
  });
  const neighbors = [pages[index - 1], pages[index + 1]];
  const links = neighbors.map((page, i) => page
    ? `<a href="${urlFor(base, page[0])}">${i ? '' : '← '}${escape(page[1])}${i ? ' →' : ''}</a>`
    : '<span></span>').join('');
  const directory = new URL(slug ? slug + '/' : './', out);
  await mkdir(directory, { recursive: true });
  await writeFile(new URL('index.html', directory), `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="description" content="${escape(description)}">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'">
<title>${escape(title)} | Basic Orange Purse Docs</title>
<link rel="icon" href="${wallet}assets/purse-192.png">
<link rel="stylesheet" href="${base}${stylesheet}">
<script type="module" src="${base}${script}"></script>
</head><body>
<a class="skip" href="#main">Skip to content</a>
<header class="docs-header"><div class="header-inner flex flex-wrap items-center justify-between">
<a class="brand" href="${base}"><img src="${wallet}assets/purse-192.png" alt="" width="34" height="34"><span>Basic Orange Purse Docs<small>${escape(buildVersion)}</small></span></a>
<nav class="header-links" aria-label="Project"><a href="${wallet}">Open Testnet4 purse ↗</a><a href="${repo}/tree/${escape(revision)}">Source${buildRevision ? " · " + escape(revision.slice(0, 7)) : ""} ↗</a></nav>
</div></header>
<div class="layout">
<aside class="sidebar"><div id="docs-search" data-index="${escape(JSON.stringify(searchEntries))}"></div><details class="guide-menu" open><summary>Browse documentation</summary><nav aria-label="Guides">${guideGroups}</nav></details></aside>
<article id="main" tabindex="-1"><header><h1>${escape(title)}</h1><p>${escape(description)}</p></header>
<details class="mobile-contents"><summary>On this page</summary><nav aria-label="Page sections"><ul>${sections}</ul></nav></details>
${content}
<nav class="page-links" aria-label="Adjacent guides">${links}</nav></article>
<nav class="contents" aria-label="On this page"><h2>On this page</h2><ul>${sections}</ul></nav>
</div></body></html>
`);
}
