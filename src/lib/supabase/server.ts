import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { SUPABASE_SERVICE_ROLE_KEY } from 'astro:env/server';
import type { Database } from '@/types/database';
import { getPublicSupabaseConfig } from './config';

/**
 * Service-role client. Bypasses RLS — server-side only (scripts, trusted
 * server routes). ESLint blocks importing the key anywhere else in src/.
 */
export function getServiceSupabase(): SupabaseClient<Database> {
  const config = getPublicSupabaseConfig();
  if (!config || !SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error('Service-role Supabase client is not configured.');
  }
  return createClient<Database>(config.url, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
