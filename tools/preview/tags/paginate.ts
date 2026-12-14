// {% paginate collection.products by 12 %}: slices the array for the current page (?page=N in the route)
// and exposes the `paginate` object with Shopify's fields and page links.
import type { Context, Emitter, Liquid, Parser, Template, TagToken, TopLevelToken } from 'liquidjs';
import { Tag, Value } from 'liquidjs';

export interface PageLink {
  title: string;
  url: string;
  is_link: boolean;
}

export interface Paginate {
  current_page: number;
  current_offset: number;
  items: number;
  page_size: number;
  pages: number;
  previous: PageLink | null;
  next: PageLink | null;
  parts: PageLink[];
}

export interface PaginationRequest {
  path: string;
  query: URLSearchParams;
}

const MAX_PAGE_SIZE = 250;
const DEFAULT_WINDOW = 3;

export function pageUrl(request: PaginationRequest, page: number): string {
  const query = new URLSearchParams(request.query);
  query.set('page', String(page));
  return `${request.path}?${query.toString()}`;
}

/** Page numbers to show: the first, the last and those near the current one; null marks a gap. */
export function pageNumbers(current: number, pages: number, windowSize: number): (number | null)[] {
  const shown: (number | null)[] = [];
  for (let page = 1; page <= pages; page += 1) {
    const near = Math.abs(page - current) < windowSize;
    if (page === 1 || page === pages || near) shown.push(page);
    else if (shown.at(-1) !== null) shown.push(null);
  }
  // A gap of exactly one page shows that page instead of an ellipsis.
  return shown.map((entry, index) => {
    if (entry !== null) return entry;
    const before = shown[index - 1];
    const after = shown[index + 1];
    return typeof before === 'number' && typeof after === 'number' && after - before === 2 ? before + 1 : null;
  });
}

export function paginate(
  total: number,
  pageSize: number,
  request: PaginationRequest,
  windowSize = DEFAULT_WINDOW,
): Paginate {
  if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > MAX_PAGE_SIZE) {
    throw new RangeError(`paginate: page size must be 1 to ${MAX_PAGE_SIZE}, got ${pageSize}`);
  }
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const requested = Number(request.query.get('page') ?? '1');
  const current = Number.isInteger(requested) && requested >= 1 ? Math.min(requested, pages) : 1;
  const link = (title: string, page: number): PageLink => ({ title, url: pageUrl(request, page), is_link: true });

  return {
    current_page: current,
    current_offset: (current - 1) * pageSize,
    items: total,
    page_size: pageSize,
    pages,
    previous: current > 1 ? link('« Previous', current - 1) : null,
    next: current < pages ? link('Next »', current + 1) : null,
    parts: pageNumbers(current, pages, windowSize).map((page) =>
      page === null
        ? { title: '…', url: '', is_link: false }
        : { title: String(page), url: pageUrl(request, page), is_link: page !== current },
    ),
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Copies the objects along `path` so the paginated array replaces the original only inside the tag. */
function withReplaced(root: unknown, path: string[], replacement: unknown[]): unknown {
  const [head, ...rest] = path;
  if (head === undefined) return replacement;
  if (!isRecord(root)) throw new Error(`paginate: cannot read "${head}"`);
  return Object.assign(Object.create(Object.getPrototypeOf(root) as object | null) as object, root, {
    [head]: withReplaced(root[head], rest, replacement),
  });
}

const ARGUMENTS = /^\s*([A-Za-z_][\w-]*(?:\.[A-Za-z_][\w-]*)*)\s+by\s+(\S+?)\s*(?:,\s*window_size:\s*(\d+)\s*)?$/;

export function paginateTag(request: PaginationRequest) {
  return class PaginateTag extends Tag {
    private readonly path: string[];
    private readonly array: Value;
    private readonly pageSize: Value;
    private readonly windowSize: number;
    private readonly templates: Template[] = [];

    constructor(token: TagToken, remainTokens: TopLevelToken[], liquid: Liquid, parser: Parser) {
      super(token, remainTokens, liquid);
      const match = ARGUMENTS.exec(token.args);
      if (!match?.[1] || !match[2]) throw new Error(`{% paginate ${token.args} %}: expected "array by size"`);
      this.path = match[1].split('.');
      this.array = new Value(match[1], liquid);
      this.pageSize = new Value(match[2], liquid);
      this.windowSize = match[3] ? Number(match[3]) : DEFAULT_WINDOW;

      let closed = false;
      parser
        .parseStream(remainTokens)
        .on('tag:endpaginate', function (this: { stop: () => void }) {
          closed = true;
          this.stop();
        })
        .on('template', (template: Template) => this.templates.push(template))
        .on('end', () => {
          if (!closed) throw new Error('{% paginate %} is not closed with {% endpaginate %}');
        })
        .start();
    }

    *render(ctx: Context, emitter: Emitter): Generator<unknown, void, unknown> {
      const items: unknown = yield this.array.value(ctx);
      if (!Array.isArray(items)) throw new TypeError(`paginate: ${this.path.join('.')} is not an array`);
      const pageSize = Number(yield this.pageSize.value(ctx));
      const state = paginate(items.length, pageSize, request, this.windowSize);
      const page = items.slice(state.current_offset, state.current_offset + pageSize);
      const [rootName, ...rest] = this.path;
      if (rootName === undefined) throw new Error('paginate: empty path');
      const root: unknown = yield ctx._get([rootName]);

      ctx.push({ paginate: state, [rootName]: rest.length === 0 ? page : withReplaced(root, rest, page) });
      try {
        yield this.liquid.renderer.renderTemplates(this.templates, ctx, emitter);
      } finally {
        ctx.pop();
      }
    }
  };
}
