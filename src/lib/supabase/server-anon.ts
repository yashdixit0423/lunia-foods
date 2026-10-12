import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';
import { getPublicSupabaseConfig } from './config';

let client: SupabaseClient<Database> | null = null;

/**
 * Anon-key client for server-rendered public pages. No session: everything it
 * reads is what RLS allows the public to read.
 */
export function getAnonServerClient(): SupabaseClient<Database> | null {
  const config = getPublicSupabaseConfig();
  if (!config) return null;
  client ??= createClient<Database>(config.url, config.anonKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  return client;
}
