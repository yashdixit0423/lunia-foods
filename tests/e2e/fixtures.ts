import { existsSync } from 'node:fs';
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

export async function removeFixtures(db = adminClient()): Promise<void> {
  await db.from('products').delete().like('slug', 'e2e-%');
  await db.from('categories').delete().like('slug', 'e2e-%');
}

export async function createFixtures(db = adminClient()): Promise<void> {
  await removeFixtures(db);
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
