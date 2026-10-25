-- 0009 pre-launch: real WhatsApp number, demo mode off; reference data (brands + categories).
-- No products, prices or stock here: production is migrations-only, and real products are entered
-- in admin. supabase/seed.sql (dev placeholders) is for local `supabase db reset` only.

-- WhatsApp: the business number (wa.me form 919424130839). demo=false → links open a real chat.
update public.site_settings
set value = value || jsonb_build_object('phone', '+91 94241 30839', 'demo', false),
    description = 'WhatsApp click-to-chat. Business number; demo mode off.'
where key = 'whatsapp';

-- Brands and categories (names from the packaging; only Atta is active at launch). Idempotent.
insert into public.product_brands (slug, name, description) values
  ('bhoramdev', 'Bhoramdev', 'Chakki fresh atta from Lunia Foods.'),
  ('lunia', 'Lunia', 'Lunia Foods own-label staples.')
on conflict (slug) do nothing;

insert into public.categories (slug, name, description, image_path, image_alt, sort_order, is_active) values
  ('atta-wheat-flour', 'Atta & Wheat Flour', 'Everyday chakki atta for rotis, parathas and more.',
     'local:bhoramdev-5kg-pack', 'A pack of Bhoramdev Chakki Fresh Atta', 1, true),
  ('rice-poha', 'Rice & Poha', null, 'local:lunia-poha-1kg-front', 'Lunia Poha pack artwork', 2, false),
  ('sooji', 'Sooji', null, 'local:lunia-sooji-500g-front', 'Lunia Sooji pack artwork', 3, false),
  ('maida', 'Maida', null, 'local:lunia-maida-500g-front', 'Lunia Maida pack artwork', 4, false),
  ('pulses', 'Pulses', null, null, null, 5, false),
  ('spices', 'Spices', null, null, null, 6, false)
on conflict (slug) do nothing;
