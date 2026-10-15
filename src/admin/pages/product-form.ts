// Product editor form: schema and defaults (shared by ProductEdit and DescriptionEditor).
import { z } from '@/lib/validation/zod';
import { formBlocksSchema } from '@/lib/catalog/description-blocks';

const money = z
  .string()
  .trim()
  .refine((v) => v === '' || /^\d+(\.\d{1,2})?$/.test(v), 'Use rupees, e.g. 249 or 249.50');

const variant = z
  .object({
    id: z.string().optional(),
    label: z.string().trim().min(1, 'Required'),
    sku: z
      .string()
      .trim()
      .transform((s) => s.toUpperCase())
      .pipe(z.string().regex(/^[A-Z0-9][A-Z0-9-]{1,40}$/, 'Letters, numbers and dashes')),
    price: money.refine((v) => v !== '' && Number(v) > 0, 'Required'),
    mrp: money,
    hsn_code: z
      .string()
      .trim()
      .refine((v) => v === '' || /^\d{4,8}$/.test(v), '4–8 digits'),
    gst_rate_bp: z.coerce.number().int().min(0).max(2800),
    pack_size: z
      .string()
      .trim()
      .refine((v) => v === '' || Number(v) > 0, 'Positive number'),
    unit: z.string(),
    weight_grams: z
      .string()
      .trim()
      .refine((v) => v === '' || /^\d+$/.test(v), 'Whole grams'),
    min_qty: z.coerce.number().int().min(1),
    max_qty: z.coerce.number().int().min(1),
    on_hand: z.coerce.number().int().min(0, 'Can’t be negative'),
    low_stock_threshold: z.coerce.number().int().min(0),
    is_active: z.boolean(),
  })
  .superRefine((v, ctx) => {
    if (v.mrp && v.price && Number(v.price) > Number(v.mrp))
      ctx.addIssue({ code: 'custom', path: ['mrp'], message: 'Must be ≥ price' });
    if (v.max_qty < v.min_qty)
      ctx.addIssue({ code: 'custom', path: ['max_qty'], message: 'Must be ≥ minimum' });
  });

/** Product form schema; description blocks are checked against this product's storage folder. */
export const productFormSchema = (productId: string | null) => {
  const blocks = formBlocksSchema(productId);
  return z.object({
    name: z.string().trim().min(1, 'Required').max(160),
    slug: z
      .string()
      .trim()
      .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'Lowercase letters, numbers and dashes'),
    name_hi: z.string().trim().max(160),
    brand_id: z.string(),
    category_id: z.string(),
    short_description: z.string().trim().max(300),
    description_blocks: blocks,
    ingredients: z.string().trim().max(2000),
    storage_info: z.string().trim().max(1000),
    seo_title: z.string().trim().max(70),
    seo_description: z.string().trim().max(160),
    is_featured: z.boolean(),
    data_verified: z.boolean(),
    status: z.enum(['draft', 'published', 'archived']),
    variants: z.array(variant),
  });
};
export type FormIn = z.input<ReturnType<typeof productFormSchema>>;
export type FormOut = z.output<ReturnType<typeof productFormSchema>>;
export type EditorBlock = FormIn['description_blocks'][number];

export const emptyVariant = (): FormIn['variants'][number] => ({
  label: '',
  sku: '',
  price: '',
  mrp: '',
  hsn_code: '',
  gst_rate_bp: 0,
  pack_size: '',
  unit: 'kg',
  weight_grams: '',
  min_qty: 1,
  max_qty: 10,
  on_hand: 0,
  low_stock_threshold: 5,
  is_active: true,
});
