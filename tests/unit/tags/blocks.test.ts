import { describe, expect, it } from 'vitest';
import { render, testEngine } from '../support/engine.ts';

describe('{% schema %} and {% doc %}', () => {
  it('print nothing, even with Liquid-looking content', async () => {
    await expect(render('a{% schema %}{"name": "{{ x }}"}{% endschema %}b')).resolves.toBe('ab');
    await expect(render('a{% doc %}@param {object} product{% enddoc %}b')).resolves.toBe('ab');
  });

  it('must be closed', async () => {
    await expect(render('{% schema %}{}')).rejects.toThrow('not closed with {% endschema %}');
  });
});

describe('{% style %}', () => {
  it('renders Liquid inside a data-shopify style element', async () => {
    await expect(render('{% style %}:root { --c: {{ c }}; }{% endstyle %}', { c: '#1f2a22' })).resolves.toBe(
      '<style data-shopify>:root { --c: #1f2a22; }</style>',
    );
  });

  it('must be closed', async () => {
    await expect(render('{% style %}a')).rejects.toThrow('not closed with {% endstyle %}');
  });
});

describe('{% javascript %} and {% stylesheet %}', () => {
  it('move their bodies to the page bundles once each', async () => {
    const engine = testEngine();
    const template = '{% javascript %}run();{% endjavascript %}{% stylesheet %}.a{}{% endstylesheet %}';
    await expect(render(template + template, {}, engine)).resolves.toBe('');
    expect(engine.bundles.scripts).toEqual(['run();']);
    expect(engine.bundles.styles).toEqual(['.a{}']);
  });
});
