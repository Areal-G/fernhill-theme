import { describe, expect, it } from 'vitest';
import { render } from '../support/engine.ts';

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
