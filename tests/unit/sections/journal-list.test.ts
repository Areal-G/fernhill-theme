import { describe, expect, it } from 'vitest';
import { homeSection } from '../support/home.ts';
import { renderSection, type SectionInput } from '../support/sections.ts';
import { renderInTheme, squish } from '../support/theme.ts';

const list = async (input: SectionInput) => squish(await renderSection('journal-list', input));
const card = async (extra = '') =>
  squish(await renderInTheme(`{% render 'article-card', article: blogs['journal'].articles.first${extra} %}`));

describe('article card', () => {
  it('shows the photo, topic, linked title and reading time', async () => {
    const html = await card();
    expect(html).toMatch(
      /^<div class="article-card"><div class="article-card__media media"><img src="\/images\/board\.jpg[^>]*alt=""/,
    );
    expect(html).toContain('sizes="(min-width: 990px) 33vw, 100vw"');
    expect(html).toContain('loading="lazy"');
    expect(html).toContain(
      '<p class="article-card__topic">Care guide</p><h3 class="article-card__title"><a href="/blogs/journal/keep-a-carbon-steel-knife-sharp" class="article-card__link card-link">How to keep a carbon steel knife sharp for years</a></h3><p class="article-card__meta">6 min read</p></div>',
    );
  });

  it('takes a heading level, sizes and eager loading', async () => {
    const html = await card(", heading_tag: 'h2', sizes: '50vw', loading: 'eager'");
    expect(html).toContain('<h2 class="article-card__title">');
    expect(html).toContain('sizes="50vw"');
    expect(html).toContain('loading="eager"');
  });

  it('leaves out the reading time when the article has none', async () => {
    const html = squish(
      await renderInTheme(
        "{% render 'article-card', article: story %}",
        {},
        {
          story: { title: 'Notes', url: '/blogs/journal/notes', tags: [], metafields: {} },
        },
      ),
    );
    expect(html).not.toContain('article-card__meta');
    expect(html).not.toContain('article-card__topic');
    expect(html).toContain('<a href="/blogs/journal/notes" class="article-card__link card-link">Notes</a>');
  });
});

describe('journal list on the home page', () => {
  it('links the heading row to the blog', async () => {
    const html = await homeSection('journal');
    expect(html).toContain(
      '<h2 id="JournalList-template--index__journal" class="heading heading--md">From the journal</h2>',
    );
    expect(html).toContain('<a href="/blogs/journal" class="link">All stories</a>');
  });

  it('shows the three latest stories in order', async () => {
    const html = await homeSection('journal');
    const titles = [...html.matchAll(/class="article-card__link card-link">([^<]+)</g)].map((match) => match[1]);
    expect(titles).toEqual([
      'How to keep a carbon steel knife sharp for years',
      'Choosing a chef jacket you can work a double in',
      'Brewing for a full service without losing the flavour',
    ]);
    expect(html).toContain('<p class="article-card__topic">Fit guide</p>');
    expect(html).toContain('<p class="article-card__meta">5 min read</p>');
  });
});

describe('journal list settings', () => {
  it('limits the number of stories', async () => {
    const html = await list({ settings: { blog: 'journal', articles_to_show: 2 } });
    expect(html.match(/class="article-card"/g)).toHaveLength(2);
  });

  it('shows only the heading without a blog', async () => {
    const html = await list({});
    expect(html).toContain('From the journal</h2></div></div>');
    expect(html).not.toContain('class="link"');
  });

  it('hides the link when its label is empty', async () => {
    const html = await list({ settings: { blog: 'journal', link_label: '' } });
    expect(html).not.toContain('class="link"');
    expect(html.match(/class="article-card"/g)).toHaveLength(3);
  });
});
