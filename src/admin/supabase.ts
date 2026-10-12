import { createBrowserClient } from '@supabase/ssr';
import type { SupabaseClient } from '@supabase/supabase-js';
import { PUBLIC_SUPABASE_ANON_KEY, PUBLIC_SUPABASE_URL } from 'astro:env/client';
import type { Database } from '@/types/database';

let client: SupabaseClient<Database> | null = null;

/** Browser client with the signed-in user's JWT. Everything is enforced by RLS / role checks in SQL. */
export function sb(): SupabaseClient<Database> {
  if (!PUBLIC_SUPABASE_URL || !PUBLIC_SUPABASE_ANON_KEY)
    throw new Error('Supabase is not configured.');
  client ??= createBrowserClient<Database>(PUBLIC_SUPABASE_URL, PUBLIC_SUPABASE_ANON_KEY);
  return client;
}

/** Turn a Supabase/Postgres error into a readable message. */
export function errorMessage(err: unknown): string {
  if (!err) return 'Something went wrong.';
  const e = err as { message?: string; hint?: string; code?: string };
  if (e.code === '42501' || e.message === 'forbidden')
    return 'You don’t have permission to do that.';
  if (e.message === 'product_has_orders')
    return 'This product appears in orders, so it can’t be deleted. Archive it instead.';
  if (e.message === 'variant_has_orders')
    return 'This pack size appears in orders. Deactivate it instead of deleting.';
  if (e.message?.includes('products_published_requires_verified'))
    return 'Tick “Data verified” before publishing.';
  if (e.message?.includes('variants_price_le_mrp'))
    return 'Selling price can’t be higher than MRP.';
  if (e.message?.includes('duplicate key'))
    return 'That value is already in use (slug, SKU or code must be unique).';
  return e.hint ?? e.message ?? 'Something went wrong.';
}
