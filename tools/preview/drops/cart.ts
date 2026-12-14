// Cart and order drops. Totals are computed from the lines, so a fixture only lists products,
// options and quantities.
import type { ShopImage } from '../filters/images.ts';
import type { CartFixture, CustomerFixture } from '../fixtures/schema.ts';
import { findVariant, type Product, type Variant } from './product.ts';

export interface LineItem {
  id: number;
  key: string;
  index: number;
  quantity: number;
  title: string;
  product: Product;
  product_id: number;
  variant: Variant;
  variant_id: number;
  url: string;
  image: ShopImage | null;
  sku: string;
  vendor: string;
  options_with_values: { name: string; value: string }[];
  price: number;
  original_price: number;
  final_price: number;
  line_price: number;
  original_line_price: number;
  final_line_price: number;
  properties: Record<string, never>;
  line_level_discount_allocations: [];
  requires_shipping: true;
  url_to_remove: string;
}

export interface Cart {
  item_count: number;
  items: LineItem[];
  items_subtotal_price: number;
  original_total_price: number;
  total_price: number;
  total_discount: number;
  checkout_charge_amount: number;
  requires_shipping: boolean;
  note: string;
  attributes: Record<string, never>;
  currency: { iso_code: string };
  cart_level_discount_applications: [];
  discount_applications: [];
}

interface LineFixture {
  product: string;
  options: string[];
  quantity: number;
}

function buildLines(items: LineFixture[], products: Map<string, Product>): LineItem[] {
  return items.map((item, index) => {
    const product = products.get(item.product);
    if (!product) throw new Error(`No product "${item.product}"`);
    const variant = findVariant(product, item.options);
    const title = product.has_only_default_variant ? product.title : `${product.title} - ${variant.title}`;
    return {
      id: variant.id,
      key: `${variant.id}:fixture${index + 1}`,
      index: index + 1,
      quantity: item.quantity,
      title,
      product,
      product_id: product.id,
      variant,
      variant_id: variant.id,
      url: variant.url,
      image: variant.featured_image,
      sku: variant.sku,
      vendor: product.vendor,
      options_with_values: product.has_only_default_variant
        ? []
        : product.options.map((name, position) => ({ name, value: variant.options[position] ?? '' })),
      price: variant.price,
      original_price: variant.price,
      final_price: variant.price,
      line_price: variant.price * item.quantity,
      original_line_price: variant.price * item.quantity,
      final_line_price: variant.price * item.quantity,
      properties: {},
      line_level_discount_allocations: [],
      requires_shipping: true,
      url_to_remove: `/cart/change?line=${index + 1}&quantity=0`,
    };
  });
}

export function buildCart(fixture: CartFixture, products: Map<string, Product>, currency: string): Cart {
  const items = buildLines(fixture.items, products);
  const total = items.reduce((sum, item) => sum + item.final_line_price, 0);
  return {
    item_count: items.reduce((sum, item) => sum + item.quantity, 0),
    items,
    items_subtotal_price: total,
    original_total_price: total,
    total_price: total,
    total_discount: 0,
    checkout_charge_amount: total,
    requires_shipping: items.length > 0,
    note: fixture.note,
    attributes: {},
    currency: { iso_code: currency },
    cart_level_discount_applications: [],
    discount_applications: [],
  };
}

export interface Order {
  id: number;
  name: string;
  order_number: number;
  created_at: string;
  financial_status: string;
  financial_status_label: string;
  fulfillment_status: string;
  fulfillment_status_label: string;
  line_items: LineItem[];
  item_count: number;
  subtotal_price: number;
  total_price: number;
  customer_url: string;
  order_status_url: string;
}

const STATUS_LABELS: Record<string, string> = {
  paid: 'Paid',
  pending: 'Pending',
  refunded: 'Refunded',
  partially_refunded: 'Partially refunded',
  fulfilled: 'Fulfilled',
  unfulfilled: 'Unfulfilled',
  partial: 'Partially fulfilled',
};

export function buildOrders(fixture: CustomerFixture, products: Map<string, Product>): Order[] {
  return fixture.orders.map((order) => {
    const lines = buildLines(order.items, products);
    const total = lines.reduce((sum, line) => sum + line.final_line_price, 0);
    return {
      id: order.id,
      name: order.name,
      order_number: Number(order.name.replace(/\D/g, '')),
      created_at: order.created_at,
      financial_status: order.financial_status,
      financial_status_label: STATUS_LABELS[order.financial_status] ?? order.financial_status,
      fulfillment_status: order.fulfillment_status,
      fulfillment_status_label: STATUS_LABELS[order.fulfillment_status] ?? order.fulfillment_status,
      line_items: lines,
      item_count: lines.reduce((sum, line) => sum + line.quantity, 0),
      subtotal_price: total,
      total_price: total,
      customer_url: `/account/orders/${order.id}`,
      order_status_url: `/account/orders/${order.id}/status`,
    };
  });
}
