-- ════════════════════════════════════════════════════════════════════
--  DEV SEED — NOT LIVE
--  Local development data only (`supabase db reset`). Never run against production.
--  Prices, stock, GST and descriptions below are PLACEHOLDERS, not business data.
--  Every product is a draft with data_verified = false, so the public site does
--  not show any of them. Use CATALOG_PREVIEW=unverified on localhost to browse them.
-- ════════════════════════════════════════════════════════════════════

insert into public.product_brands (slug, name, description) values
  ('bhoramdev', 'Bhoramdev', 'Chakki fresh atta from Lunia Foods.'),
  ('lunia', 'Lunia', 'Lunia Foods own-label staples.');

insert into public.categories (slug, name, description, image_path, image_alt, sort_order, is_active) values
  ('atta-wheat-flour', 'Atta & Wheat Flour', 'Everyday chakki atta for rotis, parathas and more.',
     'local:bhoramdev-5kg-pack', 'A pack of Bhoramdev Chakki Fresh Atta', 1, true),
  ('rice-poha', 'Rice & Poha', null, 'local:lunia-poha-1kg-front', 'Lunia Poha pack artwork', 2, false),
  ('sooji', 'Sooji', null, 'local:lunia-sooji-500g-front', 'Lunia Sooji pack artwork', 3, false),
  ('maida', 'Maida', null, 'local:lunia-maida-500g-front', 'Lunia Maida pack artwork', 4, false),
  ('pulses', 'Pulses', null, null, null, 5, false),
  ('spices', 'Spices', null, null, null, 6, false);

-- Bhoramdev Chakki Fresh Atta — the launch product. DEV SEED placeholders throughout.
with p as (
  insert into public.products (slug, name, name_hi, brand_id, category_id, short_description, status, is_featured, data_verified, attributes)
  select 'bhoramdev-chakki-fresh-atta', 'Bhoramdev Chakki Fresh Atta', 'भोरमदेव चक्की फ्रेश आटा',
    b.id, c.id,
    'DEV SEED — NOT LIVE. Placeholder description; replace with confirmed product copy.',
    'draft', true, false, '{"dev_seed": true}'::jsonb
  from public.product_brands b, public.categories c
  where b.slug = 'bhoramdev' and c.slug = 'atta-wheat-flour'
  returning id
), v as (
  insert into public.product_variants (product_id, sku, label, pack_size, unit, price_paise, mrp_paise, gst_rate_bp, weight_grams, min_qty, max_qty, sort_order)
  select p.id, x.sku, x.label, x.size, 'kg', x.price, null, 0, x.grams, 1, x.maxq, x.sort
  from p, (values
    ('DEVSEED-BHD-ATTA-1KG', '1 kg', 1, 10000, 1000, 10, 1),
    ('DEVSEED-BHD-ATTA-5KG', '5 kg', 5, 50000, 5000, 6, 2)
  ) as x(sku, label, size, price, grams, maxq, sort)
  returning id, sku
)
insert into public.inventory (variant_id, on_hand, low_stock_threshold)
select v.id, case when v.sku like '%1KG' then 40 else 3 end, 5 from v;

insert into public.product_images (product_id, path, alt, width, height, sort_order)
select p.id, x.path, x.alt, x.w, x.h, x.sort
from public.products p, (values
  ('local:bhoramdev-5kg-pack', 'Bhoramdev Chakki Fresh Atta 5 kg pack, front', 940, 1200, 1),
  ('local:bhoramdev-5kg-facility', 'Bhoramdev Chakki Fresh Atta 5 kg pack at the packing facility', 899, 1479, 2)
) as x(path, alt, w, h, sort)
where p.slug = 'bhoramdev-chakki-fresh-atta';

-- Future range: drafts with artwork only. No variants, prices or stock until confirmed.
insert into public.products (slug, name, brand_id, category_id, short_description, status, data_verified, attributes)
select x.slug, x.name, b.id, c.id, 'DEV SEED — NOT LIVE. Launch status unconfirmed.', 'draft', false, '{"dev_seed": true}'::jsonb
from (values
  ('lunia-sooji', 'Lunia Sooji', 'sooji'),
  ('lunia-maida', 'Lunia Maida', 'maida'),
  ('lunia-poha', 'Lunia Poha', 'rice-poha')
) as x(slug, name, cat)
join public.categories c on c.slug = x.cat
cross join public.product_brands b
where b.slug = 'lunia';

insert into public.product_images (product_id, path, alt, sort_order)
select p.id, x.path, x.alt, 1
from public.products p
join (values
  ('lunia-sooji', 'local:lunia-sooji-500g-front', 'Lunia Sooji 500 g pack artwork'),
  ('lunia-maida', 'local:lunia-maida-500g-front', 'Lunia Maida 500 g pack artwork'),
  ('lunia-poha', 'local:lunia-poha-1kg-front', 'Lunia Poha 1 kg pack artwork')
) as x(slug, path, alt) on x.slug = p.slug;
