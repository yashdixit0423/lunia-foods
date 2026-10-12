import { z } from '@/lib/validation/zod';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';
import { resolveImage } from '@/lib/catalog/images';

export const quoteRequestSchema = z.object({
  items: z.array(z.object({ variantId: z.uuid(), qty: z.number().int().min(1).max(999) })).max(50),
  coupon: z.string().trim().max(30).optional(),
  pincode: z.string().trim().max(10).optional(),
  state: z.string().trim().max(3).optional(),
  email: z.string().trim().max(254).optional(),
});
export type QuoteRequest = z.infer<typeof quoteRequestSchema>;

export type LineIssue =
  'unavailable' | 'out_of_stock' | 'insufficient_stock' | 'below_min_qty' | 'above_max_qty';

export interface QuoteLine {
  variant_id: string;
  product_id: string | null;
  product_name: string | null;
  product_slug: string | null;
  sku: string | null;
  variant_label: string | null;
  qty: number;
  unit_price_paise: number | null;
  mrp_paise: number | null;
  max_orderable: number;
  min_qty: number | null;
  line_subtotal_paise: number;
  line_discount_paise: number;
  line_total_paise: number;
  line_tax_paise: number;
  issue: LineIssue | null;
  // enriched by the API
  image?: string | null;
  siblings?: { id: string; label: string; price_paise: number }[];
}

export interface Quote {
  lines: QuoteLine[];
  subtotal_paise: number;
  discount_paise: number;
  shipping_paise: number;
  tax_paise: number;
  tax_breakdown:
    | { type: 'unsplit'; gst_paise: number }
    | { type: 'intra'; cgst_paise: number; sgst_paise: number }
    | { type: 'inter'; igst_paise: number };
  total_paise: number;
  coupon: { code: string; status: string; message: string; discount_paise?: number } | null;
  shipping: {
    status: string;
    message?: string;
    fee_paise?: number;
    free_above_paise?: number | null;
    cod_allowed?: boolean;
    zone?: string;
  };
  item_count: number;
  issue_count: number;
  can_checkout: boolean;
}

/** Server-priced quote, enriched with a thumbnail and switchable pack sizes per line. */
export async function getQuote(
  supabase: SupabaseClient<Database>,
  req: QuoteRequest,
): Promise<Quote | null> {
  const { data, error } = await supabase.rpc('quote_cart', {
    p_items: req.items,
    ...(req.coupon ? { p_coupon: req.coupon } : {}),
    ...(req.pincode ? { p_pincode: req.pincode } : {}),
    ...(req.state ? { p_state: req.state } : {}),
    ...(req.email ? { p_email: req.email } : {}),
  });
  if (error || !data) {
    console.error('[quote]', error?.message);
    return null;
  }
  const quote = data as unknown as Quote;
  const productIds = [
    ...new Set(quote.lines.map((l) => l.product_id).filter((x): x is string => Boolean(x))),
  ];
  if (productIds.length) {
    const [{ data: images }, { data: variants }] = await Promise.all([
      supabase
        .from('product_images')
        .select('product_id, path, alt, sort_order')
        .in('product_id', productIds)
        .order('sort_order'),
      supabase
        .from('product_variants')
        .select('id, product_id, label, price_paise, sort_order')
        .in('product_id', productIds)
        .eq('is_active', true)
        .order('sort_order'),
    ]);
    for (const line of quote.lines) {
      const img = images?.find((i) => i.product_id === line.product_id);
      line.image = img ? (resolveImage(img.path, img.alt)?.src ?? null) : null;
      line.siblings = (variants ?? [])
        .filter((v) => v.product_id === line.product_id)
        .map((v) => ({ id: v.id, label: v.label, price_paise: v.price_paise }));
    }
  }
  return quote;
}
