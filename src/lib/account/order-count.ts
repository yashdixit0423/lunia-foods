import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';

/**
 * The signed-in customer's own order count (same filter as /account/orders), or null when it
 * can't be loaded — callers then show no badge rather than a wrong number.
 */
export async function getMyOrderCount(
  supabase: SupabaseClient<Database> | null | undefined,
): Promise<number | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.rpc('my_order_count');
  if (error || typeof data !== 'number') return null;
  return data;
}
