import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';
import { getAnonServerClient } from '@/lib/supabase/server-anon';
import { getServiceSupabase } from '@/lib/supabase/server';
import { PAGE_SIZE, type CatalogQuery } from './constants';
import { resolveImage, type ResolvedImage } from './images';
import { parseStoredBlocks } from './description-blocks';

export { PAGE_SIZE, SORTS, type CatalogQuery, type Sort } from './constants';

type Client = SupabaseClient<Database>;

/** Preview reads go through the service role (server only) and still pass p_include_unpublished explicitly. */
function client(preview: boolean): Client | null {
  if (preview) {
    try {
      return getServiceSupabase();
    } catch {
      return null;
    }
  }
  return getAnonServerClient();
}

export interface ListingItem {
  id: string;
  slug: string;
  name: string;
  nameHi: string | null;
  brandName: string | null;
  categorySlug: string | null;
  categoryName: string | null;
  shortDescription: string | null;
  minPricePaise: number | null;
  maxPricePaise: number | null;
  mrpPaiseAtMin: number | null;
  inStock: boolean;
  variantCount: number;
  devSeed: boolean;
  image: ResolvedImage | null;
}

export interface CatalogResult {
  items: ListingItem[];
  total: number;
  page: number;
  pageCount: number;
  /** False when the database could not be queried. */
  ok: boolean;
}

export async function searchCatalog(query: CatalogQuery, preview = false): Promise<CatalogResult> {
  const page = Math.max(1, Math.floor(query.page ?? 1));
  const pageSize = query.pageSize ?? PAGE_SIZE;
  const supabase = client(preview);
  if (!supabase) return { items: [], total: 0, page, pageCount: 0, ok: false };

  const { data, error } = await supabase.rpc('search_catalog', {
    ...(query.q ? { p_q: query.q } : {}),
    ...(query.category ? { p_category: query.category } : {}),
    ...(query.minPaise != null ? { p_min_paise: query.minPaise } : {}),
    ...(query.maxPaise != null ? { p_max_paise: query.maxPaise } : {}),
    p_in_stock: Boolean(query.inStock),
    p_sort: query.sort ?? 'featured',
    p_limit: pageSize,
    p_offset: (page - 1) * pageSize,
    p_include_unpublished: preview,
  });
  if (error || !data) {
    console.error('[catalog] search failed:', error?.message);
    return { items: [], total: 0, page, pageCount: 0, ok: false };
  }
  const total = Number(data[0]?.total_count ?? 0);
  return {
    items: data.map((r) => ({
      id: r.id,
      slug: r.slug,
      name: r.name,
      nameHi: r.name_hi,
      brandName: r.brand_name,
      categorySlug: r.category_slug,
      categoryName: r.category_name,
      shortDescription: r.short_description,
      minPricePaise: r.min_price_paise,
      maxPricePaise: r.max_price_paise,
      mrpPaiseAtMin: r.mrp_paise_at_min,
      inStock: r.in_stock,
      variantCount: r.variant_count,
      devSeed: !r.data_verified,
      image: resolveImage(r.image_path, r.image_alt),
    })),
    total,
    page,
    pageCount: Math.ceil(total / pageSize),
    ok: true,
  };
}

export interface CategoryInfo {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  isActive: boolean;
  productCount: number;
  image: ResolvedImage | null;
}

export async function getCategoryCards(preview = false): Promise<CategoryInfo[]> {
  const supabase = client(preview);
  if (!supabase) return [];
  const { data, error } = await supabase.rpc('category_cards', { p_include_unpublished: preview });
  if (error || !data) {
    console.error('[catalog] categories failed:', error?.message);
    return [];
  }
  return data.map((c) => ({
    id: c.id,
    slug: c.slug,
    name: c.name,
    description: c.description,
    isActive: c.is_active,
    productCount: Number(c.product_count),
    image: resolveImage(c.image_path, c.image_alt),
  }));
}

export async function getCategory(slug: string, preview = false): Promise<CategoryInfo | null> {
  // category_cards includes inactive categories, so "coming soon" pages can render.
  const cards = await getCategoryCards(preview);
  return cards.find((c) => c.slug === slug) ?? null;
}

export interface VariantDetail {
  id: string;
  sku: string;
  label: string;
  pricePaise: number;
  mrpPaise: number | null;
  minQty: number;
  maxQty: number;
  inStock: boolean;
  lowStock: boolean;
  maxOrderable: number;
}

export interface ReviewView {
  id: string;
  authorName: string;
  rating: number;
  title: string | null;
  body: string;
  isVerifiedPurchase: boolean;
  createdAt: string;
}

export type DescriptionView =
  | { type: 'text'; markdown: string }
  | {
      type: 'image';
      image: ResolvedImage;
      caption: string | null;
      layout: 'full' | 'inset';
    };

export interface ProductDetail {
  id: string;
  slug: string;
  name: string;
  nameHi: string | null;
  parentBrand: string;
  brand: { name: string; slug: string } | null;
  category: { name: string; slug: string } | null;
  shortDescription: string | null;
  description: string | null;
  /** Ordered text/image blocks for "About this product"; empty → fall back to `description`. */
  descriptionBlocks: DescriptionView[];
  ingredients: string | null;
  storageInfo: string | null;
  seoTitle: string | null;
  seoDescription: string | null;
  isPublished: boolean;
  devSeed: boolean;
  images: ResolvedImage[];
  variants: VariantDetail[];
  reviews: ReviewView[];
}

export async function getProduct(slug: string, preview = false): Promise<ProductDetail | null> {
  const supabase = client(preview);
  if (!supabase) return null;

  let query = supabase
    .from('products')
    .select(
      `id, slug, name, name_hi, parent_brand, short_description, description, description_blocks, ingredients, storage_info,
       seo_title, seo_description, status, data_verified,
       brand:product_brands ( name, slug ),
       category:categories ( name, slug ),
       images:product_images ( path, alt, width, height, sort_order ),
       variants:product_variants ( id, sku, label, price_paise, mrp_paise, min_qty, max_qty, is_active, sort_order )`,
    )
    .eq('slug', slug);
  query = preview ? query.in('status', ['published', 'draft']) : query.eq('status', 'published');
  const { data: p, error } = await query.maybeSingle();
  if (error) console.error('[catalog] product failed:', error.message);
  if (!p) return null;

  const activeVariants = p.variants
    .filter((v) => v.is_active)
    .sort((a, b) => a.sort_order - b.sort_order);
  const variantIds = activeVariants.map((v) => v.id);
  const [{ data: availability }, { data: reviews }] = await Promise.all([
    variantIds.length
      ? supabase.from('variant_availability').select('*').in('variant_id', variantIds)
      : Promise.resolve({
          data: [] as Database['public']['Views']['variant_availability']['Row'][],
        }),
    supabase
      .from('reviews')
      .select('id, author_name, rating, title, body, is_verified_purchase, created_at')
      .eq('product_id', p.id)
      .eq('status', 'approved')
      .order('created_at', { ascending: false })
      .limit(20),
  ]);
  const avail = new Map((availability ?? []).map((a) => [a.variant_id, a]));

  return {
    id: p.id,
    slug: p.slug,
    name: p.name,
    nameHi: p.name_hi,
    parentBrand: p.parent_brand,
    brand: p.brand,
    category: p.category,
    shortDescription: p.short_description,
    description: p.description,
    descriptionBlocks: parseStoredBlocks(p.description_blocks, p.id).flatMap(
      (b): DescriptionView[] => {
        if (b.type === 'text') return [b];
        const image = resolveImage(b.path, b.alt, b);
        return image
          ? [{ type: 'image', image, caption: b.caption ?? null, layout: b.layout }]
          : [];
      },
    ),
    ingredients: p.ingredients,
    storageInfo: p.storage_info,
    seoTitle: p.seo_title,
    seoDescription: p.seo_description,
    isPublished: p.status === 'published',
    devSeed: !p.data_verified,
    images: [...p.images]
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((i) => resolveImage(i.path, i.alt, i))
      .filter((i): i is ResolvedImage => i !== null),
    variants: activeVariants.map((v) => {
      const a = avail.get(v.id);
      return {
        id: v.id,
        sku: v.sku,
        label: v.label,
        pricePaise: v.price_paise,
        mrpPaise: v.mrp_paise,
        minQty: v.min_qty,
        maxQty: v.max_qty,
        inStock: Boolean(a?.in_stock),
        lowStock: Boolean(a?.low_stock),
        maxOrderable: a?.max_orderable ?? 0,
      };
    }),
    reviews: (reviews ?? []).map((r) => ({
      id: r.id,
      authorName: r.author_name,
      rating: r.rating,
      title: r.title,
      body: r.body,
      isVerifiedPurchase: r.is_verified_purchase,
      createdAt: r.created_at,
    })),
  };
}

export async function getRelatedProducts(
  product: ProductDetail,
  preview = false,
  limit = 4,
): Promise<ListingItem[]> {
  if (!product.category) return [];
  const { items } = await searchCatalog(
    { category: product.category.slug, pageSize: limit + 1 },
    preview,
  );
  return items.filter((i) => i.id !== product.id).slice(0, limit);
}

export async function getApprovedReviewsForHome(
  limit = 3,
): Promise<(ReviewView & { productName: string })[]> {
  const supabase = getAnonServerClient();
  if (!supabase) return [];
  const { data } = await supabase
    .from('reviews')
    .select(
      'id, author_name, rating, title, body, is_verified_purchase, created_at, product:products ( name )',
    )
    .eq('status', 'approved')
    .order('created_at', { ascending: false })
    .limit(limit);
  return (data ?? []).map((r) => ({
    id: r.id,
    authorName: r.author_name,
    rating: r.rating,
    title: r.title,
    body: r.body,
    isVerifiedPurchase: r.is_verified_purchase,
    createdAt: r.created_at,
    productName: r.product?.name ?? '',
  }));
}
