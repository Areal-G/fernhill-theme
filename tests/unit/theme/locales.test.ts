import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const root = path.resolve(import.meta.dirname, '../../..');

function readJson(file: string): unknown {
  return JSON.parse(readFileSync(path.join(root, file), 'utf8'));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

// Sorted keys put every new namespace in one predictable place, so parallel branches rarely touch the same lines.
function unsortedPaths(value: unknown, prefix = ''): string[] {
  if (!isRecord(value)) return [];
  const keys = Object.keys(value);
  const sorted = [...keys].sort((a, b) => a.localeCompare(b, 'en'));
  const here = keys.join() === sorted.join() ? [] : [prefix || '(root)'];
  return [...here, ...keys.flatMap((key) => unsortedPaths(value[key], prefix ? `${prefix}.${key}` : key))];
}

function leaves(value: unknown, prefix = ''): [string, unknown][] {
  if (!isRecord(value)) return [[prefix, value]];
  return Object.entries(value).flatMap(([key, child]) => leaves(child, prefix ? `${prefix}.${key}` : key));
}

describe.each(['locales/en.default.json', 'locales/en.default.schema.json'])('%s', (file) => {
  const locale = readJson(file);

  it('keeps keys in alphabetical order at every level', () => {
    expect(unsortedPaths(locale)).toEqual([]);
  });

  it('holds only non-empty strings', () => {
    const bad = leaves(locale).filter(([, value]) => typeof value !== 'string' || value.trim() === '');
    expect(bad.map(([key]) => key)).toEqual([]);
  });
});
