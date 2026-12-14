// Where the theme, the preview output and the served folders live.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { Translations } from './filters/translate.ts';
import type { Theme } from './render-page.ts';

export const REPO_ROOT = path.resolve(import.meta.dirname, '../..');
export const PREVIEW_DIR = path.join(REPO_ROOT, 'preview');
export const MANIFEST_NAME = 'routes.json';
export const MANIFEST_FILE = path.join(PREVIEW_DIR, MANIFEST_NAME);

export function loadTheme(root = REPO_ROOT): Theme {
  const translations = JSON.parse(readFileSync(path.join(root, 'locales/en.default.json'), 'utf8')) as Translations;
  return { root, translations };
}

export interface ManifestEntry {
  name: string;
  path: string;
  query: string;
  file: string;
  /** Section id → file holding only that section, for ?section_id= requests. */
  sections: Record<string, string>;
}
