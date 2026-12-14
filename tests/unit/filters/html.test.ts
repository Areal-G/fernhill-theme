import { describe, expect, it } from 'vitest';
import { handleize, linkTo, preloadTag, stylesheetTag } from '../../../tools/preview/filters/html.ts';
import { render } from '../support/engine.ts';

describe('asset_url', () => {
  it('points at the served assets folder', async () => {
    await expect(render("{{ 'mini.css' | asset_url }}")).resolves.toBe('/assets/mini.css');
  });

  it('throws for an asset that does not exist', async () => {
    await expect(render("{{ 'missing.css' | asset_url }}")).rejects.toThrow('assets/missing.css does not exist');
  });

  it('takes only a file name', async () => {
    await expect(render("{{ '../secret.txt' | asset_url }}")).rejects.toThrow('takes a file name');
  });
});

describe('stylesheet_tag', () => {
  it('prints a stylesheet link', () => {
    expect(stylesheetTag('/assets/base.css')).toBe(
      '<link href="/assets/base.css" rel="stylesheet" type="text/css" media="all">',
    );
  });
});

describe('preload_tag', () => {
  it('prints a preload link with the extra attributes', () => {
    expect(preloadTag('/fonts/a.woff2', ['as', 'font'], ['crossorigin', 'anonymous'])).toBe(
      '<link href="/fonts/a.woff2" rel="preload" as="font" crossorigin="anonymous">',
    );
  });

  it('requires as:', () => {
    expect(() => preloadTag('/fonts/a.woff2')).toThrow('preload_tag needs as:');
  });
});

describe('link_to', () => {
  it('prints a link and escapes the url', () => {
    expect(linkTo('Shop', '/collections/all?a=1&b=2', 'All')).toBe(
      '<a href="/collections/all?a=1&amp;b=2" title="All">Shop</a>',
    );
  });
});

describe('handleize', () => {
  it('turns titles into handles', () => {
    expect(handleize('Classic Chef Jacket')).toBe('classic-chef-jacket');
    expect(handleize("Cook's Café  & Bar!")).toBe('cooks-cafe-bar');
    expect(handleize(undefined)).toBe('');
  });
});

describe('unknown filters', () => {
  it('fail the render', async () => {
    await expect(render("{{ 'x' | img_url: '100x' }}")).rejects.toThrow(/undefined filter: img_url/);
  });
});
