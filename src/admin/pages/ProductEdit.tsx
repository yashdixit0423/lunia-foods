import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFieldArray, useForm, useWatch } from 'react-hook-form';
import { Link, useNavigate, useParams } from 'react-router';
import { blocksToPlainText, parseStoredBlocks } from '@/lib/catalog/description-blocks';
import { slugify, toPaise, toRupees } from '../format';
import { errorMessage, sb } from '../supabase';
import {
  Button,
  Card,
  Checkbox,
  ErrorState,
  Loading,
  PageHeader,
  SelectInput,
  TextArea,
  TextInput,
  useConfirm,
  useToast,
} from '../ui';
import { DescriptionEditor, textBlock, type UploadSession } from '../components/DescriptionEditor';
import { imageUrl, removeFiles, removeFilesOnExit } from '../storage';
import {
  emptyVariant,
  productFormSchema,
  type EditorBlock,
  type FormIn,
  type FormOut,
} from './product-form';

// Host shown in the admin search-result preview (from PUBLIC_SITE_URL, baked in at build time).
const SITE_HOST = String(import.meta.env.PUBLIC_SITE_URL || 'https://luniafoods.com')
  .replace(/^https?:\/\//, '')
  .replace(/\/+$/, '');

export default function ProductEdit() {
  const { id = 'new' } = useParams();
  const isNew = id === 'new';
  const navigate = useNavigate();
  const toast = useToast();
  const qc = useQueryClient();
  const [removed, setRemoved] = useState<string[]>([]);

  const lookups = useQuery({
    queryKey: ['lookups'],
    queryFn: async () => {
      const [b, c] = await Promise.all([
        sb().from('product_brands').select('id, name').order('name'),
        sb().from('categories').select('id, name, is_active').order('sort_order'),
      ]);
      if (b.error) throw b.error;
      if (c.error) throw c.error;
      return { brands: b.data, categories: c.data };
    },
  });

  const product = useQuery({
    queryKey: ['product', id],
    enabled: !isNew,
    queryFn: async () => {
      const { data, error } = await sb()
        .from('products')
        .select(
          '*, variants:product_variants(*, inventory(on_hand, reserved, low_stock_threshold))',
        )
        .eq('id', id)
        .single();
      if (error) throw error;
      return data;
    },
  });

  // Image paths are checked against this product's folder; new products can't have images yet.
  const schema = useMemo(() => productFormSchema(isNew ? null : id), [isNew, id]);
  const form = useForm<FormIn, unknown, FormOut>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: '',
      slug: '',
      name_hi: '',
      brand_id: '',
      category_id: '',
      short_description: '',
      description_blocks: [],
      ingredients: '',
      storage_info: '',
      seo_title: '',
      seo_description: '',
      is_featured: false,
      data_verified: false,
      status: 'draft',
      variants: [emptyVariant()],
    },
  });
  const {
    register,
    handleSubmit,
    control,
    reset,
    setValue,
    formState: { errors, isDirty },
  } = form;
  const variants = useFieldArray({ control, name: 'variants' });

  // Description images: what the saved product uses, and what this session uploaded but
  // hasn't saved. Abandoned uploads are deleted on leave; misses appear under "Unused images".
  const savedPaths = useRef(new Set<string>());
  const sessionUploads = useRef(new Set<string>());
  const formPaths = () =>
    form
      .getValues('description_blocks')
      .flatMap((b) => (b.type === 'image' && b.path ? [b.path] : []));
  const session: UploadSession = {
    uploaded: (path) => void sessionUploads.current.add(path),
    discard: async (path) => {
      if (!sessionUploads.current.has(path) || savedPaths.current.has(path)) return; // after save
      sessionUploads.current.delete(path);
      await removeFiles([path]).catch(() => {}); // listed under "Unused images" if this fails
    },
    inUse: () => new Set([...savedPaths.current, ...sessionUploads.current, ...formPaths()]),
  };
  useEffect(() => {
    const leave = async () => {
      const abandoned = [...sessionUploads.current].filter((p) => !savedPaths.current.has(p));
      if (!abandoned.length) return;
      const { data } = await sb().auth.getSession();
      removeFilesOnExit(abandoned, data.session?.access_token);
      sessionUploads.current.clear();
    };
    const onPageHide = () => void leave();
    window.addEventListener('pagehide', onPageHide);
    return () => {
      window.removeEventListener('pagehide', onPageHide);
      void leave(); // navigating away inside the admin
    };
  }, [id]);

  useEffect(() => {
    const p = product.data;
    if (!p) return;
    savedPaths.current = new Set(
      parseStoredBlocks(p.description_blocks, p.id).flatMap((b) =>
        b.type === 'image' ? [b.path] : [],
      ),
    );
    reset({
      name: p.name,
      slug: p.slug,
      name_hi: p.name_hi ?? '',
      brand_id: p.brand_id ?? '',
      category_id: p.category_id ?? '',
      short_description: p.short_description ?? '',
      description_blocks: storedBlocks(p.id, p.description_blocks, p.description),
      ingredients: p.ingredients ?? '',
      storage_info: p.storage_info ?? '',
      seo_title: p.seo_title ?? '',
      seo_description: p.seo_description ?? '',
      is_featured: p.is_featured,
      data_verified: p.data_verified,
      status: p.status,
      variants: [...p.variants]
        .sort((a, b) => a.sort_order - b.sort_order)
        .map((v) => ({
          id: v.id,
          label: v.label,
          sku: v.sku,
          price: toRupees(v.price_paise),
          mrp: toRupees(v.mrp_paise),
          hsn_code: v.hsn_code ?? '',
          gst_rate_bp: v.gst_rate_bp,
          pack_size: v.pack_size?.toString() ?? '',
          unit: v.unit ?? 'kg',
          weight_grams: v.weight_grams?.toString() ?? '',
          min_qty: v.min_qty,
          max_qty: v.max_qty,
          on_hand: v.inventory?.on_hand ?? 0,
          low_stock_threshold: v.inventory?.low_stock_threshold ?? 5,
          is_active: v.is_active,
        })),
    });
  }, [product.data, reset]);

  const name = useWatch({ control, name: 'name' });
  const slug = useWatch({ control, name: 'slug' });
  const verified = useWatch({ control, name: 'data_verified' });
  const status = useWatch({ control, name: 'status' });
  const seoTitle = useWatch({ control, name: 'seo_title' });
  const seoDesc = useWatch({ control, name: 'seo_description' });
  const shortDesc = useWatch({ control, name: 'short_description' });

  useEffect(() => {
    if (status === 'published' && !verified) setValue('status', 'draft');
  }, [status, verified, setValue]);

  const save = useMutation({
    mutationFn: async (v: FormOut) => {
      const payload = {
        ...(isNew ? {} : { id }),
        ...v,
        // Plain text of the text blocks keeps `description` (search, older code) in step.
        description: blocksToPlainText(v.description_blocks),
        removed_variant_ids: removed,
        variants: v.variants.map((x, i) => ({
          ...(x.id ? { id: x.id } : {}),
          label: x.label,
          sku: x.sku,
          price_paise: toPaise(x.price),
          mrp_paise: toPaise(x.mrp),
          hsn_code: x.hsn_code,
          gst_rate_bp: x.gst_rate_bp,
          pack_size: x.pack_size,
          unit: x.unit,
          weight_grams: x.weight_grams,
          min_qty: x.min_qty,
          max_qty: x.max_qty,
          is_active: x.is_active,
          sort_order: i,
          on_hand: x.on_hand,
          low_stock_threshold: x.low_stock_threshold,
        })),
      };
      const { data, error } = await sb().rpc('admin_save_product', { p: payload });
      if (error) throw error;
      return data as string;
    },
    onSuccess: (newId, v) => {
      toast('success', 'Product saved.');
      // Images no longer referenced (removed or replaced blocks) are deleted only now that the
      // product no longer points at them.
      const now = new Set(
        v.description_blocks.flatMap((b) => (b.type === 'image' ? [b.path] : [])),
      );
      const stale = [...savedPaths.current, ...sessionUploads.current].filter((p) => !now.has(p));
      savedPaths.current = now;
      sessionUploads.current.clear();
      void removeFiles([...new Set(stale)]).catch(() => {});
      setRemoved([]);
      void qc.invalidateQueries({ queryKey: ['products'] });
      void qc.invalidateQueries({ queryKey: ['product', newId] });
      if (isNew) navigate(`/products/${newId}`, { replace: true });
    },
    onError: (e) => toast('error', errorMessage(e)),
  });

  if (!isNew && product.isPending) return <Loading />;
  if (!isNew && product.isError)
    return <ErrorState error={product.error} retry={() => void product.refetch()} />;

  const previewTitle = (seoTitle || name || 'Product name') + ' · Lunia Foods';
  const previewDesc =
    seoDesc || shortDesc || 'Add a short description so search results have a summary.';

  return (
    <>
      <PageHeader
        title={isNew ? 'New product' : name || 'Product'}
        subtitle={<Link to="/products">← All products</Link>}
        actions={
          !isNew &&
          status === 'published' && (
            <a href={`/product/${slug}`} target="_blank" rel="noopener">
              View on store ↗
            </a>
          )
        }
      />
      <form className="ad-form" onSubmit={handleSubmit((v) => save.mutate(v))} noValidate>
        <Card title="Product">
          <div className="ad-grid-2">
            <TextInput
              label="Name"
              {...register('name', {
                onChange: (e) => {
                  if (isNew) setValue('slug', slugify(e.target.value));
                },
              })}
              error={errors.name?.message}
            />
            <TextInput
              label="URL slug"
              hint={`/product/${slug || '…'}`}
              {...register('slug')}
              error={errors.slug?.message}
            />
            <TextInput label="Name in Hindi (optional)" lang="hi" {...register('name_hi')} />
            <SelectInput label="Category" {...register('category_id')}>
              <option value="">— none —</option>
              {lookups.data?.categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                  {!c.is_active && ' (inactive)'}
                </option>
              ))}
            </SelectInput>
            <SelectInput label="Product brand" {...register('brand_id')}>
              <option value="">— none (Lunia Foods) —</option>
              {lookups.data?.brands.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </SelectInput>
          </div>
          <TextArea
            label="Short description"
            rows={2}
            hint="Shown on product cards and the product page. Only confirmed facts."
            {...register('short_description')}
            error={errors.short_description?.message}
          />
          <DescriptionEditor form={form} productId={isNew ? null : id} session={session} />
          <div className="ad-grid-2">
            <TextArea
              label="Ingredients (optional)"
              rows={2}
              hint="Only if confirmed (label / lab report)."
              {...register('ingredients')}
            />
            <TextArea label="Storage (optional)" rows={2} {...register('storage_info')} />
          </div>
        </Card>

        <Card
          title="Pack sizes, prices & stock"
          actions={
            <Button type="button" onClick={() => variants.append(emptyVariant())}>
              Add pack size
            </Button>
          }
        >
          <p className="ad-muted ad-small">
            Prices are in rupees and include GST. Stock “on hand” is the physical count. Units
            reserved by unpaid orders are subtracted automatically.
          </p>
          {variants.fields.map((f, i) => {
            const e = errors.variants?.[i];
            return (
              <fieldset key={f.id} className="ad-variant">
                <legend>Pack size {i + 1}</legend>
                <div className="ad-grid-4">
                  <TextInput
                    label="Label"
                    placeholder="5 kg"
                    {...register(`variants.${i}.label`)}
                    error={e?.label?.message}
                  />
                  <TextInput
                    label="SKU"
                    {...register(`variants.${i}.sku`)}
                    error={e?.sku?.message}
                  />
                  <TextInput
                    label="Price (₹)"
                    inputMode="decimal"
                    {...register(`variants.${i}.price`)}
                    error={e?.price?.message}
                  />
                  <TextInput
                    label="MRP (₹, optional)"
                    inputMode="decimal"
                    {...register(`variants.${i}.mrp`)}
                    error={e?.mrp?.message}
                  />
                  <TextInput
                    label="HSN code"
                    inputMode="numeric"
                    {...register(`variants.${i}.hsn_code`)}
                    error={e?.hsn_code?.message}
                  />
                  <SelectInput label="GST rate" {...register(`variants.${i}.gst_rate_bp`)}>
                    {[0, 500, 1200, 1800, 2800].map((bp) => (
                      <option key={bp} value={bp}>
                        {bp / 100}%
                      </option>
                    ))}
                  </SelectInput>
                  <TextInput
                    label="Weight (g)"
                    inputMode="numeric"
                    {...register(`variants.${i}.weight_grams`)}
                    error={e?.weight_grams?.message}
                  />
                  <TextInput
                    label="Pack size"
                    inputMode="decimal"
                    {...register(`variants.${i}.pack_size`)}
                    error={e?.pack_size?.message}
                  />
                  <SelectInput label="Unit" {...register(`variants.${i}.unit`)}>
                    {['g', 'kg', 'ml', 'l', 'pcs'].map((u) => (
                      <option key={u}>{u}</option>
                    ))}
                  </SelectInput>
                  <TextInput
                    label="Min per order"
                    type="number"
                    min={1}
                    {...register(`variants.${i}.min_qty`)}
                    error={e?.min_qty?.message}
                  />
                  <TextInput
                    label="Max per order"
                    type="number"
                    min={1}
                    {...register(`variants.${i}.max_qty`)}
                    error={e?.max_qty?.message}
                  />
                  <TextInput
                    label="Stock on hand"
                    type="number"
                    min={0}
                    {...register(`variants.${i}.on_hand`)}
                    error={e?.on_hand?.message}
                  />
                  <TextInput
                    label="Low-stock alert at"
                    type="number"
                    min={0}
                    {...register(`variants.${i}.low_stock_threshold`)}
                  />
                </div>
                <div className="ad-row ad-between">
                  <Checkbox label="Available for sale" {...register(`variants.${i}.is_active`)} />
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={variants.fields.length === 1}
                    onClick={() => {
                      const vid = form.getValues(`variants.${i}.id`);
                      if (vid) setRemoved((r) => [...r, vid]);
                      variants.remove(i);
                    }}
                  >
                    Remove pack size
                  </Button>
                </div>
              </fieldset>
            );
          })}
        </Card>

        <Card title="Search appearance">
          <div className="ad-grid-2">
            <div>
              <TextInput
                label="SEO title (optional)"
                maxLength={70}
                hint={`${(seoTitle ?? '').length}/70 · defaults to the product name`}
                {...register('seo_title')}
              />
              <TextArea
                label="SEO description (optional)"
                rows={3}
                maxLength={160}
                hint={`${(seoDesc ?? '').length}/160 · defaults to the short description`}
                {...register('seo_description')}
              />
            </div>
            <div className="ad-serp" aria-label="Search result preview">
              <p className="ad-serp-url">
                {SITE_HOST} › product › {slug || '…'}
              </p>
              <p className="ad-serp-title">{previewTitle}</p>
              <p className="ad-serp-desc">{previewDesc}</p>
            </div>
          </div>
        </Card>

        <Card title="Visibility">
          <Checkbox
            label="Data verified — prices, pack sizes and details are confirmed by the business"
            hint="Required before publishing. Unverified products are never shown to customers."
            {...register('data_verified')}
          />
          <Checkbox label="Feature on the homepage" {...register('is_featured')} />
          <fieldset className="ad-radio-row">
            <legend>Status</legend>
            {(['draft', 'published', 'archived'] as const).map((s) => (
              <label key={s} className={s === 'published' && !verified ? 'is-disabled' : undefined}>
                <input
                  type="radio"
                  value={s}
                  disabled={s === 'published' && !verified}
                  {...register('status')}
                />{' '}
                {s}
              </label>
            ))}
            {!verified && <p className="ad-hint">Tick “Data verified” to enable publishing.</p>}
          </fieldset>
        </Card>

        <div className="ad-sticky-actions">
          <Button type="submit" variant="primary" busy={save.isPending}>
            Save product
          </Button>
          {isDirty && <span className="ad-muted">Unsaved changes</span>}
        </div>
      </form>

      {!isNew && <ProductImages productId={id} />}
    </>
  );
}

function ProductImages({ productId }: { productId: string }) {
  const toast = useToast();
  const confirm = useConfirm();
  const qc = useQueryClient();
  const [alt, setAlt] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const key = ['product-images', productId];

  const q = useQuery({
    queryKey: key,
    queryFn: async () => {
      const { data, error } = await sb()
        .from('product_images')
        .select('*')
        .eq('product_id', productId)
        .order('sort_order');
      if (error) throw error;
      return data;
    },
  });
  const refresh = () => void qc.invalidateQueries({ queryKey: key });

  const upload = async () => {
    if (!file || !alt.trim()) return;
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/avif'].includes(file.type))
      return toast('error', 'Use a JPEG, PNG, WebP or AVIF image.');
    if (file.size > 5 * 1024 * 1024) return toast('error', 'Images must be under 5 MB.');
    setBusy(true);
    try {
      const bitmap = await createImageBitmap(file);
      const ext = file.type.split('/')[1];
      const path = `${productId}/${crypto.randomUUID()}.${ext}`;
      const up = await sb()
        .storage.from('product-images')
        .upload(path, file, { contentType: file.type, upsert: false });
      if (up.error) throw up.error;
      const next = Math.max(0, ...(q.data ?? []).map((i) => i.sort_order)) + 1;
      const ins = await sb().from('product_images').insert({
        product_id: productId,
        path,
        alt: alt.trim(),
        width: bitmap.width,
        height: bitmap.height,
        sort_order: next,
      });
      if (ins.error) throw ins.error;
      setAlt('');
      setFile(null);
      toast('success', 'Image added.');
      refresh();
    } catch (e) {
      toast('error', errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const move = async (index: number, dir: -1 | 1) => {
    const list = q.data ?? [];
    const a = list[index];
    const b = list[index + dir];
    if (!a || !b) return;
    const r1 = await sb()
      .from('product_images')
      .update({ sort_order: b.sort_order })
      .eq('id', a.id);
    const r2 = await sb()
      .from('product_images')
      .update({ sort_order: a.sort_order })
      .eq('id', b.id);
    if (r1.error || r2.error) toast('error', errorMessage(r1.error ?? r2.error));
    refresh();
  };

  const updateAlt = async (imageId: string, value: string) => {
    if (!value.trim()) return toast('error', 'Alt text can’t be empty.');
    const { error } = await sb()
      .from('product_images')
      .update({ alt: value.trim() })
      .eq('id', imageId);
    if (error) toast('error', errorMessage(error));
    else toast('success', 'Alt text saved.');
    refresh();
  };

  const remove = async (imageId: string, path: string) => {
    const { ok } = await confirm({
      title: 'Remove this image?',
      confirmLabel: 'Remove',
      danger: true,
    });
    if (!ok) return;
    const { error } = await sb().from('product_images').delete().eq('id', imageId);
    if (error) return toast('error', errorMessage(error));
    if (!path.startsWith('local:')) await sb().storage.from('product-images').remove([path]);
    refresh();
  };

  return (
    <Card title="Images">
      <p className="ad-muted ad-small">
        The first image is the main one. Pack shots are shown whole (never cropped). Alt text is
        required.
      </p>
      {q.isPending ? (
        <Loading />
      ) : (
        <ol className="ad-images">
          {(q.data ?? []).map((img, i, all) => (
            <li key={img.id} className="ad-image">
              <img src={imageUrl(img.path)} alt="" width={96} height={120} />
              <div className="ad-image-body">
                <TextInput
                  label={`Alt text (image ${i + 1})`}
                  defaultValue={img.alt}
                  onBlur={(e) =>
                    e.target.value !== img.alt && void updateAlt(img.id, e.target.value)
                  }
                />
                <div className="ad-row">
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={i === 0}
                    onClick={() => void move(i, -1)}
                    aria-label={`Move image ${i + 1} up`}
                  >
                    ↑ Up
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={i === all.length - 1}
                    onClick={() => void move(i, 1)}
                    aria-label={`Move image ${i + 1} down`}
                  >
                    ↓ Down
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => void remove(img.id, img.path)}
                  >
                    Remove
                  </Button>
                </div>
              </div>
            </li>
          ))}
        </ol>
      )}
      <div className="ad-upload">
        <div className="ad-field">
          <label htmlFor="ad-img-file">Add an image</label>
          <input
            id="ad-img-file"
            type="file"
            accept="image/jpeg,image/png,image/webp,image/avif"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
        </div>
        <TextInput
          label="Alt text for the new image"
          value={alt}
          onChange={(e) => setAlt(e.target.value)}
          placeholder="e.g. 5 kg pack of Bhoramdev Chakki Fresh Atta, front"
        />
        <Button
          type="button"
          variant="primary"
          busy={busy}
          disabled={!file || !alt.trim()}
          onClick={() => void upload()}
        >
          Upload image
        </Button>
      </div>
    </Card>
  );
}

/** Saved blocks → editor blocks (with client keys). Older products fall back to their text. */
function storedBlocks(productId: string, raw: unknown, description: string | null): EditorBlock[] {
  const parsed = parseStoredBlocks(raw, productId);
  if (!parsed.length) return description?.trim() ? [textBlock(description)] : [];
  return parsed.map((b) =>
    b.type === 'text'
      ? { ...b, uid: crypto.randomUUID() }
      : { ...b, caption: b.caption ?? '', uid: crypto.randomUUID() },
  );
}
