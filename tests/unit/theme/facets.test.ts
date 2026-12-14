import { describe, expect, it } from 'vitest';
import { renderInTheme, squish } from '../support/theme.ts';

describe('facets snippet', () => {
  const value = (label: string, valueCount: number, active = false) => ({
    label,
    value: label,
    count: valueCount,
    active,
    param_name: 'filter.v.option.fit',
  });
  const render = async (chipFilters: string) =>
    squish(
      await renderInTheme(
        "{% render 'facets', filters: filters, section_id: 'main', chip_filters: chip_filters %}",
        {},
        {
          chip_filters: chipFilters,
          filters: [
            {
              type: 'list',
              label: 'Fit',
              param_name: 'filter.v.option.fit',
              presentation: 'text',
              values: [value('Relaxed', 4), value('Slim', 0), value('Long', 0, true)],
            },
            {
              type: 'boolean',
              label: 'Availability',
              param_name: 'filter.v.availability',
              presentation: null,
              values: [{ ...value('In stock', 9), value: '1', param_name: 'filter.v.availability' }],
            },
          ],
        },
      ),
    );

  it('disables values with no products unless they are already chosen', async () => {
    const html = await render('');
    expect(html).toContain('name="filter.v.option.fit" value="Relaxed">');
    expect(html).toContain('name="filter.v.option.fit" value="Slim" disabled>');
    expect(html).toContain('name="filter.v.option.fit" value="Long" checked>');
  });

  it('shows the filters named in the setting as chips, ignoring spaces around the names', async () => {
    const html = await render('Size, Fit');
    expect(html).toContain('<ul class="facets__values facets__values--chips" role="list">');
    expect(html).toContain('<span class="facets__chip">Relaxed</span>');
  });

  it('lists boolean filters as checkboxes', async () => {
    const html = await render('Size');
    expect(html).toContain('name="filter.v.availability" value="1">');
    expect(html).toContain('<span class="facets__label">In stock</span>');
    expect(html).not.toContain('facets__values--chips');
  });
});
