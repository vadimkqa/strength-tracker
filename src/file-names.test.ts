import { readdirSync } from 'node:fs';
import { expect, it } from 'vitest';

it('has no source files whose names differ only in capitals, which Macs cannot tell apart', () => {
  const names = readdirSync('src', { recursive: true }).map((f) =>
    String(f).replace(/\.(tsx?|css)$/, ''),
  );
  const seen = new Map<string, string>();
  const clashes = [...new Set(names)].filter((name) => {
    const key = name.toLowerCase();
    if (seen.has(key)) return true;
    seen.set(key, name);
    return false;
  });
  expect(clashes).toEqual([]);
});
