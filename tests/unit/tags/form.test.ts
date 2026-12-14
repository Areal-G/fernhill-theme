import { describe, expect, it } from 'vitest';
import { render, testEngine } from '../support/engine.ts';

const HIDDEN = '<input type="hidden" name="form_type" value="customer"><input type="hidden" name="utf8" value="✓">';

describe('{% form %}', () => {
  it('prints the newsletter form Shopify would, with the id as anchor', async () => {
    const html = await render("{% form 'customer', id: 'Newsletter', class: 'footer__form' %}<input>{% endform %}");
    expect(html).toBe(
      '<form method="post" action="/contact#Newsletter" id="Newsletter" accept-charset="UTF-8" class="footer__form">' +
        `${HIDDEN}<input></form>`,
    );
  });

  it('posts product forms to the cart with the product object', async () => {
    const html = await render("{% form 'product', product, data-type: 'add' %}{% endform %}", {
      product: { url: '/products/cap' },
    });
    expect(html).toContain('action="/cart/add"');
    expect(html).toContain('enctype="multipart/form-data"');
    expect(html).toContain('data-type="add"');
  });

  it('builds comment actions from the article url', async () => {
    const html = await render("{% form 'new_comment', article %}{% endform %}", {
      article: { url: '/blogs/journal/knife-care' },
    });
    expect(html).toContain('action="/blogs/journal/knife-care/comments"');
  });

  it('exposes form state set by the route', async () => {
    const engine = testEngine({
      forms: { customer: { errors: { email: 'is invalid' }, values: { email: 'cook@' } } },
    });
    const template =
      "{% form 'customer' %}{{ form.email }}|{% for field in form.errors %}{{ form.errors.translated_fields[field] }} {{ form.errors.messages[field] }}{% endfor %}|{{ form.posted_successfully? }}{% endform %}";
    const html = await render(template, {}, engine);
    expect(html).toContain('cook@|Email is invalid|false');
  });

  it('reports a posted form', async () => {
    const engine = testEngine({ forms: { customer: { postedSuccessfully: true } } });
    await expect(
      render("{% form 'customer' %}{% if form.posted_successfully? %}Thanks{% endif %}{% endform %}", {}, engine),
    ).resolves.toContain('Thanks');
  });

  it('rejects unknown types and missing objects', async () => {
    await expect(render("{% form 'newsletter' %}{% endform %}")).rejects.toThrow("'newsletter' %} is not a Shopify");
    await expect(render("{% form 'product' %}{% endform %}")).rejects.toThrow('needs an object');
    await expect(render('{% form customer %}{% endform %}')).rejects.toThrow('form type in quotes');
    await expect(render("{% form 'customer' %}")).rejects.toThrow('not closed with {% endform %}');
  });
});
