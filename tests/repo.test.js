import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const skip = new Set(['node_modules', 'dist', '.git', 'backups']);

const walk = dir =>
  readdirSync(dir).flatMap(name => {
    if (skip.has(name)) return [];
    const full = path.join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });

const files = walk(root).filter(f => /\.(js|ts|tsx|css|html|json|sql|md|yml)$/.test(f));
const locales = Object.fromEntries(readdirSync(path.join(root, 'locales')).map(f => [f.slice(0, -5), JSON.parse(readFileSync(path.join(root, 'locales', f), 'utf8'))]));

describe('locales', () => {
  it('every language defines every key of English', () => {
    const keys = Object.keys(locales.en);
    for (const [code, dict] of Object.entries(locales)) {
      expect(Object.keys(dict).sort(), code).toEqual(keys.slice().sort());
    }
  });

  it('keeps placeholders identical across languages', () => {
    const vars = s => (s.match(/\{[a-z]+\}/g) || []).sort().join();
    for (const [code, dict] of Object.entries(locales)) {
      for (const k of Object.keys(locales.en)) expect(vars(dict[k]), code + ':' + k).toBe(vars(locales.en[k]));
    }
  });

  it('defines every key used by the dashboard and the widget', () => {
    const src = files.filter(f => /dashboard\/src|widget\.js/.test(f)).map(f => readFileSync(f, 'utf8')).join('\n');
    const used = [...src.matchAll(/\bt\('([a-z_0-9]+)'/g)].map(m => m[1]).filter(k => !k.endsWith('_'));
    for (const k of used) expect(locales.en[k], k).toBeTruthy();
  });
});

describe('repository rules', () => {
  it('contains no emoji or pictographic symbols', () => {
    const re = /[\u{1F000}-\u{1FAFF}\u{2190}-\u{21FF}\u{2300}-\u{23FF}\u{25A0}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}\u{200D}]/u;
    for (const f of files) expect(re.test(readFileSync(f, 'utf8')), f).toBe(false);
  });

  it('has no line comments in code', () => {
    for (const f of files.filter(f => /\.(js|ts|tsx|css)$/.test(f))) {
      const bad = readFileSync(f, 'utf8').split('\n').filter(l => /^\s*(\/\/|\/\*|\* )/.test(l));
      expect(bad, f).toEqual([]);
    }
  });

  it('keeps the server SDK out of the browser package and the other way round', () => {
    const server = readFileSync(path.join(root, 'packages/sdk-server/index.js'), 'utf8');
    const widget = readFileSync(path.join(root, 'packages/widget/widget.js'), 'utf8');
    expect(/document\.(createElement|head)/.test(server)).toBe(false);
    expect(/siteverify|secret/i.test(widget)).toBe(false);
  });

  it('numbers migrations sequentially', () => {
    const names = readdirSync(path.join(root, 'database/migrations')).sort();
    names.forEach((n, i) => expect(n.startsWith(String(i + 1).padStart(3, '0') + '_'), n).toBe(true));
  });
});
