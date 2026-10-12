import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { money, toPaise, toRupees } from '../format';
import { errorMessage, sb } from '../supabase';
import {
  Badge,
  Button,
  Card,
  Checkbox,
  Empty,
  ErrorState,
  Field,
  Loading,
  PageHeader,
  SelectInput,
  TextInput,
  useToast,
  TableScroll,
} from '../ui';

interface Form {
  id?: string;
  code: string;
  type: 'percent' | 'fixed';
  value: string; // percent number or rupees
  min_order: string;
  max_discount: string;
  starts_at: string;
  ends_at: string;
  usage_limit: string;
  per_customer_limit: string;
  eligible_category_ids: string[];
  eligible_product_ids: string[];
  is_active: boolean;
}
const blank: Form = {
  code: '',
  type: 'percent',
  value: '',
  min_order: '',
  max_discount: '',
  starts_at: '',
  ends_at: '',
  usage_limit: '',
  per_customer_limit: '',
  eligible_category_ids: [],
  eligible_product_ids: [],
  is_active: true,
};
const toLocal = (iso: string | null) =>
  iso
    ? new Date(new Date(iso).getTime() - new Date().getTimezoneOffset() * 60e3)
        .toISOString()
        .slice(0, 16)
    : '';

export default function Coupons() {
  const toast = useToast();
  const qc = useQueryClient();
  const [edit, setEdit] = useState<Form | null>(null);
  const [nowRef] = useState(() => Date.now());

  const q = useQuery({
    queryKey: ['coupons'],
    queryFn: async () => {
      const [c, r, cats, prods] = await Promise.all([
        sb().from('coupons').select('*').order('created_at', { ascending: false }),
        sb().from('coupon_redemptions').select('coupon_id, status'),
        sb().from('categories').select('id, name').order('sort_order'),
        sb().from('products').select('id, name').neq('status', 'archived').order('name'),
      ]);
      for (const x of [c, r, cats, prods]) if (x.error) throw x.error;
      const uses = new Map<string, number>();
      for (const red of r.data ?? [])
        if (red.status !== 'released') uses.set(red.coupon_id, (uses.get(red.coupon_id) ?? 0) + 1);
      return { coupons: c.data ?? [], uses, cats: cats.data ?? [], prods: prods.data ?? [] };
    },
  });

  const save = useMutation({
    mutationFn: async (f: Form) => {
      const code = f.code.trim().toUpperCase();
      if (!/^[A-Z0-9_-]{3,30}$/.test(code)) throw new Error('Code: 3–30 letters, numbers, - or _.');
      const value = f.type === 'percent' ? Number(f.value) : toPaise(f.value);
      if (
        !value ||
        value <= 0 ||
        (f.type === 'percent' && (value > 100 || !Number.isInteger(value)))
      )
        throw new Error(
          f.type === 'percent'
            ? 'Percent must be a whole number 1–100.'
            : 'Enter the discount in rupees.',
        );
      const row = {
        code,
        type: f.type,
        value,
        min_order_paise: toPaise(f.min_order) ?? 0,
        max_discount_paise: toPaise(f.max_discount),
        starts_at: f.starts_at ? new Date(f.starts_at).toISOString() : null,
        ends_at: f.ends_at ? new Date(f.ends_at).toISOString() : null,
        usage_limit: f.usage_limit ? Number(f.usage_limit) : null,
        per_customer_limit: f.per_customer_limit ? Number(f.per_customer_limit) : null,
        eligible_category_ids: f.eligible_category_ids,
        eligible_product_ids: f.eligible_product_ids,
        is_active: f.is_active,
      };
      const { error } = f.id
        ? await sb().from('coupons').update(row).eq('id', f.id)
        : await sb().from('coupons').insert(row);
      if (error) throw error;
    },
    onSuccess: () => {
      toast('success', 'Coupon saved. Discounts are always validated by the server at checkout.');
      setEdit(null);
      void qc.invalidateQueries({ queryKey: ['coupons'] });
    },
    onError: (e) => toast('error', errorMessage(e)),
  });

  if (q.isPending) return <Loading />;
  if (q.isError) return <ErrorState error={q.error} retry={() => void q.refetch()} />;
  // Captured once per visit (render must stay pure).
  const now = nowRef;

  return (
    <>
      <PageHeader
        title="Coupons"
        actions={
          <Button variant="primary" onClick={() => setEdit({ ...blank })}>
            New coupon
          </Button>
        }
      />
      <div className="ad-grid-2">
        <Card title="All coupons">
          {q.data.coupons.length === 0 ? (
            <Empty title="No coupons yet" />
          ) : (
            <TableScroll label="Coupons">
              <table className="ad-table">
                <thead>
                  <tr>
                    <th scope="col">Code</th>
                    <th scope="col">Discount</th>
                    <th scope="col">Status</th>
                    <th scope="col" className="num">
                      Used
                    </th>
                    <th scope="col">
                      <span className="ad-sr">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {q.data.coupons.map((c) => {
                    const expired = c.ends_at && new Date(c.ends_at).getTime() < now;
                    return (
                      <tr key={c.id}>
                        <td>{c.code}</td>
                        <td>
                          {c.type === 'percent' ? `${c.value}%` : money(c.value)}
                          <div className="ad-muted ad-small">
                            {c.min_order_paise > 0 && `min ${money(c.min_order_paise)} · `}
                            {c.max_discount_paise && `max ${money(c.max_discount_paise)}`}
                          </div>
                        </td>
                        <td>
                          <Badge
                            value={!c.is_active ? 'inactive' : expired ? 'expired' : 'active'}
                          />
                        </td>
                        <td className="num tabular">
                          {q.data.uses.get(c.id) ?? 0}
                          {c.usage_limit && ` / ${c.usage_limit}`}
                        </td>
                        <td>
                          <Button
                            variant="ghost"
                            onClick={() =>
                              setEdit({
                                id: c.id,
                                code: c.code,
                                type: c.type,
                                value: c.type === 'percent' ? String(c.value) : toRupees(c.value),
                                min_order: c.min_order_paise ? toRupees(c.min_order_paise) : '',
                                max_discount: toRupees(c.max_discount_paise),
                                starts_at: toLocal(c.starts_at),
                                ends_at: toLocal(c.ends_at),
                                usage_limit: c.usage_limit?.toString() ?? '',
                                per_customer_limit: c.per_customer_limit?.toString() ?? '',
                                eligible_category_ids: c.eligible_category_ids,
                                eligible_product_ids: c.eligible_product_ids,
                                is_active: c.is_active,
                              })
                            }
                          >
                            Edit
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </TableScroll>
          )}
        </Card>
        {edit && (
          <Card title={edit.id ? `Edit ${edit.code}` : 'New coupon'}>
            <form
              className="ad-stack"
              onSubmit={(e) => {
                e.preventDefault();
                save.mutate(edit);
              }}
            >
              <TextInput
                label="Code"
                value={edit.code}
                onChange={(e) => setEdit({ ...edit, code: e.target.value.toUpperCase() })}
                required
              />
              <div className="ad-grid-2">
                <SelectInput
                  label="Type"
                  value={edit.type}
                  onChange={(e) => setEdit({ ...edit, type: e.target.value as Form['type'] })}
                >
                  <option value="percent">Percentage</option>
                  <option value="fixed">Fixed amount</option>
                </SelectInput>
                <TextInput
                  label={edit.type === 'percent' ? 'Percent off' : 'Amount off (₹)'}
                  inputMode="decimal"
                  value={edit.value}
                  onChange={(e) => setEdit({ ...edit, value: e.target.value })}
                  required
                />
                <TextInput
                  label="Minimum order (₹)"
                  inputMode="decimal"
                  value={edit.min_order}
                  onChange={(e) => setEdit({ ...edit, min_order: e.target.value })}
                />
                <TextInput
                  label="Maximum discount (₹)"
                  inputMode="decimal"
                  value={edit.max_discount}
                  onChange={(e) => setEdit({ ...edit, max_discount: e.target.value })}
                />
                <TextInput
                  label="Starts"
                  type="datetime-local"
                  value={edit.starts_at}
                  onChange={(e) => setEdit({ ...edit, starts_at: e.target.value })}
                />
                <TextInput
                  label="Ends"
                  type="datetime-local"
                  value={edit.ends_at}
                  onChange={(e) => setEdit({ ...edit, ends_at: e.target.value })}
                />
                <TextInput
                  label="Total uses allowed"
                  type="number"
                  min={1}
                  value={edit.usage_limit}
                  onChange={(e) => setEdit({ ...edit, usage_limit: e.target.value })}
                />
                <TextInput
                  label="Uses per customer"
                  type="number"
                  min={1}
                  value={edit.per_customer_limit}
                  onChange={(e) => setEdit({ ...edit, per_customer_limit: e.target.value })}
                />
              </div>
              <Field
                label="Only for these categories (optional)"
                hint="Hold Ctrl/⌘ to select several. Leave empty for all."
              >
                {(id, d) => (
                  <select
                    id={id}
                    aria-describedby={d}
                    multiple
                    size={4}
                    value={edit.eligible_category_ids}
                    onChange={(e) =>
                      setEdit({
                        ...edit,
                        eligible_category_ids: [...e.target.selectedOptions].map((o) => o.value),
                      })
                    }
                  >
                    {q.data.cats.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                )}
              </Field>
              <Field label="Only for these products (optional)">
                {(id) => (
                  <select
                    id={id}
                    multiple
                    size={4}
                    value={edit.eligible_product_ids}
                    onChange={(e) =>
                      setEdit({
                        ...edit,
                        eligible_product_ids: [...e.target.selectedOptions].map((o) => o.value),
                      })
                    }
                  >
                    {q.data.prods.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                )}
              </Field>
              <Checkbox
                label="Active"
                checked={edit.is_active}
                onChange={(e) => setEdit({ ...edit, is_active: e.target.checked })}
              />
              <div className="ad-row">
                <Button type="submit" variant="primary" busy={save.isPending}>
                  Save coupon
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
