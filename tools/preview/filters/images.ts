// Image objects and the image_url / image_tag filters. In the preview the photos are served from
// fixtures/images at /images/<file>; the query string records the requested size, as Shopify's CDN does,
// but the file is not resized.
import { Drop } from 'liquidjs';
import { htmlAttributes, splitArgs } from './args.ts';

export const IMAGE_ROUTE = '/images/';
const DEFAULT_SRCSET_WIDTHS = [352, 832, 1200, 1920, 2560, 3840];
const MAX_DIMENSION = 5760;

export class FocalPoint extends Drop {
  constructor(
    readonly x: number,
    readonly y: number,
  ) {
    super();
  }

  override valueOf(): string {
    return `${this.x}% ${this.y}%`;
  }

  static parse(value: string): FocalPoint {
    const match = /^(\d{1,3}(?:\.\d+)?)% (\d{1,3}(?:\.\d+)?)%$/.exec(value);
    if (!match?.[1] || !match[2]) throw new Error(`Focal point "${value}" should look like "50% 40%"`);
    const x = Number(match[1]);
    const y = Number(match[2]);
    if (x > 100 || y > 100) throw new Error(`Focal point "${value}" is outside the image`);
    return new FocalPoint(x, y);
  }
}

export interface ImageData {
  id: number;
  file: string;
  width: number;
  height: number;
  alt: string;
  focalPoint: FocalPoint;
}

export class ShopImage extends Drop {
  readonly id: number;
  readonly src: string;
  readonly width: number;
  readonly height: number;
  readonly aspect_ratio: number;
  readonly alt: string;
  readonly media_type = 'image';
  readonly presentation: { focal_point: FocalPoint };
  readonly file: string;

  constructor(data: ImageData) {
    super();
    this.id = data.id;
    this.file = data.file;
    this.src = `${IMAGE_ROUTE}${data.file}`;
    this.width = data.width;
    this.height = data.height;
    this.aspect_ratio = Math.round((data.width / data.height) * 1000) / 1000;
    this.alt = data.alt;
    this.presentation = { focal_point: data.focalPoint };
  }

  override valueOf(): string {
    return this.src;
  }
}

export class ImageUrl extends Drop {
  constructor(
    readonly image: ShopImage,
    readonly width: number,
    readonly height: number,
    readonly crop: string | undefined,
  ) {
    super();
  }

  get url(): string {
    const query = new URLSearchParams({ width: String(this.width), height: String(this.height) });
    if (this.crop) query.set('crop', this.crop);
    return `${this.image.src}?${query.toString()}`;
  }

  /** The same image at another width, keeping this URL's proportions. */
  atWidth(width: number): ImageUrl {
    return new ImageUrl(this.image, width, Math.round((width * this.height) / this.width), this.crop);
  }

  override valueOf(): string {
    return this.url;
  }
}

function dimension(value: unknown, name: string): number | undefined {
  if (value === undefined || value === null) return undefined;
  const number = typeof value === 'string' ? Number(value) : value;
  if (typeof number !== 'number' || !Number.isInteger(number) || number < 1 || number > MAX_DIMENSION) {
    throw new RangeError(
      `image_url ${name} must be a whole number from 1 to ${MAX_DIMENSION}, got ${JSON.stringify(value)}`,
    );
  }
  return number;
}

export function imageUrl(input: unknown, ...args: unknown[]): ImageUrl {
  if (!(input instanceof ShopImage)) {
    throw new TypeError(`image_url expects an image object, got ${JSON.stringify(input)}`);
  }
  const { named } = splitArgs(args);
  const width = dimension(named.get('width'), 'width');
  const height = dimension(named.get('height'), 'height');
  const crop = named.get('crop');
  if (width === undefined && height === undefined) throw new Error('image_url needs a width or a height');
  if (crop !== undefined && typeof crop !== 'string') throw new TypeError('image_url crop must be a string');

  const cropMode = typeof crop === 'string' ? crop : undefined;
  if (width !== undefined && height !== undefined && cropMode) {
    // A cropped box keeps its own proportions; Shopify never upscales, so it shrinks to fit the original.
    const scale = Math.min(1, input.width / width, input.height / height);
    return new ImageUrl(input, Math.round(width * scale), Math.round(height * scale), cropMode);
  }
  // Without a crop the image keeps its proportions and fits inside the requested width and height.
  const scale = Math.min(1, (width ?? Infinity) / input.width, (height ?? Infinity) / input.height);
  return new ImageUrl(input, Math.round(input.width * scale), Math.round(input.height * scale), cropMode);
}

function parseWidths(value: unknown): number[] {
  if (typeof value !== 'string' && typeof value !== 'number') {
    throw new TypeError(`image_tag widths must be a comma-separated list, got ${JSON.stringify(value)}`);
  }
  return String(value)
    .split(',')
    .map((part) => {
      const width = Number(part.trim());
      if (!Number.isInteger(width) || width < 1) throw new RangeError(`image_tag widths has a bad width "${part}"`);
      return width;
    });
}

const OWN_ARGUMENTS = new Set(['widths', 'alt', 'width', 'height', 'srcset', 'preload', 'sizes', 'loading', 'class']);

export function imageTag(input: unknown, ...args: unknown[]): string {
  if (!(input instanceof ImageUrl)) {
    throw new TypeError('image_tag expects the output of image_url, e.g. image | image_url: width: 800 | image_tag');
  }
  const { named } = splitArgs(args);
  const widths = named.has('widths') ? parseWidths(named.get('widths')) : DEFAULT_SRCSET_WIDTHS;
  const candidates = [...new Set(widths.filter((width) => width <= input.width))].sort((a, b) => a - b);
  const srcset =
    named.has('srcset') && named.get('srcset') === null
      ? undefined
      : candidates.map((width) => `${input.atWidth(width).url} ${width}w`).join(', ') || undefined;
  const alt = named.has('alt') ? named.get('alt') : input.image.alt;
  const extra = [...named.entries()].filter(([name]) => !OWN_ARGUMENTS.has(name));

  return `<img${htmlAttributes([
    ['src', input.url],
    ['alt', alt ?? ''],
    ['srcset', srcset],
    ['width', named.get('width') ?? input.width],
    ['height', named.get('height') ?? input.height],
    ['loading', named.get('loading')],
    ['sizes', named.get('sizes')],
    ['class', named.get('class')],
    ...extra,
  ])}>`;
}
