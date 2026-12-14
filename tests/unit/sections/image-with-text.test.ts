import { describe, expect, it } from 'vitest';
import { homeSection } from '../support/home.ts';
import { renderSection, type SectionInput } from '../support/sections.ts';
import { squish } from '../support/theme.ts';

const section = async (input: SectionInput) => squish(await renderSection('image-with-text', input));

describe('image with text on the home page', () => {
  it('puts the photo on the left of the story', async () => {
    const html = await homeSection('tested');
    expect(html).toContain('<div class="image-with-text image-with-text--image-left page-width">');
    expect(html).toMatch(
      /<div class="image-with-text__media media"><img src="\/images\/prep\.jpg[^>]*alt=""[^>]*loading="lazy"/,
    );
    expect(html).toContain('<p class="eyebrow eyebrow--accent">Tested on the line</p>');
    expect(html).toContain(
      '<h2 class="heading image-with-text__heading">Every jacket spends a month in a working kitchen before we sell it.</h2>',
    );
  });

  it('lists the three figures as terms with their captions', async () => {
    const html = await homeSection('tested');
    expect(html).toContain('<dl class="image-with-text__stats" style="--stat-count: 3">');
    const figures = [
      ...html.matchAll(
        /<dt class="image-with-text__stat-value">([^<]+)<\/dt><dd class="image-with-text__stat-label">([^<]+)<\/dd>/g,
      ),
    ];
    expect(figures.map((match) => [match[1], match[2]])).toEqual([
      ['240 g', 'Cotton twill, light enough for the pass'],
      ['60°C', 'Hot washes, colour stays put'],
      ['1 year', 'Free repairs on all workwear'],
    ]);
  });

  it('links the button to the testing story', async () => {
    expect(await homeSection('tested')).toContain(
      '<a href="/blogs/journal/choosing-a-chef-jacket" class="button button--light">Read how we test</a>',
    );
  });
});

describe('image with text settings', () => {
  it('can put the photo on the right', async () => {
    const html = await section({ settings: { image_position: 'right' } });
    expect(html).toContain('<div class="image-with-text image-with-text--image-right page-width">');
  });

  it('keeps an empty photo frame without a photo', async () => {
    const html = await section({});
    expect(html).toContain('<div class="image-with-text__media media"></div>');
  });

  it('counts the figures for the grid', async () => {
    const html = await section({
      blocks: [{ type: 'stat' }, { type: 'stat', settings: { value: '100', label: 'Washes' } }],
    });
    expect(html).toContain('style="--stat-count: 2"');
    expect(html).toContain('<dt class="image-with-text__stat-value">240 g</dt>');
    expect(html).toContain(
      '<dt class="image-with-text__stat-value">100</dt><dd class="image-with-text__stat-label">Washes</dd>',
    );
  });

  it('leaves out the figures, eyebrow, text and button when they are empty', async () => {
    const html = await section({ settings: { eyebrow: '', text: '' } });
    expect(html).not.toContain('<dl');
    expect(html).not.toContain('eyebrow');
    expect(html).not.toContain('image-with-text__text');
    expect(html).not.toContain('class="button');
  });
});
