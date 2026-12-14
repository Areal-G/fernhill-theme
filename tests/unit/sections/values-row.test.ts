import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { readSchema } from '../../../tools/preview/schema.ts';
import { REPO_ROOT } from '../../../tools/preview/theme.ts';
import { homeSection } from '../support/home.ts';
import { renderSection } from '../support/sections.ts';
import { squish } from '../support/theme.ts';

describe('values row on the home page', () => {
  it('lists each promise with its icon, title and text', async () => {
    const html = await homeSection('values');
    expect(html.match(/<li class="values-row__item"/g)).toHaveLength(3);
    expect(html).toContain('<svg class="icon icon--shield"');
    expect(html).toContain('<svg class="icon icon--sync"');
    expect(html).toContain('<svg class="icon icon--people"');
    expect(html).toContain(
      '<p class="values-row__title">Washes at 60°C</p><p class="values-row__text text-muted">Tested for 100 hot washes without fading or shrinking.</p>',
    );
  });
});

describe('values row settings', () => {
  it('uses the block defaults', async () => {
    const html = squish(await renderSection('values-row', { blocks: [{ type: 'value' }] }));
    expect(html).toContain('<svg class="icon icon--shield"');
    expect(html).toContain('<p class="values-row__title">Free repairs for a year</p>');
  });

  it('drops empty text and renders nothing without blocks', async () => {
    const one = squish(
      await renderSection('values-row', { blocks: [{ type: 'value', settings: { icon: 'truck', text: '' } }] }),
    );
    expect(one).toContain('<svg class="icon icon--truck"');
    expect(one).not.toContain('values-row__text');
    const none = squish(await renderSection('values-row'));
    expect(none).toContain('<div class="values-row page-width"></div>');
  });

  it('offers only icons that the icon snippet draws', () => {
    const read = (file: string) => readFileSync(path.join(REPO_ROOT, file), 'utf8');
    const schema = readSchema(read('sections/values-row.liquid'), 'values-row');
    const options = schema.blocks[0]?.settings.find((setting) => setting.id === 'icon')?.options ?? [];
    const drawn = new Set([...read('snippets/icon.liquid').matchAll(/when '([a-z-]+)'/g)].map((match) => match[1]));
    expect(options.length).toBeGreaterThan(0);
    for (const option of options) expect(drawn, option.value).toContain(option.value);
  });
});
