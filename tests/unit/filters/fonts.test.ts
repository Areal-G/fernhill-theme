import { describe, expect, it } from 'vitest';
import { fontFace, fontFromHandle, fontModify, fontUrl } from '../../../tools/preview/filters/fonts.ts';
import { render } from '../support/engine.ts';

const fraunces = fontFromHandle('fraunces_n5');

describe('fontFromHandle', () => {
  it('reads family, style and weight from the handle', () => {
    expect(fraunces.family).toBe('Fraunces');
    expect(fraunces.fallback_families).toBe('serif');
    expect(fraunces.style).toBe('normal');
    expect(fraunces.weight).toBe(500);
    expect(fontFromHandle('inter_i7').style).toBe('italic');
  });

  it('rejects fonts the preview cannot serve', () => {
    expect(() => fontFromHandle('comic_sans_n4')).toThrow('not in the preview font catalog');
    expect(() => fontFromHandle('inter')).toThrow('not in the preview font catalog');
  });
});

describe('font_url', () => {
  it('points at the served font file', () => {
    expect(fontUrl(fraunces)).toBe('/fonts/fraunces/fraunces-latin-opsz-normal.woff2');
  });

  it('needs a font', () => {
    expect(() => fontUrl('fraunces_n5')).toThrow('expects a font setting');
  });
});

describe('font_face', () => {
  it('prints an @font-face rule', () => {
    expect(fontFace(fraunces, ['font_display', 'swap'])).toBe(
      '@font-face {\n  font-family: "Fraunces";\n  font-weight: 500;\n  font-style: normal;\n  font-display: swap;\n' +
        '  src: url("/fonts/fraunces/fraunces-latin-opsz-normal.woff2") format("woff2");\n}',
    );
  });

  it('prints nothing for a missing font', () => {
    expect(fontFace(null)).toBe('');
  });
});

describe('font_modify', () => {
  const inter = fontFromHandle('inter_n4');

  it('changes weight by value, keyword or step', () => {
    expect(fontModify(inter, 'weight', '600')?.weight).toBe(600);
    expect(fontModify(inter, 'weight', 'bold')?.weight).toBe(700);
    expect(fontModify(inter, 'weight', '+100')?.weight).toBe(500);
    expect(fontModify(inter, 'weight', 'lighter')?.weight).toBe(300);
    expect(fontModify(inter, 'weight', 'normal')?.handle).toBe('inter_n4');
  });

  it('returns nil past the weight range', () => {
    expect(fontModify(fontFromHandle('inter_n9'), 'weight', 'bolder')).toBeNull();
  });

  it('changes style', () => {
    expect(fontModify(inter, 'style', 'italic')?.handle).toBe('inter_i4');
  });

  it('rejects other properties and bad weights', () => {
    expect(() => fontModify(inter, 'size', '2')).toThrow('can change "style" or "weight"');
    expect(() => fontModify(inter, 'weight', '450')).toThrow('not a weight Shopify accepts');
  });

  it('chains in Liquid', async () => {
    await expect(render("{{ font | font_modify: 'weight', '700' | font_url }}", { font: inter })).resolves.toBe(
      '/fonts/inter/inter-latin-wght-normal.woff2',
    );
  });
});
