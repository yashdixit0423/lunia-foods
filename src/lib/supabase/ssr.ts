import { createServerClient, parseCookieHeader, type CookieOptions } from '@supabase/ssr';
import type { AstroCookies } from 'astro';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';
import { getPublicSupabaseConfig } from './config';

/**
 * Per-request Supabase client bound to the user's auth cookies (anon key + user JWT).
 * Everything it does is subject to RLS as that user.
 */
export function createRequestClient(
  request: Request,
  cookies: AstroCookies,
): SupabaseClient<Database> | null {
  const config = getPublicSupabaseConfig();
  if (!config) return null;
  return createServerClient<Database>(config.url, config.anonKey, {
    cookies: {
      getAll() {
        return parseCookieHeader(request.headers.get('cookie') ?? '').map((c) => ({
          name: c.name,
          value: c.value ?? '',
        }));
      },
      setAll(list: { name: string; value: string; options: CookieOptions }[]) {
        for (const { name, value, options } of list) {
          cookies.set(name, value, {
            ...options,
            path: options.path ?? '/',
            httpOnly: true,
            sameSite: 'lax',
            secure: new URL(request.url).protocol === 'https:',
          } as Parameters<AstroCookies['set']>[2]);
        }
      },
    },
  });
}
