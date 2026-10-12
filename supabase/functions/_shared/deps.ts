import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2.117.3';

export interface FunctionEnv {
  supabaseUrl: string;
  serviceRoleKey: string;
  anonKey: string;
  razorpayKeyId: string;
  razorpayKeySecret: string;
  razorpayWebhookSecret: string;
  razorpayApiBase: string;
  orderTokenSecret: string;
}

export interface Deps {
  db: SupabaseClient;
  env: FunctionEnv;
  fetch: typeof fetch;
}

export function readEnv(
  get: (k: string) => string | undefined = (k) => Deno.env.get(k),
): FunctionEnv {
  return {
    supabaseUrl: get('SUPABASE_URL') ?? '',
    serviceRoleKey: get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
    anonKey: get('SUPABASE_ANON_KEY') ?? '',
    razorpayKeyId: get('RAZORPAY_KEY_ID') ?? '',
    razorpayKeySecret: get('RAZORPAY_KEY_SECRET') ?? '',
    razorpayWebhookSecret: get('RAZORPAY_WEBHOOK_SECRET') ?? '',
    razorpayApiBase: get('RAZORPAY_API_BASE') ?? 'https://api.razorpay.com',
    orderTokenSecret: get('ORDER_TOKEN_SECRET') ?? '',
  };
}

export function defaultDeps(env: FunctionEnv = readEnv()): Deps {
  return {
    env,
    db: createClient(env.supabaseUrl, env.serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    }),
    fetch: globalThis.fetch.bind(globalThis),
  };
}

export const paymentsConfigured = (env: FunctionEnv) =>
  Boolean(env.razorpayKeyId && env.razorpayKeySecret);
