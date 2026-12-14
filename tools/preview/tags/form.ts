// {% form 'type', object, attribute: value %}: prints the <form> Shopify would, with the hidden fields,
// and exposes `form` inside. A route can preset a form's state (errors, a successful post) by type.
import type { Context, Emitter, Liquid, Parser, Template, TagToken, TopLevelToken } from 'liquidjs';
import { Drop, Hash, Tag, Value } from 'liquidjs';
import { htmlAttributes } from '../filters/args.ts';

export interface FormState {
  errors?: Record<string, string>;
  postedSuccessfully?: boolean;
  values?: Record<string, string>;
}

export class FormErrors extends Drop {
  readonly messages: Record<string, string>;
  readonly translated_fields: Record<string, string>;

  constructor(errors: Record<string, string>) {
    super();
    this.messages = errors;
    this.translated_fields = Object.fromEntries(
      Object.keys(errors).map((field) => [field, field.charAt(0).toUpperCase() + field.slice(1)]),
    );
  }

  *[Symbol.iterator](): Iterator<string> {
    yield* Object.keys(this.messages);
  }
}

interface FormType {
  action: (object: unknown) => string;
  needsObject?: boolean;
  enctype?: string;
}

function urlOf(object: unknown): string {
  if (typeof object === 'object' && object !== null && 'url' in object && typeof object.url === 'string') {
    return object.url;
  }
  throw new Error('This form needs an object with a url, such as the article');
}

const FORM_TYPES: Record<string, FormType> = {
  activate_customer_password: { action: () => '/account/activate' },
  cart: { action: () => '/cart' },
  contact: { action: () => '/contact' },
  create_customer: { action: () => '/account' },
  customer: { action: () => '/contact' },
  customer_address: { action: () => '/account/addresses' },
  customer_login: { action: () => '/account/login' },
  guest_login: { action: () => '/account/login' },
  localization: { action: () => '/localization' },
  new_comment: { action: (article) => `${urlOf(article)}/comments`, needsObject: true },
  product: { action: () => '/cart/add', needsObject: true, enctype: 'multipart/form-data' },
  recover_customer_password: { action: () => '/account/recover' },
  reset_customer_password: { action: () => '/account/reset' },
  storefront_password: { action: () => '/password' },
};

const ARGUMENTS = /^\s*(['"])(\w+)\1\s*(?:,\s*([A-Za-z_][\w.[\]'"-]*)\s*(?=,|$))?\s*(?:,\s*([\s\S]*))?$/;

export function formTag(states: Record<string, FormState>) {
  return class FormTag extends Tag {
    private readonly type: string;
    private readonly object: Value | undefined;
    private readonly attributes: Hash;
    private readonly templates: Template[] = [];

    constructor(token: TagToken, remainTokens: TopLevelToken[], liquid: Liquid, parser: Parser) {
      super(token, remainTokens, liquid);
      const match = ARGUMENTS.exec(token.args);
      if (!match?.[2]) throw new Error(`{% form ${token.args} %}: the first argument is the form type in quotes`);
      const type = FORM_TYPES[match[2]];
      if (!type) throw new Error(`{% form '${match[2]}' %} is not a Shopify form type`);
      if (type.needsObject && !match[3]) throw new Error(`{% form '${match[2]}' %} needs an object after the type`);
      this.type = match[2];
      this.object = match[3] ? new Value(match[3], liquid) : undefined;
      this.attributes = new Hash(match[4] ?? '');

      let closed = false;
      parser
        .parseStream(remainTokens)
        .on('tag:endform', function (this: { stop: () => void }) {
          closed = true;
          this.stop();
        })
        .on('template', (template: Template) => this.templates.push(template))
        .on('end', () => {
          if (!closed) throw new Error('{% form %} is not closed with {% endform %}');
        })
        .start();
    }

    *render(ctx: Context, emitter: Emitter): Generator<unknown, void, unknown> {
      const type = FORM_TYPES[this.type];
      if (!type) throw new Error(`Unknown form type ${this.type}`);
      const object: unknown = this.object ? yield this.object.value(ctx) : undefined;
      const attributes = (yield this.attributes.render(ctx)) as Record<string, unknown>;
      const { id, class: className, ...rest } = attributes;
      const state = states[this.type] ?? {};
      const action = type.action(object) + (typeof id === 'string' && this.type === 'customer' ? `#${id}` : '');

      emitter.write(
        `<form${htmlAttributes([
          ['method', 'post'],
          ['action', action],
          ['id', id],
          ['accept-charset', 'UTF-8'],
          ['class', className],
          ['enctype', type.enctype],
          ...Object.entries(rest),
        ])}>`,
      );
      emitter.write(`<input type="hidden" name="form_type" value="${this.type}">`);
      emitter.write('<input type="hidden" name="utf8" value="✓">');
      ctx.push({
        form: {
          ...state.values,
          id,
          errors: state.errors ? new FormErrors(state.errors) : null,
          'posted_successfully?': state.postedSuccessfully ?? false,
        },
      });
      try {
        yield this.liquid.renderer.renderTemplates(this.templates, ctx, emitter);
      } finally {
        ctx.pop();
      }
      emitter.write('</form>');
    }
  };
}
