/**
 * Product description blocks (products.description_blocks): text and image blocks in the
 * order the admin arranged them. The same rules are enforced in three places:
 *   - here (Zod): the admin form before saving, and the storefront loader when rendering;
 *   - Postgres: CHECK constraint `products_description_blocks_valid` (authoritative —
 *     admin writes go straight to Supabase, so the database is the server-side gate).
 * Keep the limits below in sync with migration 20261015000007_description_blocks.sql.
 */
import { z } from '@/lib/validation/zod';
import { descriptionMarkdownToText } from '@/lib/content/markdown';

export const MAX_BLOCKS = 20;
export const MAX_IMAGE_BLOCKS = 8;
export const MAX_TEXT_CHARS = 3000;
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_IMAGE_WIDTH = 1600;
export const WEBP_QUALITY = 0.82;
export const ACCEPTED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'];

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';

/** Storage path (bucket product-images) for a description image of this product. */
export const descriptionImagePrefix = (productId: string) => `products/${productId}/description/`;

export function isDescriptionImagePath(path: string, productId?: string): boolean {
  const owner = productId ? productId.toLowerCase() : UUID;
  return new RegExp(`^products/${owner}/description/${UUID}\\.(webp|jpg)$`).test(path);
}

export const textBlock = z.object({
  type: z.literal('text'),
  markdown: z
    .string()
    .max(MAX_TEXT_CHARS, `Text blocks can be up to ${MAX_TEXT_CHARS} characters`)
    .refine((s) => s.trim().length > 0, 'Write something or remove this block'),
});

export const imageBlock = z.object({
  type: z.literal('image'),
  path: z.string().refine((p) => isDescriptionImagePath(p), 'Image must be uploaded here'),
  alt: z
    .string()
    .trim()
    .min(5, 'Describe the image in at least 5 characters')
    .max(200, 'Keep alt text under 200 characters'),
  caption: z.string().trim().max(200, 'Keep captions under 200 characters').optional(),
  width: z.number().int().min(1).max(10000),
  height: z.number().int().min(1).max(10000),
  layout: z.enum(['full', 'inset']),
});

export const descriptionBlock = z.discriminatedUnion('type', [textBlock, imageBlock]);
export type DescriptionBlock = z.infer<typeof descriptionBlock>;
export type TextBlock = z.infer<typeof textBlock>;
export type ImageBlock = z.infer<typeof imageBlock>;

/** Full list for one product: limits plus every image path inside that product's folder. */
export function descriptionBlocksSchema(productId?: string) {
  return z
    .array(descriptionBlock)
    .max(MAX_BLOCKS, `At most ${MAX_BLOCKS} blocks`)
    .superRefine((blocks, ctx) => {
      const images = blocks.filter((b) => b.type === 'image');
      if (images.length > MAX_IMAGE_BLOCKS)
        ctx.addIssue({ code: 'custom', message: `At most ${MAX_IMAGE_BLOCKS} images` });
      if (productId)
        blocks.forEach((b, i) => {
          if (b.type === 'image' && !isDescriptionImagePath(b.path, productId))
            ctx.addIssue({
              code: 'custom',
              path: [i, 'path'],
              message: 'Image belongs to a different product',
            });
        });
    });
}

/**
 * Admin form version: same rules, plus friendlier messages for unfinished image blocks
 * (no upload yet) and an empty caption treated as "no caption".
 */
export function formBlocksSchema(productId: string | null) {
  const image = imageBlock.extend({
    path: z
      .string()
      .refine(
        (p) => productId !== null && isDescriptionImagePath(p, productId),
        'Choose an image and wait for the upload to finish, or remove this block',
      ),
    caption: z
      .string()
      .trim()
      .max(200, 'Keep captions under 200 characters')
      .optional()
      .transform((v) => (v ? v : undefined)),
  });
  // `uid` is the editor's client-only key (keeps upload state attached through reorders);
  // it is stripped from the output because the database refuses unknown keys.
  const uid = { uid: z.string().optional() };
  return z
    .array(z.discriminatedUnion('type', [textBlock.extend(uid), image.extend(uid)]))
    .max(MAX_BLOCKS, `At most ${MAX_BLOCKS} blocks`)
    .refine(
      (blocks) => blocks.filter((b) => b.type === 'image').length <= MAX_IMAGE_BLOCKS,
      `At most ${MAX_IMAGE_BLOCKS} images`,
    )
    .transform((blocks): DescriptionBlock[] =>
      blocks.map((b) =>
        b.type === 'text'
          ? { type: 'text', markdown: b.markdown }
          : {
              type: 'image',
              path: b.path,
              alt: b.alt,
              ...(b.caption ? { caption: b.caption } : {}),
              width: b.width,
              height: b.height,
              layout: b.layout,
            },
      ),
    );
}

/** Plain text of all text blocks, in order — stored in products.description for search. */
export function blocksToPlainText(blocks: DescriptionBlock[]): string {
  return blocks
    .filter((b): b is TextBlock => b.type === 'text')
    .map((b) => descriptionMarkdownToText(b.markdown))
    .filter(Boolean)
    .join('\n\n');
}

/**
 * Storefront: parse what the database returned. Invalid data (which the CHECK constraint
 * should make impossible) renders nothing rather than something unsafe.
 */
export function parseStoredBlocks(raw: unknown, productId: string): DescriptionBlock[] {
  const parsed = descriptionBlocksSchema(productId).safeParse(raw);
  if (!parsed.success) {
    if (Array.isArray(raw) && raw.length) console.error('[catalog] invalid description_blocks');
    return [];
  }
  return parsed.data;
}
