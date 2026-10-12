import type { ImageSlug } from '@/lib/images';

/** View models used by storefront components. Built from DB rows in src/lib/catalog/queries.ts. */
export interface CategoryCard {
  slug: string;
  name: string;
  description: string | null;
  isActive: boolean;
  productCount: number;
  image:
    | { kind: 'local'; slug: ImageSlug; alt: string }
    | { kind: 'remote'; src: string; alt: string }
    | null;
}

export interface VariantView {
  id: string;
  sku: string;
  label: string;
  pricePaise: number;
  mrpPaise: number | null;
  inStock: boolean;
  lowStock: boolean;
  minQty: number;
  maxQty: number;
}

export interface ProductCardView {
  id: string;
  slug: string;
  name: string;
  nameHi: string | null;
  brandName: string | null;
  parentBrand: string;
  shortDescription: string | null;
  dataVerified: boolean;
  image: { src: string; srcset?: string; width: number; height: number; alt: string } | null;
  variants: VariantView[];
}
