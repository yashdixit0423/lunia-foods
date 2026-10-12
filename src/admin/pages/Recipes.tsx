import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { PUBLIC_SUPABASE_URL } from 'astro:env/client';
import { slugify } from '../format';
import { errorMessage, sb } from '../supabase';
import {
  Badge,
  Button,
  Card,
  Empty,
  ErrorState,
  Loading,
  PageHeader,
  SelectInput,
  TextArea,
  TextInput,
  useConfirm,
  useToast,
} from '../ui';

interface Form {
  id?: string;
  slug: string;
  title: string;
  summary: string;
  image_path: string;
  image_alt: string;
  prep_minutes: string;
  cook_minutes: string;
  servings: string;
  ingredients: string; // "qty | item" per line
  steps: string; // one per line
  status: 'draft' | 'published' | 'archived';
}
const blank: Form = {
  slug: '',
  title: '',
  summary: '',
  image_path: '',
  image_alt: '',
  prep_minutes: '',
  cook_minutes: '',
  servings: '',
  ingredients: '',
  steps: '',
  status: 'draft',
};
const intOrNull = (s: string) => (s.trim() === '' ? null : Math.max(0, Math.floor(Number(s))));

export default function Recipes() {
  const toast = useToast();
  const confirm = useConfirm();
  const qc = useQueryClient();
  const [edit, setEdit] = useState<Form | null>(null);
  const [uploading, setUploading] = useState(false);
  const q = useQuery({
    queryKey: ['recipes'],
    queryFn: async () => {
      const { data, error } = await sb()
        .from('recipes')
        .select('*')
        .order('updated_at', { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  const save = useMutation({
    mutationFn: async (f: Form) => {
      if (!f.title.trim() || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(f.slug))
        throw new Error('Title and a valid slug are required.');
      if (f.image_path && !f.image_alt.trim()) throw new Error('Add alt text for the image.');
      const ingredients = f.ingredients
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean)
        .map((l) => {
          const [a, b] = l.split('|').map((x) => x.trim());
          return b ? { quantity: a, item: b } : { item: a };
        });
      const steps = f.steps
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean);
      if (f.status === 'published' && (!ingredients.length || !steps.length))
        throw new Error('Add ingredients and steps before publishing.');
      const row = {
        slug: f.slug,
        title: f.title.trim(),
        summary: f.summary || null,
        image_path: f.image_path || null,
        image_alt: f.image_alt || null,
        prep_minutes: intOrNull(f.prep_minutes),
        cook_minutes: intOrNull(f.cook_minutes),
        servings: intOrNull(f.servings),
        ingredients,
        steps,
        status: f.status,
        published_at: f.status === 'published' ? new Date().toISOString() : null,
      };
      const { error } = f.id
        ? await sb().from('recipes').update(row).eq('id', f.id)
        : await sb().from('recipes').insert(row);
      if (error) throw error;
    },
    onSuccess: () => {
      toast('success', 'Recipe saved.');
      setEdit(null);
      void qc.invalidateQueries({ queryKey: ['recipes'] });
    },
    onError: (e) => toast('error', errorMessage(e)),
  });

  const upload = async (file: File) => {
    if (!edit) return;
    if (file.size > 5 * 1024 * 1024 || !/^image\/(jpeg|png|webp|avif)$/.test(file.type))
      return toast('error', 'Use a JPEG/PNG/WebP/AVIF under 5 MB.');
    setUploading(true);
    const path = `recipes/${crypto.randomUUID()}.${file.type.split('/')[1]}`;
    const { error } = await sb()
      .storage.from('media')
      .upload(path, file, { contentType: file.type });
    setUploading(false);
    if (error) return toast('error', errorMessage(error));
    setEdit({ ...edit, image_path: path });
  };

  if (q.isPending) return <Loading />;
  if (q.isError) return <ErrorState error={q.error} retry={() => void q.refetch()} />;

  return (
    <>
      <PageHeader
        title="Recipes"
        subtitle="Published recipes appear on the homepage (“Food inspiration”) and at /recipes/…"
        actions={
          <Button variant="primary" onClick={() => setEdit({ ...blank })}>
            New recipe
          </Button>
        }
      />
      <div className="ad-grid-2">
        <Card title="All recipes">
          {q.data.length === 0 ? (
            <Empty title="No recipes yet" />
          ) : (
            <ul className="ad-list">
              {q.data.map((r) => (
                <li key={r.id} className="ad-row ad-between">
                  <span>
                    {r.title} <Badge value={r.status} />
                  </span>
                  <span className="ad-row">
                    <Button
                      variant="ghost"
                      onClick={() =>
                        setEdit({
                          id: r.id,
                          slug: r.slug,
                          title: r.title,
                          summary: r.summary ?? '',
                          image_path: r.image_path ?? '',
                          image_alt: r.image_alt ?? '',
                          prep_minutes: r.prep_minutes?.toString() ?? '',
                          cook_minutes: r.cook_minutes?.toString() ?? '',
                          servings: r.servings?.toString() ?? '',
                          ingredients: (
                            (r.ingredients as { quantity?: string; item: string }[]) ?? []
                          )
                            .map((i) => (i.quantity ? `${i.quantity} | ${i.item}` : i.item))
                            .join('\n'),
                          steps: ((r.steps as string[]) ?? []).join('\n'),
                          status: r.status,
                        })
                      }
                    >
                      Edit
                    </Button>
                    <Button
                      variant="ghost"
                      onClick={async () => {
                        const { ok } = await confirm({
                          title: `Delete “${r.title}”?`,
                          danger: true,
                          confirmLabel: 'Delete',
                        });
                        if (!ok) return;
                        const { error } = await sb().from('recipes').delete().eq('id', r.id);
                        if (error) toast('error', errorMessage(error));
                        void qc.invalidateQueries({ queryKey: ['recipes'] });
                      }}
                    >
                      Delete
                    </Button>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
        {edit && (
          <Card title={edit.id ? `Edit ${edit.title}` : 'New recipe'}>
            <form
              className="ad-stack"
              onSubmit={(e) => {
                e.preventDefault();
                save.mutate(edit);
              }}
            >
              <TextInput
                label="Title"
                value={edit.title}
                onChange={(e) =>
                  setEdit({
                    ...edit,
                    title: e.target.value,
                    ...(edit.id ? {} : { slug: slugify(e.target.value) }),
                  })
                }
              />
              <TextInput
                label="Slug"
                value={edit.slug}
                onChange={(e) => setEdit({ ...edit, slug: e.target.value })}
                hint={`/recipes/${edit.slug}`}
              />
              <TextArea
                label="Summary"
                rows={2}
                value={edit.summary}
                onChange={(e) => setEdit({ ...edit, summary: e.target.value })}
              />
              <div className="ad-field">
                <label htmlFor="rc-img">Image</label>
                <input
                  id="rc-img"
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/avif"
                  onChange={(e) => e.target.files?.[0] && void upload(e.target.files[0])}
                />
                {uploading && <p className="ad-hint">Uploading…</p>}
                {edit.image_path && (
                  <img
                    src={`${PUBLIC_SUPABASE_URL}/storage/v1/object/public/media/${edit.image_path}`}
                    alt=""
                    width={160}
                    height={120}
                    className="ad-thumb"
                  />
                )}
              </div>
              <TextInput
                label="Image alt text"
                value={edit.image_alt}
                onChange={(e) => setEdit({ ...edit, image_alt: e.target.value })}
              />
              <div className="ad-grid-3">
                <TextInput
                  label="Prep (min)"
                  type="number"
                  min={0}
                  value={edit.prep_minutes}
                  onChange={(e) => setEdit({ ...edit, prep_minutes: e.target.value })}
                />
                <TextInput
                  label="Cook (min)"
                  type="number"
                  min={0}
                  value={edit.cook_minutes}
                  onChange={(e) => setEdit({ ...edit, cook_minutes: e.target.value })}
                />
                <TextInput
                  label="Serves"
                  type="number"
                  min={1}
                  value={edit.servings}
                  onChange={(e) => setEdit({ ...edit, servings: e.target.value })}
                />
              </div>
              <TextArea
                label="Ingredients"
                rows={6}
                value={edit.ingredients}
                onChange={(e) => setEdit({ ...edit, ingredients: e.target.value })}
                hint="One per line. Optional quantity first: 2 cups | Bhoramdev Chakki Fresh Atta"
              />
              <TextArea
                label="Method"
                rows={6}
                value={edit.steps}
                onChange={(e) => setEdit({ ...edit, steps: e.target.value })}
                hint="One step per line."
              />
              <SelectInput
                label="Status"
                value={edit.status}
                onChange={(e) => setEdit({ ...edit, status: e.target.value as Form['status'] })}
              >
                <option value="draft">Draft</option>
                <option value="published">Published</option>
                <option value="archived">Archived</option>
              </SelectInput>
              <div className="ad-row">
                <Button type="submit" variant="primary" busy={save.isPending}>
                  Save recipe
                </Button>
                <Button type="button" variant="ghost" onClick={() => setEdit(null)}>
                  Cancel
                </Button>
              </div>
            </form>
          </Card>
        )}
      </div>
    </>
  );
}
