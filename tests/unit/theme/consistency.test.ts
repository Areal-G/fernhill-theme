import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseThemeJson, readSchema, type SectionSchema } from '../../../tools/preview/schema.ts';
import { REPO_ROOT } from '../../../tools/preview/theme.ts';

const read = (file: string) => readFileSync(path.join(REPO_ROOT, file), 'utf8');
const list = (folder: string, extension: string) =>
  readdirSync(path.join(REPO_ROOT, folder), { recursive: true })
    .map(String)
    .filter((file) => file.endsWith(extension))
    .map((file) => `${folder}/${file.replaceAll('\\', '/')}`);

const liquidFiles = [...list('layout', '.liquid'), ...list('sections', '.liquid'), ...list('snippets', '.liquid')];
const sectionFiles = list('sections', '.liquid');
const jsonTemplates = [...list('templates', '.json'), ...list('sections', '.json')];

function lookup(tree: unknown, key: string): unknown {
  return key.split('.').reduce<unknown>((node, part) => {
    return typeof node === 'object' && node !== null ? (node as Record<string, unknown>)[part] : undefined;
  }, tree);
}

const storefront = JSON.parse(read('locales/en.default.json')) as unknown;
const schemaLocale = JSON.parse(read('locales/en.default.schema.json')) as unknown;

describe('theme files', () => {
  it.each(sectionFiles)('%s has a valid schema', (file) => {
    expect(() => readSchema(read(file), file)).not.toThrow();
  });

  it.each(liquidFiles)('%s only uses translation keys that exist', (file) => {
    const keys = [...read(file).matchAll(/'([a-z0-9_.]+)'\s*\|\s*t\b/g)].map((match) => match[1] ?? '');
    for (const key of keys) {
      expect(lookup(storefront, key), `${file}: ${key}`).toBeDefined();
    }
  });

  it.each([...sectionFiles, ...jsonTemplates, 'config/settings_schema.json'])(
    '%s only uses schema translation keys that exist',
    (file) => {
      const keys = [...read(file).matchAll(/"t:([a-z0-9_.]+)"/g)].map((match) => match[1] ?? '');
      for (const key of keys) {
        expect(typeof lookup(schemaLocale, key), `${file}: t:${key}`).toBe('string');
      }
    },
  );

  it.each(jsonTemplates)('%s only uses sections that exist', (file) => {
    const json = parseThemeJson(read(file), file) as { sections: Record<string, { type: string }> };
    for (const section of Object.values(json.sections)) {
      expect(sectionFiles, `${file}: ${section.type}`).toContain(`sections/${section.type}.liquid`);
    }
  });

  // A merchant adds sections from the editor only through presets. Main sections belong to their
  // template and group sections to their group, so those two kinds say where they may go instead.
  it.each(sectionFiles)('%s offers a preset or says where it belongs', (file) => {
    const schema = readSchema(read(file), file) as SectionSchema & { presets?: unknown[]; enabled_on?: unknown };
    const isMain = path.basename(file).startsWith('main-');
    const inGroup = jsonTemplates.some(
      (template) =>
        template.startsWith('sections/') && read(template).includes(`"type": "${path.basename(file, '.liquid')}"`),
    );
    if (inGroup) expect(schema.enabled_on, file).toHaveProperty('groups');
    else if (!isMain) expect(schema.presets?.length, file).toBeGreaterThan(0);
  });

  it('only renders icons that the icon snippet draws', () => {
    const icon = read('snippets/icon.liquid');
    const drawn = new Set([...icon.matchAll(/when '([a-z-]+)'/g)].map((match) => match[1]));
    for (const file of liquidFiles) {
      for (const match of read(file).matchAll(/render 'icon', name: '([a-z-]+)'/g)) {
        expect(drawn, `${file}: ${match[1] ?? ''}`).toContain(match[1]);
      }
    }
  });

  it('loads every stylesheet and script that a section names', () => {
    const assets = new Set(readdirSync(path.join(REPO_ROOT, 'assets')));
    for (const file of liquidFiles) {
      for (const match of read(file).matchAll(/'([\w.-]+\.(?:css|js))'\s*\|\s*asset_url/g)) {
        expect(assets, `${file}: ${match[1] ?? ''}`).toContain(match[1]);
      }
    }
  });
});
