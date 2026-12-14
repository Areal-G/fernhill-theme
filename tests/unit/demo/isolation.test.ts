import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { REPO_ROOT } from '../../../tools/preview/theme.ts';

/** Every file under a folder of the repo, as paths from the repo root. */
function filesIn(folder: string): string[] {
  return readdirSync(path.join(REPO_ROOT, folder), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => path.relative(REPO_ROOT, path.join(entry.parentPath, entry.name)));
}

const THEME_FOLDERS = ['assets', 'config', 'layout', 'locales', 'sections', 'snippets', 'templates'];

describe('the demo build', () => {
  it('adds nothing to the theme that ships to Shopify', () => {
    const files = THEME_FOLDERS.flatMap(filesIn).filter((file) => !/\.(png|jpe?g|webp|svg|woff2?)$/.test(file));
    expect(files.length).toBeGreaterThan(50);
    const touched = files.filter((file) =>
      /_demo|fernhill_demo|fernhill-demo|data-demo|DemoConfig/.test(readFileSync(path.join(REPO_ROOT, file), 'utf8')),
    );
    expect(touched).toEqual([]);
  });

  it('never calls the shop fake or broken in what visitors read', () => {
    const files = filesIn('tools/demo');
    expect(files.length).toBeGreaterThan(5);
    for (const file of files) {
      expect(readFileSync(path.join(REPO_ROOT, file), 'utf8'), file).not.toMatch(
        /\b(fake|mock|dummy|not real)\b|local data/i,
      );
    }
  });
});
