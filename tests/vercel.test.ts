import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { CSP } from '../vite.config.ts';

const config = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8')) as {
  headers: { source: string; headers: { key: string; value: string }[] }[];
};
const root = fileURLToPath(new URL('..', import.meta.url));
const ignore =readFileSync(new URL('../.vercelignore', import.meta.url), 'utf8').split(/\r?\n/);

describe('vercel deployment', () => {
  it('sends the same Content-Security-Policy as the build, plus frame-ancestors', () => {
    const all = config.headers.find((h) => h.source === '/(.*)');
    const csp = all?.headers.find((h) => h.key === 'Content-Security-Policy')?.value;
    expect(csp).toBe(`${CSP}; frame-ancestors 'none'`);
  });

  it('never uploads the real export', () => {
    for (const entry of ['/data/', '/Rider/', '*.zip', '*.csv']) expect(ignore).toContain(entry);
  });

  it('uploads every file the build needs', () => {
    // git applies the same ignore rules as Vercel. List tracked files the ignore list would drop.
    const dropped = execFileSync('git', ['ls-files', '-c', '-i', '--exclude-from=.vercelignore'], { cwd: root, encoding: 'utf8' })
      .split(/\r?\n/)
      .filter(Boolean);
    const needed = /^(src\/|public\/|index\.html$|package(-lock)?\.json$|tsconfig\.json$|vite\.config\.ts$|vercel\.json$|scripts\/sw-plugin\.ts$)/;
    expect(dropped.filter((f) => needed.test(f))).toEqual([]);
  });
});
