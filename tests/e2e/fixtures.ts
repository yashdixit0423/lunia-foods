import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../../src/types/database';

/** Service-role client for test fixtures. Refuses anything but a local Supabase. */
export function adminClient(): SupabaseClient<Database> {
  // Highest precedence first: loadEnvFile never overrides an already-set variable.
  for (const f of ['.env.local', '.env']) if (existsSync(f)) process.loadEnvFile(f);
  const url = process.env.PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key)
    throw new Error(
      'E2E fixtures need PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (.env.local)',
    );
  if (!/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?/.test(url)) {
    throw new Error('Refusing to write E2E fixtures to a non-local Supabase project.');
  }
  return createClient<Database>(url, key, { auth: { persistSession: false } });
}

export const FIX = {
  category: { slug: 'e2e-test-flour', name: 'E2E Test Flour' },
  product: { slug: 'e2e-test-atta', name: 'E2E Test Atta' },
  second: { slug: 'e2e-second-atta', name: 'E2E Second Atta' },
  skuIn: 'E2E-ATTA-1KG',
  skuOut: 'E2E-ATTA-5KG',
  skuSecond: 'E2E-SECOND-2KG',
} as const;

export const E2E_ZONE = 'E2E zone';
export const E2E_COUPON = 'E2E10';
export const E2E_EMAIL_DOMAIN = 'e2e.example.com';

export async function removeFixtures(db = adminClient()): Promise<void> {
  await db.from('orders').delete().like('email', `%@${E2E_EMAIL_DOMAIN}`);
  // Description images uploaded by E2E products (storage isn't cascaded by the row delete).
  const { data: e2eProducts } = await db.from('products').select('id').like('slug', 'e2e-%');
  for (const { id } of e2eProducts ?? []) {
    const folder = `products/${id}/description`;
    const { data: files } = await db.storage.from('product-images').list(folder, { limit: 200 });
    const paths = (files ?? []).filter((f) => f.id).map((f) => `${folder}/${f.name}`);
    if (paths.length) await db.storage.from('product-images').remove(paths);
  }
  await db.from('products').delete().like('slug', 'e2e-%');
  await db.from('categories').delete().like('slug', 'e2e-%');
  await db.from('shipping_zones').delete().eq('name', E2E_ZONE);
  await db.from('coupons').delete().eq('code', E2E_COUPON);
  await db.from('coupons').delete().like('code', 'E2EADM%');
  await db.from('reviews').delete().like('author_name', 'E2E %');
  // Restore checkout settings changed for the run.
  const { data } = await db.from('site_settings').select('value').eq('key', 'checkout').single();
  const value = (data?.value ?? {}) as Record<string, unknown>;
  if ('e2e_previous_cod' in value) {
    const { e2e_previous_cod, ...rest } = value;
    await db
      .from('site_settings')
      .update({
        value: {
          ...(rest as Record<string, string | number | boolean>),
          cod_enabled: Boolean(e2e_previous_cod),
        },
      })
      .eq('key', 'checkout');
  }
}

export async function createFixtures(db = adminClient()): Promise<void> {
  await removeFixtures(db);
  // Every test hits /track-order from 127.0.0.1; back-to-back runs would otherwise trip the
  // real 10-per-10-minutes lookup limit. Local test DB only.
  await db.from('order_lookup_attempts').delete().gte('created_at', '1970-01-01');
  const { data: cat, error: catErr } = await db
    .from('categories')
    .insert({ slug: FIX.category.slug, name: FIX.category.name, is_active: true, sort_order: 99 })
    .select('id')
    .single();
  if (catErr) throw catErr;

  const { data: products, error: pErr } = await db
    .from('products')
    .insert([
      {
        slug: FIX.product.slug,
        name: FIX.product.name,
        category_id: cat.id,
        status: 'published',
        data_verified: true,
        short_description: 'Automated test product.',
        description: 'Fixture description for automated tests.',
        ingredients: 'Test wheat',
      },
      {
        slug: FIX.second.slug,
        name: FIX.second.name,
        category_id: cat.id,
        status: 'published',
        data_verified: true,
        short_description: 'Second automated test product.',
      },
    ])
    .select('id, slug');
  if (pErr) throw pErr;
  const main = products.find((p) => p.slug === FIX.product.slug);
  const second = products.find((p) => p.slug === FIX.second.slug);
  if (!main || !second) throw new Error('fixture products missing');

  const { data: variants, error: vErr } = await db
    .from('product_variants')
    .insert([
      {
        product_id: main.id,
        sku: FIX.skuIn,
        label: '1 kg',
        price_paise: 12000,
        mrp_paise: 13000,
        max_qty: 5,
        sort_order: 1,
        gst_rate_bp: 500,
        hsn_code: '1101',
        weight_grams: 1000,
      },
      {
        product_id: main.id,
        sku: FIX.skuOut,
        label: '5 kg',
        price_paise: 55000,
        max_qty: 5,
        sort_order: 2,
        gst_rate_bp: 500,
        hsn_code: '1101',
        weight_grams: 5000,
      },
      {
        product_id: second.id,
        sku: FIX.skuSecond,
        label: '2 kg',
        price_paise: 30000,
        max_qty: 10,
        sort_order: 1,
        gst_rate_bp: 500,
        hsn_code: '1101',
        weight_grams: 2000,
      },
    ])
    .select('id, sku');
  if (vErr) throw vErr;
  const stock: Record<string, number> = { [FIX.skuIn]: 20, [FIX.skuOut]: 0, [FIX.skuSecond]: 8 };
  const { error: iErr } = await db.from('inventory').insert(
    variants.map((v) => ({
      variant_id: v.id,
      on_hand: stock[v.sku] ?? 0,
      low_stock_threshold: 3,
    })),
  );
  if (iErr) throw iErr;

  // Commerce fixtures: a delivery zone (PIN 49xxxx / Chhattisgarh) with COD, a coupon,
  // and COD switched on for the run (restored in removeFixtures).
  const { error: zErr } = await db.from('shipping_zones').insert({
    name: E2E_ZONE,
    state_codes: ['CG'],
    pincode_prefixes: ['49'],
    flat_fee_paise: 5000,
    free_above_paise: 100000,
    cod_allowed: true,
  });
  if (zErr) throw zErr;
  const { error: cErr } = await db
    .from('coupons')
    .insert({ code: E2E_COUPON, type: 'percent', value: 10, max_discount_paise: 5000 });
  if (cErr) throw cErr;
  const { data: chk } = await db
    .from('site_settings')
    .select('value')
    .eq('key', 'checkout')
    .single();
  const prev = (chk?.value ?? {}) as Record<string, unknown>;
  await db
    .from('site_settings')
    .update({
      value: {
        ...(prev as Record<string, string | number | boolean>),
        cod_enabled: true,
        e2e_previous_cod: Boolean(prev.cod_enabled),
      },
    })
    .eq('key', 'checkout');

  const { error: imgErr } = await db.from('product_images').insert([
    {
      product_id: main.id,
      path: 'local:bhoramdev-5kg-pack',
      alt: 'E2E test pack front',
      sort_order: 1,
    },
    {
      product_id: main.id,
      path: 'local:bhoramdev-5kg-facility',
      alt: 'E2E test pack in context',
      sort_order: 2,
    },
    {
      product_id: second.id,
      path: 'local:flour-bowl-crop',
      alt: 'E2E second product image',
      sort_order: 1,
    },
  ]);
  if (imgErr) throw imgErr;
}

// ── Test accounts (admin / staff / customer) ────────────────────────
export const USERS_FILE = 'test-results/.e2e-users.json';
export interface TestUsers {
  admin: { email: string; password: string };
  staff: { email: string; password: string };
  customer: { email: string; password: string };
}

export async function createUsers(db = adminClient()): Promise<TestUsers> {
  await removeUsers(db);
  const make = (role: string) => ({
    email: `e2e-${role}@${E2E_EMAIL_DOMAIN}`,
    password: randomBytes(18).toString('base64url'),
  });
  const users: TestUsers = {
    admin: make('admin'),
    staff: make('staff'),
    customer: make('customer'),
  };
  for (const [role, u] of Object.entries(users) as [
    keyof TestUsers,
    { email: string; password: string },
  ][]) {
    const { data, error } = await db.auth.admin.createUser({
      email: u.email,
      password: u.password,
      email_confirm: true,
    });
    if (error) throw error;
    if (role !== 'customer') {
      const { error: rErr } = await db.from('user_roles').insert({ user_id: data.user.id, role });
      if (rErr) throw rErr;
    }
  }
  mkdirSync('test-results', { recursive: true });
  writeFileSync(USERS_FILE, JSON.stringify(users), { mode: 0o600 });
  return users;
}

export function readUsers(): TestUsers {
  return JSON.parse(readFileSync(USERS_FILE, 'utf8')) as TestUsers;
}

export async function removeUsers(db = adminClient()): Promise<void> {
  const { data } = await db.auth.admin.listUsers({ perPage: 1000 });
  for (const u of data?.users ?? []) {
    if (u.email?.startsWith('e2e-') && u.email.endsWith(`@${E2E_EMAIL_DOMAIN}`))
      await db.auth.admin.deleteUser(u.id);
  }
}
