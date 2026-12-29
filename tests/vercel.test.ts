import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CSP } from '../vite.config.ts';

const config = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8')) as {
  headers: { source: string; headers: { key: string; value: string }[] }[];
};
const ignore = readFileSync(new URL('../.vercelignore', import.meta.url), 'utf8').split(/\r?\n/);

describe('vercel deployment', () => {
  it('sends the same Content-Security-Policy as the build, plus frame-ancestors', () => {
    const all = config.headers.find((h) => h.source === '/(.*)');
    const csp = all?.headers.find((h) => h.key === 'Content-Security-Policy')?.value;
    expect(csp).toBe(`${CSP}; frame-ancestors 'none'`);
  });

  it('never uploads the real export', () => {
    for (const entry of ['data/', 'Rider/', '*.zip', '*.csv']) expect(ignore).toContain(entry);
  });
});
