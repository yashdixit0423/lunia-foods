import { z } from '@/lib/validation/zod';
import { getAnonServerClient } from '@/lib/supabase/server-anon';
import { getPublicSupabaseConfig } from '@/lib/supabase/config';

export interface RecipeCard {
  slug: string;
  title: string;
  summary: string | null;
  imageUrl: string | null;
  imageAlt: string | null;
  totalMinutes: number | null;
}

export const recipeIngredients = z.array(
  z.object({ item: z.string(), quantity: z.string().optional() }),
);
export const recipeSteps = z.array(z.string());

/** Public URL for a file in the `media` storage bucket, or an absolute URL as-is. */
export function mediaUrl(path: string | null): string | null {
  if (!path) return null;
  if (/^https?:\/\//.test(path) || path.startsWith('/')) return path;
  const config = getPublicSupabaseConfig();
  return config ? `${config.url}/storage/v1/object/public/media/${path}` : null;
}

export async function getPublishedRecipes(limit = 3): Promise<RecipeCard[]> {
  const supabase = getAnonServerClient();
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('recipes')
    .select('slug, title, summary, image_path, image_alt, prep_minutes, cook_minutes')
    .eq('status', 'published')
    .order('published_at', { ascending: false })
    .limit(limit);
  if (error) {
    console.error('[recipes]', error.message);
    return [];
  }
  return data.map((r) => ({
    slug: r.slug,
    title: r.title,
    summary: r.summary,
    imageUrl: mediaUrl(r.image_path),
    imageAlt: r.image_alt,
    totalMinutes:
      r.prep_minutes == null && r.cook_minutes == null
        ? null
        : (r.prep_minutes ?? 0) + (r.cook_minutes ?? 0),
  }));
}
