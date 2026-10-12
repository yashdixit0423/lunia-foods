import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { slugify } from '../format';
import { errorMessage, sb } from '../supabase';
import {
  Badge,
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
  TableScroll,
} from '../ui';

interface Cat {
  id?: string;
  name: string;
  slug: string;
  parent_id: string | null;
  description: string | null;
  image_path: string | null;
  image_alt: string | null;
  sort_order: number;
  is_active: boolean;
  seo_title: string | null;
  seo_description: string | null;
}
const blank: Cat = {
  name: '',
  slug: '',
  parent_id: null,
  description: '',
  image_path: '',
  image_alt: '',
  sort_order: 0,
  is_active: false,
  seo_title: '',
  seo_description: '',
};

export default function Categories() {
  const toast = useToast();
  const confirm = useConfirm();
  const qc = useQueryClient();
  const [edit, setEdit] = useState<Cat | null>(null);
  const q = useQuery({
    queryKey: ['categories-admin'],
    queryFn: async () => {
      const { data, error } = await sb()
        .from('categories')
        .select('*, products(count)')
        .order('sort_order');
      if (error) throw error;
      return data;
    },
  });

  const save = useMutation({
    mutationFn: async (c: Cat) => {
      if (!c.name.trim() || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(c.slug))
        throw new Error('Name and a valid slug are required.');
      if (c.image_path && !c.image_alt?.trim())
        throw new Error('Alt text is required when an image is set.');
      const row = {
        ...c,
        description: c.description || null,
        image_path: c.image_path || null,
        image_alt: c.image_alt || null,
        seo_title: c.seo_title || null,
        seo_description: c.seo_description || null,
      };
      const { error } = c.id
        ? await sb().from('categories').update(row).eq('id', c.id)
        : await sb().from('categories').insert(row);
      if (error) throw error;
    },
    onSuccess: () => {
      toast('success', 'Category saved.');
      setEdit(null);
      void qc.invalidateQueries({ queryKey: ['categories-admin'] });
    },
    onError: (e) => toast('error', errorMessage(e)),
  });

  const remove = async (c: { id: string; name: string }) => {
    const { ok } = await confirm({
      title: `Delete “${c.name}”?`,
      body: 'Products in it keep existing but lose their category. Consider making it inactive instead.',
      danger: true,
      confirmLabel: 'Delete',
    });
    if (!ok) return;
    const { error } = await sb().from('categories').delete().eq('id', c.id);
    if (error) toast('error', errorMessage(error));
    else void qc.invalidateQueries({ queryKey: ['categories-admin'] });
  };

  if (q.isPending) return <Loading />;
  if (q.isError) return <ErrorState error={q.error} retry={() => void q.refetch()} />;
  const parents = q.data.filter((c) => !c.parent_id && c.id !== edit?.id);

  return (
    <>
      <PageHeader
        title="Categories"
        subtitle="Inactive categories show as “Coming soon” and are hidden from search engines."
        actions={
          <Button variant="primary" onClick={() => setEdit({ ...blank })}>
            New category
          </Button>
        }
      />
      <div className="ad-grid-2">
        <Card title="All categories">
          <TableScroll label="Categories">
            <table className="ad-table">
              <thead>
                <tr>
                  <th scope="col">Name</th>
                  <th scope="col">Status</th>
                  <th scope="col" className="num">
                    Products
                  </th>
                  <th scope="col">
                    <span className="ad-sr">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {q.data.map((c) => (
                  <tr key={c.id}>
                    <td>
                      {c.parent_id && '↳ '}
                      {c.name}
                      <div className="ad-muted ad-small">/category/{c.slug}</div>
                    </td>
                    <td>
                      <Badge value={c.is_active ? 'active' : 'inactive'} />
                    </td>
                    <td className="num tabular">
                      {(c.products as unknown as { count: number }[])[0]?.count ?? 0}
                    </td>
                    <td className="ad-row ad-end">
                      <Button variant="ghost" onClick={() => setEdit({ ...blank, ...c })}>
                        Edit
                      </Button>
                      <Button variant="ghost" onClick={() => void remove(c)}>
                        Delete
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableScroll>
        </Card>
        {edit && (
          <Card title={edit.id ? `Edit ${edit.name}` : 'New category'}>
            <form
              className="ad-stack"
              onSubmit={(e) => {
                e.preventDefault();
                save.mutate(edit);
              }}
            >
              <TextInput
                label="Name"
                value={edit.name}
                onChange={(e) =>
                  setEdit({
                    ...edit,
                    name: e.target.value,
                    ...(edit.id ? {} : { slug: slugify(e.target.value) }),
                  })
                }
                required
              />
              <TextInput
                label="Slug"
                value={edit.slug}
                onChange={(e) => setEdit({ ...edit, slug: e.target.value })}
                hint={`/category/${edit.slug}`}
              />
              <SelectInput
                label="Parent (one level)"
                value={edit.parent_id ?? ''}
                onChange={(e) => setEdit({ ...edit, parent_id: e.target.value || null })}
              >
                <option value="">— top level —</option>
                {parents.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </SelectInput>
              <TextArea
                label="Description"
                rows={3}
                value={edit.description ?? ''}
                onChange={(e) => setEdit({ ...edit, description: e.target.value })}
              />
              <TextInput
                label="Image"
                value={edit.image_path ?? ''}
                onChange={(e) => setEdit({ ...edit, image_path: e.target.value })}
                hint="A storage path in product-images, or local:<image-slug>."
              />
              <TextInput
                label="Image alt text"
                value={edit.image_alt ?? ''}
                onChange={(e) => setEdit({ ...edit, image_alt: e.target.value })}
              />
              <TextInput
                label="Sort order"
                type="number"
                value={edit.sort_order}
                onChange={(e) => setEdit({ ...edit, sort_order: Number(e.target.value) })}
              />
              <TextInput
                label="SEO title"
                maxLength={70}
                value={edit.seo_title ?? ''}
                onChange={(e) => setEdit({ ...edit, seo_title: e.target.value })}
              />
              <TextArea
                label="SEO description"
                rows={2}
                maxLength={160}
                value={edit.seo_description ?? ''}
                onChange={(e) => setEdit({ ...edit, seo_description: e.target.value })}
              />
              <Checkbox
                label="Active (visible in the shop)"
                checked={edit.is_active}
                onChange={(e) => setEdit({ ...edit, is_active: e.target.checked })}
              />
              <div className="ad-row">
                <Button type="submit" variant="primary" busy={save.isPending}>
                  Save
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
