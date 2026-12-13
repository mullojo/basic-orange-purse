import { readFile, writeFile } from 'node:fs/promises';
import { build } from 'esbuild';
import { compile } from '@vue/compiler-dom';
import { compile as compileCss } from 'tailwindcss';

const { version } = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
const { GITHUB_RUN_NUMBER, GITHUB_RUN_ATTEMPT } = process.env;
const buildVersion = GITHUB_RUN_NUMBER
  ? `v${version} · build ${GITHUB_RUN_NUMBER}.${GITHUB_RUN_ATTEMPT ?? '1'}`
  : `v${version} · local`;
const template = await readFile(new URL('../purse-view.html', import.meta.url), 'utf8');
const tailwind = await compileCss(await readFile(new URL('../purse.css', import.meta.url), 'utf8'), {
  async loadStylesheet(id) {
    const stylesheet = new URL(import.meta.resolve(id + '/index.css'));
    return { path: stylesheet.pathname, base: process.cwd(), content: await readFile(stylesheet, 'utf8') };
  }
});
const classes = [...template.matchAll(/(?:^|\s)class="([^"]+)"/g)].flatMap(([, value]) => value.split(/\s+/));
classes.push('col-span-2'); // Conditional layout for recovered purses.


await build({
  entryPoints: ['purse.js'],
  outfile: 'dist/purse.js',
  bundle: true,
  format: 'esm',
  minify: true,
  define: {
    __PURSE_BUILD_VERSION__: JSON.stringify(buildVersion),
    'process.env.NODE_ENV': '"production"',
    __VUE_OPTIONS_API__: 'false',
    __VUE_PROD_DEVTOOLS__: 'false',
    __VUE_PROD_HYDRATION_MISMATCH_DETAILS__: 'false'
  },
  plugins: [{
    name: 'compile-purse-template',
    setup(builder) {
      builder.onResolve({ filter: /^purse-template$/ }, () => ({
        path: 'purse-view.html', namespace: 'purse-template'
      }));
      builder.onLoad({ filter: /.*/, namespace: 'purse-template' }, async () => {
        return { contents: compile(template, { mode: 'module' }).code, loader: 'js', resolveDir: process.cwd() };
      });
    }
  }]
});

await writeFile(new URL('../dist/purse.css', import.meta.url), tailwind.build(classes));
