// Small pieces shared by the drops: metafields and fixture images.
import { Drop } from 'liquidjs';
import { FocalPoint, ShopImage } from '../filters/images.ts';
import type { Size } from '../fixtures/jpeg-size.ts';
import type { ImageRef } from '../fixtures/schema.ts';

/** Prints as its value, like a Shopify metafield; `.value` and `.type` work too. */
export class Metafield extends Drop {
  readonly type: string;

  constructor(readonly value: string | number | boolean) {
    super();
    this.type =
      typeof value === 'number'
        ? Number.isInteger(value)
          ? 'number_integer'
          : 'number_decimal'
        : typeof value === 'boolean'
          ? 'boolean'
          : 'single_line_text_field';
  }

  override valueOf(): string | number | boolean {
    return this.value;
  }
}

export type Metafields = Record<string, Record<string, Metafield>>;

export function metafields(fixture: Record<string, Record<string, string | number | boolean>>): Metafields {
  return Object.fromEntries(
    Object.entries(fixture).map(([namespace, values]) => [
      namespace,
      Object.fromEntries(Object.entries(values).map(([key, value]) => [key, new Metafield(value)])),
    ]),
  );
}

export class ImageFactory {
  private nextId = 1;

  constructor(private readonly sizes: Map<string, Size>) {}

  create(ref: ImageRef): ShopImage {
    const size = this.sizes.get(ref.file);
    if (!size) throw new Error(`Image ${ref.file} is not in fixtures/images`);
    return new ShopImage({
      id: this.nextId++,
      file: ref.file,
      width: size.width,
      height: size.height,
      alt: ref.alt,
      focalPoint: FocalPoint.parse(ref.focal_point),
    });
  }
}

export interface RequestInfo {
  path: string;
  query: URLSearchParams;
}
