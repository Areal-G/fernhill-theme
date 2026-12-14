// Block tags whose body Shopify handles outside the page: {% schema %}, {% doc %}, {% style %},
// {% javascript %} and {% stylesheet %}.
import type { Context, Emitter, Liquid, Parser, Template, TagToken, TopLevelToken } from 'liquidjs';
import { Tag, TypeGuards } from 'liquidjs';

/** Collects {% javascript %} and {% stylesheet %} bodies; Shopify serves them as one bundle per page. */
export class Bundles {
  readonly scripts: string[] = [];
  readonly styles: string[] = [];

  add(kind: 'scripts' | 'styles', body: string): void {
    if (!this[kind].includes(body)) this[kind].push(body);
  }
}

function rawBody(token: TagToken, remainTokens: TopLevelToken[]): string {
  const end = `end${token.name}`;
  let body = '';
  for (;;) {
    const next = remainTokens.shift();
    if (next === undefined) throw new Error(`{% ${token.name} %} is not closed with {% ${end} %}`);
    if (TypeGuards.isTagToken(next) && next.name === end) return body;
    body += next.getText();
  }
}

/** {% schema %} and {% doc %}: kept out of the output; the section renderer reads the schema from the file. */
export class SilentRawTag extends Tag {
  constructor(token: TagToken, remainTokens: TopLevelToken[], liquid: Liquid) {
    super(token, remainTokens, liquid);
    rawBody(token, remainTokens);
  }

  render(): void {
    // The body never reaches the page.
  }
}

/** {% style %}: renders its Liquid body inside <style data-shopify>, so settings can feed CSS. */
export class StyleTag extends Tag {
  private readonly templates: Template[] = [];

  constructor(token: TagToken, remainTokens: TopLevelToken[], liquid: Liquid, parser: Parser) {
    super(token, remainTokens, liquid);
    let closed = false;
    parser
      .parseStream(remainTokens)
      .on('tag:endstyle', function (this: { stop: () => void }) {
        closed = true;
        this.stop();
      })
      .on('template', (template: Template) => this.templates.push(template))
      .on('end', () => {
        if (!closed) throw new Error('{% style %} is not closed with {% endstyle %}');
      })
      .start();
  }

  *render(ctx: Context, emitter: Emitter): Generator<unknown, void, unknown> {
    emitter.write('<style data-shopify>');
    yield this.liquid.renderer.renderTemplates(this.templates, ctx, emitter);
    emitter.write('</style>');
  }
}

export function bundleTag(kind: 'scripts' | 'styles', bundles: Bundles) {
  return class BundleTag extends Tag {
    private readonly body: string;

    constructor(token: TagToken, remainTokens: TopLevelToken[], liquid: Liquid) {
      super(token, remainTokens, liquid);
      this.body = rawBody(token, remainTokens);
    }

    render(): void {
      bundles.add(kind, this.body);
    }
  };
}
