// The shape of every fixture file. Fixtures are parsed with these schemas when the harness loads,
// so a typo in a new fixture fails with the file name and the field instead of rendering blanks.
import { z } from 'zod';

const handle = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'use a lowercase handle like "wool-scarf"');
const cents = z.number().int().nonnegative();
const imageFile = z.string().regex(/^[\w-]+\.jpg$/, 'a .jpg file name in fixtures/images');
const isoDate = z.iso.datetime({ offset: true });
const hexColour = z.string().regex(/^#[0-9a-f]{6}$/, 'a lowercase hex colour like "#9fb39c"');

export const imageRefSchema = z.strictObject({
  file: imageFile,
  alt: z.string(),
  focal_point: z.string().default('50% 50%'),
});

const metafieldsSchema = z.record(z.string(), z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])));

export const shopSchema = z.strictObject({
  name: z.string(),
  description: z.string(),
  url: z.url(),
  email: z.email(),
  currency: z.string().length(3),
  money_format: z.string(),
  money_with_currency_format: z.string(),
  locale: z.string(),
});

const linkSchema: z.ZodType<Link> = z.lazy(() =>
  z.strictObject({
    title: z.string(),
    url: z.string().startsWith('/'),
    links: z.array(linkSchema).default([]),
  }),
);
export interface Link {
  title: string;
  url: string;
  links: Link[];
}

export const menusSchema = z.record(handle, z.strictObject({ title: z.string(), links: z.array(linkSchema) }));

export const productSchema = z.strictObject({
  id: z.number().int().positive(),
  handle,
  title: z.string(),
  vendor: z.string(),
  type: z.string(),
  tags: z.array(z.string()).default([]),
  description: z.string(),
  created_at: isoDate,
  price: cents,
  compare_at_price: cents.nullable().default(null),
  options: z
    .array(
      z.strictObject({
        name: z.string(),
        values: z.array(z.strictObject({ name: z.string(), swatch: hexColour.optional() })).min(1),
      }),
    )
    .max(3)
    .default([]),
  /** Option combinations that are sold out, e.g. [{ "Size": "3XL" }] for every colour in 3XL. */
  sold_out: z.array(z.record(z.string(), z.string())).default([]),
  images: z.array(imageRefSchema).min(1),
  metafields: metafieldsSchema.default({}),
  template_suffix: z.string().nullable().default(null),
});

const filterValueSchema = z.strictObject({
  label: z.string(),
  value: z.string(),
  count: z.number().int().nonnegative(),
  swatch: hexColour.optional(),
});

export const collectionSchema = z.strictObject({
  id: z.number().int().positive(),
  handle,
  title: z.string(),
  description: z.string(),
  image: imageRefSchema.nullable().default(null),
  template_suffix: z.string().nullable().default(null),
  products: z.array(handle),
  /** Repeats the listed products up to this many, so counts and pagination match the boards. */
  fill_to: z.number().int().positive().optional(),
  default_sort_by: z.string().default('best-selling'),
  filters: z
    .array(
      z.discriminatedUnion('type', [
        z.strictObject({
          type: z.literal('list'),
          label: z.string(),
          param_name: z.string(),
          presentation: z.enum(['text', 'swatch']).default('text'),
          values: z.array(filterValueSchema).min(1),
        }),
        z.strictObject({
          type: z.literal('price_range'),
          label: z.string(),
          param_name: z.literal('filter.v.price'),
          range_max: cents,
        }),
      ]),
    )
    .default([]),
});

export const cartSchema = z.strictObject({
  note: z.string().default(''),
  items: z.array(
    z.strictObject({
      product: handle,
      /** Option values in option order, e.g. ["Washed grey", "One size"]; empty for a single-variant product. */
      options: z.array(z.string()).default([]),
      quantity: z.number().int().positive(),
    }),
  ),
});

export const allowanceSchema = z.strictObject({
  remaining_cents: cents,
  total_cents: cents,
  resets_on: z.iso.date(),
  per_item_limit: z.number().int().positive(),
  collection: handle,
});

export const customerSchema = z.strictObject({
  id: z.number().int().positive(),
  first_name: z.string(),
  last_name: z.string(),
  email: z.email(),
  tags: z.array(z.string()),
  orders: z
    .array(
      z.strictObject({
        id: z.number().int().positive(),
        name: z.string(),
        created_at: isoDate,
        financial_status: z.enum(['paid', 'pending', 'refunded', 'partially_refunded']),
        fulfillment_status: z.enum(['fulfilled', 'unfulfilled', 'partial']),
        items: z.array(
          z.strictObject({ product: handle, options: z.array(z.string()).default([]), quantity: z.number().int() }),
        ),
      }),
    )
    .default([]),
  /** Data the Staff Store app keeps for this customer; only the harness app-block stubs read it. */
  app_allowance: allowanceSchema.nullable().default(null),
});

export const blogSchema = z.strictObject({
  id: z.number().int().positive(),
  handle,
  title: z.string(),
  articles: z.array(
    z.strictObject({
      id: z.number().int().positive(),
      handle,
      title: z.string(),
      author: z.string(),
      published_at: isoDate,
      image: imageRefSchema,
      excerpt: z.string(),
      content: z.string(),
      tags: z.array(z.string()).min(1),
      metafields: metafieldsSchema.default({}),
    }),
  ),
});

export const pageSchema = z.strictObject({
  id: z.number().int().positive(),
  handle,
  title: z.string(),
  content: z.string(),
  template_suffix: z.string().nullable().default(null),
});

export type ShopFixture = z.infer<typeof shopSchema>;
export type MenusFixture = z.infer<typeof menusSchema>;
export type ProductFixture = z.infer<typeof productSchema>;
export type CollectionFixture = z.infer<typeof collectionSchema>;
export type CartFixture = z.infer<typeof cartSchema>;
export type CustomerFixture = z.infer<typeof customerSchema>;
export type AllowanceFixture = z.infer<typeof allowanceSchema>;
export type BlogFixture = z.infer<typeof blogSchema>;
export type PageFixture = z.infer<typeof pageSchema>;
export type ImageRef = z.infer<typeof imageRefSchema>;
