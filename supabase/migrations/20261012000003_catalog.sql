-- 0003 catalog: brands, categories, products, variants, images, inventory,
-- public availability view, catalogue search RPC, reviews.
-- Rule enforced in the database: a product can only be published once its data is verified.

-- Role of the current API request ('anon' | 'authenticated' | 'service_role'), from the verified JWT.
create or replace function public.request_role()
returns text
language sql
stable
set search_path = ''
as $$
  select coalesce(
    nullif(current_setting('request.jwt.claim.role', true), ''),
    nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role',
    'anon'
  );
$$;

-- Staff, admins and the service role may see unpublished catalogue data.
create or replace function public.can_preview_catalog()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.request_role() = 'service_role' or public.is_staff();
$$;
grant execute on function public.can_preview_catalog() to anon, authenticated;

-- ── Brands ──────────────────────────────────────────────────────────
create table public.product_brands (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  logo_path text,
  description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ── Categories ──────────────────────────────────────────────────────
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  parent_id uuid references public.categories (id) on delete set null,
  description text,
  image_path text,
  image_alt text,
  sort_order int not null default 0,
  is_active boolean not null default false,
  seo_title text,
  seo_description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (parent_id is null or parent_id <> id)
);
create index categories_parent_idx on public.categories (parent_id);

-- ── Products ────────────────────────────────────────────────────────
create type public.product_status as enum ('draft', 'published', 'archived');

create table public.products (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null check (char_length(name) between 1 and 160),
  name_hi text,
  brand_id uuid references public.product_brands (id) on delete set null,
  parent_brand text not null default 'Lunia Foods',
  category_id uuid references public.categories (id) on delete set null,
  short_description text,
  description text,
  ingredients text,
  storage_info text,
  attributes jsonb not null default '{}'::jsonb,
  seo_title text,
  seo_description text,
  status public.product_status not null default 'draft',
  is_featured boolean not null default false,
  data_verified boolean not null default false,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint products_published_requires_verified check (status <> 'published' or data_verified)
);
create index products_category_idx on public.products (category_id);
create index products_status_idx on public.products (status);
create index products_name_trgm_idx on public.products using gin (name extensions.gin_trgm_ops);

create or replace function public.products_set_published_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'published' and (tg_op = 'INSERT' or old.status is distinct from 'published') then
    new.published_at := coalesce(new.published_at, now());
  end if;
  return new;
end;
$$;
create trigger products_published_at before insert or update on public.products
  for each row execute function public.products_set_published_at();

-- ── Variants ────────────────────────────────────────────────────────
create table public.product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  sku text not null unique check (sku ~ '^[A-Z0-9][A-Z0-9-]{1,40}$'),
  barcode text,
  label text not null,
  pack_size numeric(10, 3) check (pack_size is null or pack_size > 0),
  unit text check (unit is null or unit in ('g', 'kg', 'ml', 'l', 'pcs')),
  price_paise bigint not null check (price_paise > 0),
  mrp_paise bigint check (mrp_paise is null or mrp_paise > 0),
  hsn_code text check (hsn_code is null or hsn_code ~ '^[0-9]{4,8}$'),
  gst_rate_bp int not null default 0 check (gst_rate_bp between 0 and 2800),
  weight_grams int check (weight_grams is null or weight_grams > 0),
  min_qty int not null default 1,
  max_qty int not null default 10,
  is_active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint variants_price_le_mrp check (mrp_paise is null or price_paise <= mrp_paise),
  constraint variants_qty_bounds check (min_qty >= 1 and max_qty >= min_qty)
);
create index variants_product_idx on public.product_variants (product_id);

-- ── Images ──────────────────────────────────────────────────────────
-- path: 'local:<slug>' for bundled responsive images, otherwise a storage path in `product-images`.
create table public.product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  variant_id uuid references public.product_variants (id) on delete set null,
  path text not null,
  alt text not null check (char_length(trim(alt)) > 0),
  width int check (width is null or width > 0),
  height int check (height is null or height > 0),
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index product_images_product_idx on public.product_images (product_id, sort_order);

-- ── Inventory (never publicly readable) ─────────────────────────────
create table public.inventory (
  id uuid primary key default gen_random_uuid(),
  variant_id uuid not null unique references public.product_variants (id) on delete cascade,
  on_hand int not null default 0 check (on_hand >= 0),
  reserved int not null default 0 check (reserved >= 0),
  low_stock_threshold int not null default 5 check (low_stock_threshold >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- updated_at triggers
create trigger product_brands_set_updated_at before update on public.product_brands for each row execute function public.set_updated_at();
create trigger categories_set_updated_at before update on public.categories for each row execute function public.set_updated_at();
create trigger products_set_updated_at before update on public.products for each row execute function public.set_updated_at();
create trigger product_variants_set_updated_at before update on public.product_variants for each row execute function public.set_updated_at();
create trigger product_images_set_updated_at before update on public.product_images for each row execute function public.set_updated_at();
create trigger inventory_set_updated_at before update on public.inventory for each row execute function public.set_updated_at();

-- ── RLS ─────────────────────────────────────────────────────────────
alter table public.product_brands enable row level security;
alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.product_variants enable row level security;
alter table public.product_images enable row level security;
alter table public.inventory enable row level security;

create policy "brands are public" on public.product_brands for select to anon, authenticated using (true);
create policy "active categories are public" on public.categories for select to anon, authenticated
  using (is_active or public.is_staff());
create policy "published products are public" on public.products for select to anon, authenticated
  using (status = 'published' or public.is_staff());
create policy "variants of published products are public" on public.product_variants for select to anon, authenticated
  using (
    public.is_staff()
    or (is_active and exists (select 1 from public.products p where p.id = product_id and p.status = 'published'))
  );
create policy "images of published products are public" on public.product_images for select to anon, authenticated
  using (
    public.is_staff()
    or exists (select 1 from public.products p where p.id = product_id and p.status = 'published')
  );
create policy "staff read inventory" on public.inventory for select to authenticated using (public.is_staff());

-- Admin writes on every catalogue table.
create policy "admins manage brands" on public.product_brands for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admins manage categories" on public.categories for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admins manage products" on public.products for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admins manage variants" on public.product_variants for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admins manage images" on public.product_images for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admins manage inventory" on public.inventory for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- ── Public availability (derived, never raw stock counts) ───────────
-- Runs with the owner's rights so it can read inventory; visibility is enforced in the WHERE clause.
create view public.variant_availability
with (security_barrier = true)
as
select
  v.id as variant_id,
  v.product_id,
  greatest(coalesce(i.on_hand, 0) - coalesce(i.reserved, 0), 0) > 0 as in_stock,
  greatest(coalesce(i.on_hand, 0) - coalesce(i.reserved, 0), 0) between 1 and coalesce(i.low_stock_threshold, 0) as low_stock,
  -- Capped at max_qty, so at most max_qty units of stock are ever revealed.
  least(v.max_qty, greatest(coalesce(i.on_hand, 0) - coalesce(i.reserved, 0), 0)) as max_orderable
from public.product_variants v
join public.products p on p.id = v.product_id
left join public.inventory i on i.variant_id = v.id
where (p.status = 'published' and v.is_active) or public.can_preview_catalog();

revoke all on public.variant_availability from anon, authenticated;
grant select on public.variant_availability to anon, authenticated;

-- ── Catalogue search ────────────────────────────────────────────────
create or replace function public.search_catalog(
  p_q text default null,
  p_category text default null,
  p_min_paise bigint default null,
  p_max_paise bigint default null,
  p_in_stock boolean default false,
  p_sort text default 'featured',
  p_limit int default 12,
  p_offset int default 0,
  p_include_unpublished boolean default false
)
returns table (
  id uuid,
  slug text,
  name text,
  name_hi text,
  brand_name text,
  category_slug text,
  category_name text,
  short_description text,
  min_price_paise bigint,
  max_price_paise bigint,
  mrp_paise_at_min bigint,
  in_stock boolean,
  variant_count int,
  data_verified boolean,
  status public.product_status,
  is_featured boolean,
  image_path text,
  image_alt text,
  created_at timestamptz,
  total_count bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  with params as (
    select
      nullif(trim(p_q), '') as q,
      -- escape LIKE wildcards in user input
      '%' || replace(replace(replace(coalesce(trim(p_q), ''), '\', '\\'), '%', '\%'), '_', '\_') || '%' as pattern,
      p_include_unpublished and public.can_preview_catalog() as preview,
      least(greatest(coalesce(p_limit, 12), 1), 48) as lim,
      greatest(coalesce(p_offset, 0), 0) as off
  ),
  variant_stats as (
    select
      v.product_id,
      min(v.price_paise) as min_price,
      max(v.price_paise) as max_price,
      (array_agg(v.mrp_paise order by v.price_paise))[1] as mrp_at_min,
      bool_or(greatest(coalesce(i.on_hand, 0) - coalesce(i.reserved, 0), 0) > 0) as any_in_stock,
      count(*)::int as n
    from public.product_variants v
    left join public.inventory i on i.variant_id = v.id
    where v.is_active
    group by v.product_id
  ),
  matched as (
    select
      p.id, p.slug, p.name, p.name_hi, b.name as brand_name, c.slug as category_slug, c.name as category_name,
      p.short_description, vs.min_price, vs.max_price, vs.mrp_at_min,
      coalesce(vs.any_in_stock, false) as in_stock, coalesce(vs.n, 0) as n,
      p.data_verified, p.status, p.is_featured, p.created_at,
      img.path as image_path, img.alt as image_alt
    from public.products p
    cross join params prm
    left join public.product_brands b on b.id = p.brand_id
    left join public.categories c on c.id = p.category_id
    left join variant_stats vs on vs.product_id = p.id
    left join lateral (
      select pi.path, pi.alt from public.product_images pi
      where pi.product_id = p.id order by pi.sort_order, pi.created_at limit 1
    ) img on true
    where (p.status = 'published' or (prm.preview and p.status = 'draft'))
      and (p_category is null or c.slug = p_category)
      and (prm.q is null
           or p.name ilike prm.pattern
           or p.name_hi ilike prm.pattern
           or b.name ilike prm.pattern
           or p.short_description ilike prm.pattern
           or c.name ilike prm.pattern)
      and (p_min_paise is null or vs.max_price >= p_min_paise)
      and (p_max_paise is null or vs.min_price <= p_max_paise)
      and (not coalesce(p_in_stock, false) or coalesce(vs.any_in_stock, false))
  )
  select
    m.id, m.slug, m.name, m.name_hi, m.brand_name, m.category_slug, m.category_name, m.short_description,
    m.min_price, m.max_price, m.mrp_at_min, m.in_stock, m.n, m.data_verified, m.status, m.is_featured,
    m.image_path, m.image_alt, m.created_at,
    count(*) over () as total_count
  from matched m
  order by
    case when p_sort = 'price_asc' then m.min_price end asc nulls last,
    case when p_sort = 'price_desc' then m.max_price end desc nulls last,
    case when p_sort = 'newest' then m.created_at end desc,
    m.is_featured desc,
    m.in_stock desc,
    m.name asc
  limit (select lim from params)
  offset (select off from params);
$$;

revoke all on function public.search_catalog(text, text, bigint, bigint, boolean, text, int, int, boolean) from public;
grant execute on function public.search_catalog(text, text, bigint, bigint, boolean, text, int, int, boolean) to anon, authenticated, service_role;

-- Category list with live product counts (published only, or drafts too for preview).
create or replace function public.category_cards(p_include_unpublished boolean default false)
returns table (
  id uuid, slug text, name text, description text, image_path text, image_alt text,
  sort_order int, is_active boolean, product_count bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id, c.slug, c.name, c.description, c.image_path, c.image_alt, c.sort_order, c.is_active,
    count(p.id) filter (
      where p.status = 'published'
         or (p_include_unpublished and public.can_preview_catalog() and p.status = 'draft')
    ) as product_count
  from public.categories c
  left join public.products p on p.category_id = c.id
  where c.parent_id is null
  group by c.id
  order by c.sort_order, c.name;
$$;
grant execute on function public.category_cards(boolean) to anon, authenticated, service_role;

-- ── Reviews (only approved, genuine reviews are ever shown) ────────
create type public.review_status as enum ('pending', 'approved', 'rejected');

create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  user_id uuid references auth.users (id) on delete set null,
  order_id uuid,
  author_name text not null check (char_length(author_name) between 1 and 80),
  rating int not null check (rating between 1 and 5),
  title text check (title is null or char_length(title) <= 120),
  body text not null check (char_length(body) between 10 and 4000),
  status public.review_status not null default 'pending',
  is_verified_purchase boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index reviews_product_idx on public.reviews (product_id, status);
create trigger reviews_set_updated_at before update on public.reviews for each row execute function public.set_updated_at();

alter table public.reviews enable row level security;
create policy "approved reviews of published products are public" on public.reviews for select to anon, authenticated
  using (
    public.is_staff()
    or (status = 'approved' and exists (select 1 from public.products p where p.id = product_id and p.status = 'published'))
  );
create policy "admins moderate reviews" on public.reviews for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
-- No customer insert policy yet: only admins can write (RLS). Verified-purchase submissions come later.
