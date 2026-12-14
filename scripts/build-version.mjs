import { readFile } from 'node:fs/promises';

const { version } = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
const { GITHUB_RUN_NUMBER, GITHUB_RUN_ATTEMPT } = process.env;

export const buildVersion = GITHUB_RUN_NUMBER
  ? `v${version} · build ${GITHUB_RUN_NUMBER}.${GITHUB_RUN_ATTEMPT ?? '1'}`
  : `v${version} · local`;

export const buildRevision = process.env.GITHUB_SHA ?? null;
