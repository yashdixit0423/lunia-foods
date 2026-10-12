export const REFERENCE_DIR: string;
export const DERIVED_DIR: string;
export const DEFAULT_WIDTHS: number[];
export const IMAGE_SOURCES: {
  slug: string;
  source: string;
  purpose: string;
  kind: 'product' | 'editorial' | 'mood' | 'logo' | 'decor' | 'future-catalogue';
  interim?: boolean;
  alpha?: boolean;
  widths?: number[];
}[];
export const EXCLUDED_SOURCES: { file: string; reason: string }[];
