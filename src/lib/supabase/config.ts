import { PUBLIC_SUPABASE_ANON_KEY, PUBLIC_SUPABASE_URL } from 'astro:env/client';

export interface PublicSupabaseConfig {
  url: string;
  anonKey: string;
}

/** Returns the public Supabase config, or null when .env has not been filled in yet. */
export function getPublicSupabaseConfig(): PublicSupabaseConfig | null {
  if (!PUBLIC_SUPABASE_URL || !PUBLIC_SUPABASE_ANON_KEY) return null;
  return { url: PUBLIC_SUPABASE_URL, anonKey: PUBLIC_SUPABASE_ANON_KEY };
}

export function isSupabaseConfigured(): boolean {
  return getPublicSupabaseConfig() !== null;
}
