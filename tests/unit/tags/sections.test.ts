import { describe, expect, it } from 'vitest';
import { render, testEngine } from '../support/engine.ts';

describe('{% section %} and {% sections %}', () => {
  it('hand the name to the page renderer', async () => {
    await expect(render("{% section 'announcement-bar' %}|{% sections 'header-group' %}")).resolves.toBe(
      '[section announcement-bar]|[group header-group]',
    );
  });

  it('take one quoted name', async () => {
    await expect(render('{% sections header %}')).rejects.toThrow('expected one quoted name');
  });
});

describe('{% render %}', () => {
  it('renders snippets with arguments in an isolated scope', async () => {
    await expect(render("{% render 'hello', name: 'Ana', label: 'staff' %}", { label: 'outer' })).resolves.toBe(
      'Hello Ana (staff)\n',
    );
    await expect(render("{% render 'hello', name: 'Ana' %}", { label: 'outer' })).resolves.toBe('Hello Ana\n');
  });

  // Shopify's render gives a snippet only its arguments and the global objects. A snippet that
  // relied on a caller's variable would work in the preview and break in a real shop.
  it("keeps the caller's assigned, captured and loop variables out of the snippet", async () => {
    const engine = testEngine({ globals: { shop: { name: 'Fernhill' } } });
    const html = await render(
      "{% assign label = 'outer' %}{% capture size %}large{% endcapture %}{% for section in sections %}{% render 'scope-probe' %}{% endfor %}",
      { sections: [{ id: 'main' }] },
      engine,
    );
    expect(html.trim()).toBe('[label=|size=|first=|last=|section=|shop=Fernhill]');
  });

  // liquidjs reads size, first and last of the scope object itself, so an unset optional `size`
  // argument printed the number of variables in scope and a snippet's default never applied.
  it('leaves size, first and last unset when nothing passes them', async () => {
    const html = await render("{% render 'scope-probe', label: 'x' %}");
    expect(html.trim()).toBe('[label=x|size=|first=|last=|section=|shop=]');
    await expect(render("{% render 'scope-probe', size: 'large' %}")).resolves.toContain('|size=large|');
  });

  it("keeps the snippet's own variables out of the caller", async () => {
    await expect(render("{% render 'scope-probe' %}{{ probe_own }}|")).resolves.toMatch(/\]\n\|$/);
  });

  it('renders a snippet for each item with for/as', async () => {
    await expect(render("{% render 'hello' for names as name %}", { names: ['A', 'B'] })).resolves.toBe(
      'Hello A\nHello B\n',
    );
  });

  it('renders app blocks through the page renderer', async () => {
    await expect(render('{% render block %}', { block: { app: true } })).resolves.toBe('[app block]');
  });

  it('refuses to render a variable that is not an app block', async () => {
    await expect(render('{% render block %}', { block: { type: 'text' } })).rejects.toThrow('is not an app block');
  });
});
