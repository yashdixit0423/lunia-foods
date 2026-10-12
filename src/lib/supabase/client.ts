import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';
import { getPublicSupabaseConfig } from './config';

let browserClient: SupabaseClient<Database> | null = null;

/** Anon-key client, safe for the browser. All access is governed by RLS. */
export function getSupabase(): SupabaseClient<Database> {
  const config = getPublicSupabaseConfig();
  if (!config) {
    throw new Error(
      'Supabase is not configured: set PUBLIC_SUPABASE_URL and PUBLIC_SUPABASE_ANON_KEY.',
    );
  }
  browserClient ??= createClient<Database>(config.url, config.anonKey);
  return browserClient;
}
