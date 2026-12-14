import { describe, expect, it } from 'vitest';
import type { Route } from '../../../tools/preview/routes/types.ts';
import { renderSection } from '../support/sections.ts';
import { renderPage, squish } from '../support/theme.ts';

const blogRoute: Route = { name: 'blog', template: 'blog', path: '/blogs/journal', blog: 'journal' };
const articleRoute: Route = {
  name: 'article',
  template: 'article',
  path: '/blogs/journal/keep-a-carbon-steel-knife-sharp',
  article: 'journal/keep-a-carbon-steel-knife-sharp',
};

const blogSection = async (settings: Record<string, unknown>, route: Partial<Route> = {}) =>
  squish(await renderSection('main-blog', { settings }, { ...blogRoute, ...route }));
const articleSection = async (settings: Record<string, unknown>) =>
  squish(await renderSection('main-article', { settings }, articleRoute));

describe('blog page', () => {
  it('titles the page with the blog and its introduction', async () => {
    const html = squish(await renderPage(blogRoute));
    expect(html).toContain('<h1 class="heading heading--lg">Journal</h1>');
    expect(html).toContain(
      '<p class="main-blog__text text-muted">Care guides, fit notes and brewing tips from the cooks who test our kit.</p>',
    );
  });

  it('links every topic and marks the whole journal as current', async () => {
    const html = squish(await renderPage(blogRoute));
    expect(html).toContain('<nav class="main-blog__topics" aria-label="Topics">');
    expect(html).toContain('<a href="/blogs/journal" class="pill" aria-current="page">All</a>');
    expect(html).toContain('<a href="/blogs/journal/tagged/care-guide" class="pill">Care guide</a>');
    expect(html).toContain('<a href="/blogs/journal/tagged/fit-guide" class="pill">Fit guide</a>');
  });

  it('lists the stories as cards with h2 titles, loading the first row at once', async () => {
    const html = squish(await renderPage(blogRoute));
    expect(html.match(/<h2 class="article-card__title">/g)).toHaveLength(3);
    expect(html.match(/loading="eager"/g)).toHaveLength(3);
    expect(html).not.toContain('main-blog__pagination');
  });
});

describe('blog settings', () => {
  it('splits the stories into pages with links between them', async () => {
    const html = await blogSection({ articles_per_page: 2 });
    expect(html.match(/class="article-card"/g)).toHaveLength(2);
    expect(html).toContain('<nav class="main-blog__pagination" aria-label="Pages">');
    expect(html).toContain(
      '<li><span class="pill main-blog__page" aria-current="page"><span class="visually-hidden">Page</span>1</span></li>',
    );
    expect(html).toContain(
      '<li><a href="/blogs/journal?page=2" class="pill main-blog__page"><span class="visually-hidden">Page</span>2</a></li>',
    );
    expect(html).toContain('<a href="/blogs/journal?page=2" class="pill">Next</a>');
    expect(html).not.toContain('>Previous<');
  });

  it('shows the last page with a link back and loads its cards lazily', async () => {
    const html = await blogSection({ articles_per_page: 2 }, { query: { page: '2' } });
    expect(html.match(/class="article-card"/g)).toHaveLength(1);
    expect(html).toContain('Brewing for a full service without losing the flavour');
    expect(html).toContain('<a href="/blogs/journal?page=1" class="pill">Previous</a>');
    expect(html).not.toContain('loading="eager"');
  });

  it('can hide the topics and the introduction', async () => {
    const html = await blogSection({ show_tags: false });
    expect(html).not.toContain('main-blog__topics');
    expect(html).not.toContain('main-blog__text');
  });

  it('says so when the blog has no stories', async () => {
    const html = squish(
      await renderSection('main-blog', {}, blogRoute, {
        blog: { title: 'News', url: '/blogs/news', articles: [], all_tags: [] },
      }),
    );
    expect(html).toContain('<p class="main-blog__empty text-muted">No stories here yet.</p>');
    expect(html).not.toContain('main-blog__grid');
  });
});

describe('article page', () => {
  it('leads back to the journal and shows the topic, title and details', async () => {
    const html = squish(await renderPage(articleRoute));
    expect(html).toContain('<a href="/blogs/journal" class="main-article__back link">Back to Journal</a>');
    expect(html).toContain('<p class="eyebrow eyebrow--accent">Care guide</p>');
    expect(html).toContain('<h1 class="heading heading--lg">How to keep a carbon steel knife sharp for years</h1>');
    expect(html).toContain(
      '<p class="main-article__meta text-muted"><span>By Ines Duarte</span><time datetime="2026-11-28">November 28, 2026</time><span>6 min read</span></p>',
    );
  });

  it('shows the photo with its alt text and the story', async () => {
    const html = squish(await renderPage(articleRoute));
    expect(html).toMatch(
      /<div class="main-article__media media"><img src="\/images\/board\.jpg[^>]*alt="A chopping board with two carbon steel knives"[^>]*loading="eager"/,
    );
    expect(html).toContain('<div class="main-article__content rte"><p>Carbon steel takes a finer edge');
    expect(html).toContain('<h2>Once a week</h2>');
  });
});

describe('article settings', () => {
  it('hides the author, date and reading time one by one', async () => {
    const noAuthor = await articleSection({ show_author: false });
    expect(noAuthor).toContain('<p class="main-article__meta text-muted"><time');
    const noDate = await articleSection({ show_date: false });
    expect(noDate).not.toContain('<time');
    const none = await articleSection({ show_author: false, show_date: false, show_reading_time: false });
    expect(none).toContain('<p class="main-article__meta text-muted"></p>');
  });
});
