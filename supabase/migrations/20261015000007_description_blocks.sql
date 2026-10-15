-- 0007 description blocks: product descriptions built from ordered text and image blocks.
--
-- Shape (mirrors src/lib/catalog/description-blocks.ts; keep the limits in sync):
--   { "type": "text",  "markdown": text, 1–3000 chars, not blank }
--   { "type": "image", "path": "products/<this product id>/description/<uuid>.webp|.jpg",
--     "alt": 5–200 chars, "caption"?: ≤ 200 chars, "width": int, "height": int,
--     "layout": "full" | "inset" }
-- At most 20 blocks and 8 image blocks. No other keys. External URLs are impossible because
-- the path must match the storage pattern above.
--
-- RLS is unchanged: published products stay publicly readable, writes are admin-only
-- ("admins manage products" + admin_save_product), and the existing products_audit trigger
-- records every change with before/after values.

create or replace function public.valid_description_blocks(p_product_id uuid, b jsonb)
returns boolean language plpgsql immutable set search_path = '' as $$
declare
  el jsonb;
  v_images int := 0;
  v_uuid constant text := '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
begin
  if b is null or jsonb_typeof(b) <> 'array' or jsonb_array_length(b) > 20 then
    return false;
  end if;
  for el in select * from jsonb_array_elements(b) loop
    if jsonb_typeof(el) <> 'object' then return false; end if;
    case el ->> 'type'
      when 'text' then
        if exists (select 1 from jsonb_object_keys(el) k where k not in ('type', 'markdown'))
           or jsonb_typeof(el -> 'markdown') is distinct from 'string'
           or char_length(el ->> 'markdown') > 3000
           or btrim(el ->> 'markdown') = '' then
          return false;
        end if;
      when 'image' then
        v_images := v_images + 1;
        if exists (select 1 from jsonb_object_keys(el) k
                   where k not in ('type', 'path', 'alt', 'caption', 'width', 'height', 'layout'))
           or jsonb_typeof(el -> 'path') is distinct from 'string'
           or (el ->> 'path') !~ ('^products/' || p_product_id::text || '/description/' || v_uuid || '\.(webp|jpg)$')
           or jsonb_typeof(el -> 'alt') is distinct from 'string'
           or char_length(btrim(el ->> 'alt')) not between 5 and 200
           or (el ? 'caption' and (jsonb_typeof(el -> 'caption') <> 'string' or char_length(el ->> 'caption') > 200))
           or jsonb_typeof(el -> 'width') is distinct from 'number'
           or jsonb_typeof(el -> 'height') is distinct from 'number'
           or (el ->> 'width') !~ '^[1-9][0-9]{0,4}$' or (el ->> 'width')::int > 10000
           or (el ->> 'height') !~ '^[1-9][0-9]{0,4}$' or (el ->> 'height')::int > 10000
           or (el ->> 'layout') is null or (el ->> 'layout') not in ('full', 'inset') then
          return false;
        end if;
      else
        return false;
    end case;
  end loop;
  return v_images <= 8;
end;
$$;

alter table public.products
  add column description_blocks jsonb not null default '[]'::jsonb;

-- Backfill: existing plain-text descriptions become text blocks (3000-char chunks, so nothing
-- is lost). `description` itself is kept for older code and search. A function so the SQL
-- tests can exercise exactly what the migration ran.
create or replace function public.description_to_blocks(p_text text)
returns jsonb language sql immutable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('type', 'text', 'markdown', chunk) order by n), '[]'::jsonb)
  from (
    select n, substr(p_text, (n - 1) * 3000 + 1, 3000) as chunk
    from generate_series(1, least(20, ceil(char_length(coalesce(p_text, '')) / 3000.0)::int)) n
  ) c
  where btrim(chunk) <> ''
$$;

update public.products set description_blocks = public.description_to_blocks(description)
where description is not null and btrim(description) <> '';

alter table public.products
  add constraint products_description_blocks_valid
  check (public.valid_description_blocks(id, description_blocks));

-- admin_save_product: same body as 0006, plus description_blocks. A friendly error is raised
-- before the CHECK so the admin sees what's wrong; `description` receives the plain text the
-- editor derives from the text blocks.
create or replace function public.admin_save_product(p jsonb)
returns uuid language plpgsql volatile security invoker set search_path = '' as $$
declare
  v_id uuid := nullif(p ->> 'id', '')::uuid;
  v_blocks jsonb := coalesce(p -> 'description_blocks', '[]'::jsonb);
  v jsonb;
  v_variant_id uuid;
  v_reserved int;
begin
  perform public.require_admin();
  if v_id is null then
    -- A new product has no folder yet, so it can't have image blocks (the editor adds images
    -- after the first save); text blocks are checked against a placeholder id.
    if not public.valid_description_blocks('00000000-0000-0000-0000-000000000000', v_blocks) then
      raise exception 'invalid_description_blocks' using errcode = 'P0001',
        hint = 'Check the description blocks: text up to 3000 characters, images need alt text (5–200), at most 20 blocks and 8 images.';
    end if;
    insert into public.products (slug, name, name_hi, brand_id, category_id, short_description, description, description_blocks,
      ingredients, storage_info, seo_title, seo_description, status, is_featured, data_verified)
    values (p ->> 'slug', p ->> 'name', nullif(p ->> 'name_hi', ''), nullif(p ->> 'brand_id', '')::uuid, nullif(p ->> 'category_id', '')::uuid,
      nullif(p ->> 'short_description', ''), nullif(p ->> 'description', ''), v_blocks, nullif(p ->> 'ingredients', ''),
      nullif(p ->> 'storage_info', ''), nullif(p ->> 'seo_title', ''), nullif(p ->> 'seo_description', ''), 'draft',
      coalesce((p ->> 'is_featured')::boolean, false), coalesce((p ->> 'data_verified')::boolean, false))
    returning id into v_id;
  else
    if p ? 'description_blocks' and not public.valid_description_blocks(v_id, v_blocks) then
      raise exception 'invalid_description_blocks' using errcode = 'P0001',
        hint = 'Check the description blocks: text up to 3000 characters, images need alt text (5–200), at most 20 blocks and 8 images.';
    end if;
    update public.products set slug = p ->> 'slug', name = p ->> 'name', name_hi = nullif(p ->> 'name_hi', ''),
      brand_id = nullif(p ->> 'brand_id', '')::uuid, category_id = nullif(p ->> 'category_id', '')::uuid,
      short_description = nullif(p ->> 'short_description', ''), description = nullif(p ->> 'description', ''),
      -- Callers that don't send blocks (older code) leave them as they are.
      description_blocks = case when p ? 'description_blocks' then v_blocks else description_blocks end,
      ingredients = nullif(p ->> 'ingredients', ''), storage_info = nullif(p ->> 'storage_info', ''),
      seo_title = nullif(p ->> 'seo_title', ''), seo_description = nullif(p ->> 'seo_description', ''),
      is_featured = coalesce((p ->> 'is_featured')::boolean, false), data_verified = coalesce((p ->> 'data_verified')::boolean, false)
    where id = v_id;
    if not found then raise exception 'not_found'; end if;
  end if;

  -- Removed pack sizes (the delete guard refuses ones that appear in orders).
  delete from public.product_variants where product_id = v_id
    and id = any (coalesce(array(select jsonb_array_elements_text(p -> 'removed_variant_ids'))::uuid[], '{}'));

  for v in select * from jsonb_array_elements(coalesce(p -> 'variants', '[]'::jsonb)) loop
    v_variant_id := nullif(v ->> 'id', '')::uuid;
    if v_variant_id is null then
      insert into public.product_variants (product_id, sku, label, pack_size, unit, price_paise, mrp_paise, hsn_code, gst_rate_bp,
        weight_grams, min_qty, max_qty, is_active, sort_order)
      values (v_id, upper(v ->> 'sku'), v ->> 'label', nullif(v ->> 'pack_size', '')::numeric, nullif(v ->> 'unit', ''),
        (v ->> 'price_paise')::bigint, nullif(v ->> 'mrp_paise', '')::bigint, nullif(v ->> 'hsn_code', ''), coalesce((v ->> 'gst_rate_bp')::int, 0),
        nullif(v ->> 'weight_grams', '')::int, coalesce((v ->> 'min_qty')::int, 1), coalesce((v ->> 'max_qty')::int, 10),
        coalesce((v ->> 'is_active')::boolean, true), coalesce((v ->> 'sort_order')::int, 0))
      returning id into v_variant_id;
    else
      update public.product_variants set sku = upper(v ->> 'sku'), label = v ->> 'label', pack_size = nullif(v ->> 'pack_size', '')::numeric,
        unit = nullif(v ->> 'unit', ''), price_paise = (v ->> 'price_paise')::bigint, mrp_paise = nullif(v ->> 'mrp_paise', '')::bigint,
        hsn_code = nullif(v ->> 'hsn_code', ''), gst_rate_bp = coalesce((v ->> 'gst_rate_bp')::int, 0),
        weight_grams = nullif(v ->> 'weight_grams', '')::int, min_qty = coalesce((v ->> 'min_qty')::int, 1),
        max_qty = coalesce((v ->> 'max_qty')::int, 10), is_active = coalesce((v ->> 'is_active')::boolean, true),
        sort_order = coalesce((v ->> 'sort_order')::int, 0)
      where id = v_variant_id and product_id = v_id;
    end if;
    -- Stock: on-hand is set absolutely; it may not drop below what pending orders have reserved.
    select reserved into v_reserved from public.inventory where variant_id = v_variant_id;
    if coalesce((v ->> 'on_hand')::int, 0) < coalesce(v_reserved, 0) then
      raise exception 'stock_below_reserved' using errcode = 'P0001',
        hint = format('%s: %s units are reserved by pending orders.', v ->> 'sku', v_reserved);
    end if;
    insert into public.inventory (variant_id, on_hand, low_stock_threshold)
    values (v_variant_id, coalesce((v ->> 'on_hand')::int, 0), coalesce((v ->> 'low_stock_threshold')::int, 5))
    on conflict (variant_id) do update set on_hand = excluded.on_hand, low_stock_threshold = excluded.low_stock_threshold;
  end loop;

  -- Status last, so publishing checks the saved data_verified flag (DB constraint).
  if p ? 'status' then
    update public.products set status = (p ->> 'status')::public.product_status where id = v_id;
  end if;
  return v_id;
end;
$$;
revoke all on function public.admin_save_product(jsonb) from public, anon;
grant execute on function public.admin_save_product(jsonb) to authenticated;

-- Storage: admins need SELECT on their buckets to list files (orphan clean-up) and for
-- deletes to report what they removed. Public reads of individual files are unaffected
-- (public buckets serve /object/public/... without RLS).
do $$
begin
  if exists (select 1 from information_schema.schemata where schema_name = 'storage') then
    execute $p$create policy "admins list catalogue media" on storage.objects for select to authenticated
      using (bucket_id in ('product-images', 'media') and public.is_admin())$p$;
  end if;
end $$;
