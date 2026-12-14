// {% section 'name' %}, {% sections 'group' %} and {% render %}, which also renders app blocks
// ({% render block %} for a block of type @app). The page renderer supplies the actual rendering.
import type { Context, Emitter, Liquid, Parser, TagToken, TopLevelToken } from 'liquidjs';
import { RenderTag, Tag } from 'liquidjs';

export interface SectionHost {
  renderStaticSection(type: string): Promise<string>;
  renderGroup(name: string): Promise<string>;
  /** Returns undefined when the value is not an app block, so {% render %} falls back to snippets. */
  renderAppBlock(block: unknown, ctx: Context): Promise<string> | undefined;
}

function quotedName(token: TagToken): string {
  const match = /^\s*(['"])([\w-]+)\1\s*$/.exec(token.args);
  if (!match?.[2]) throw new Error(`{% ${token.name} ${token.args} %}: expected one quoted name`);
  return match[2];
}

export function sectionTag(host: SectionHost) {
  return class SectionTag extends Tag {
    private readonly section: string;

    constructor(token: TagToken, remainTokens: TopLevelToken[], liquid: Liquid) {
      super(token, remainTokens, liquid);
      this.section = quotedName(token);
    }

    *render(_ctx: Context, emitter: Emitter): Generator<unknown, void, unknown> {
      emitter.write(String(yield host.renderStaticSection(this.section)));
    }
  };
}

export function sectionsTag(host: SectionHost) {
  return class SectionsTag extends Tag {
    private readonly group: string;

    constructor(token: TagToken, remainTokens: TopLevelToken[], liquid: Liquid) {
      super(token, remainTokens, liquid);
      this.group = quotedName(token);
    }

    *render(_ctx: Context, emitter: Emitter): Generator<unknown, void, unknown> {
      emitter.write(String(yield host.renderGroup(this.group)));
    }
  };
}

export function renderTag(host: SectionHost) {
  return class ShopifyRenderTag extends Tag {
    private readonly snippet: RenderTag | undefined;
    private readonly variable: string | undefined;

    constructor(token: TagToken, remainTokens: TopLevelToken[], liquid: Liquid, parser: Parser) {
      super(token, remainTokens, liquid);
      const bare = /^\s*([A-Za-z_]\w*)\s*$/.exec(token.args);
      if (bare?.[1]) {
        this.variable = bare[1];
        this.snippet = undefined;
      } else {
        this.variable = undefined;
        this.snippet = new RenderTag(token, remainTokens, liquid, parser);
      }
    }

    *render(ctx: Context, emitter: Emitter): Generator<unknown, void, unknown> {
      if (this.snippet) {
        yield this.snippet.render(ctx, emitter);
        return;
      }
      const name = this.variable ?? '';
      const value: unknown = yield ctx._get([name]);
      const html = host.renderAppBlock(value, ctx);
      if (html === undefined) throw new Error(`{% render ${name} %}: ${name} is not an app block`);
      emitter.write(String(yield html));
    }
  };
}
