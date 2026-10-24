import { useQuery } from '@tanstack/react-query';
import { sb } from './supabase';

export interface OrderCounts {
  open: number;
  total: number;
}

/**
 * Staff/admin order counts for the "Orders [n]" badge, the Dashboard tile and the Orders page.
 * Key starts with 'orders', so every `invalidateQueries({ queryKey: ['orders'] })` after an order
 * change (OrderDetail) refreshes the badge at once. Refetches on focus and every 60 s while the
 * tab is visible. On error the data stays undefined → callers hide the badge (never a wrong number).
 */
/** Admin badge wording: "Orders, 9 open orders". */
export const OPEN_NOUN = ['open order', 'open orders'] as const;

export const ORDER_COUNTS_KEY = ['orders', 'counts'] as const;

export function useOrderCounts(enabled = true) {
  return useQuery({
    queryKey: ORDER_COUNTS_KEY,
    enabled,
    queryFn: async (): Promise<OrderCounts> => {
      const { data, error } = await sb().rpc('admin_order_counts');
      if (error) throw error;
      const d = data as Partial<OrderCounts> | null;
      if (typeof d?.open !== 'number' || typeof d.total !== 'number') throw new Error('bad counts');
      return { open: d.open, total: d.total };
    },
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
    staleTime: 15_000,
    retry: 1,
  });
}
