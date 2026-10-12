import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { INDIAN_STATES, stateName } from '@/lib/india';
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
  TextInput,
  useConfirm,
  useToast,
  TableScroll,
} from '../ui';

interface Form {
  id?: string;
  name: string;
  state_codes: string[];
  prefixes: string;
  fee: string;
  free_above: string;
  cod_allowed: boolean;
  is_active: boolean;
  sort_order: number;
}
const blank: Form = {
  name: '',
  state_codes: [],
  prefixes: '',
  fee: '0',
  free_above: '',
  cod_allowed: false,
  is_active: true,
  sort_order: 0,
};

export default function Zones() {
  const toast = useToast();
  const confirm = useConfirm();
  const qc = useQueryClient();
  const [edit, setEdit] = useState<Form | null>(null);
  const q = useQuery({
    queryKey: ['zones'],
    queryFn: async () => {
      const { data, error } = await sb().from('shipping_zones').select('*').order('sort_order');
      if (error) throw error;
      return data;
    },
  });

  const save = useMutation({
    mutationFn: async (f: Form) => {
      const prefixes = f.prefixes
        .split(/[\s,]+/)
        .map((p) => p.trim())
        .filter(Boolean);
      if (prefixes.some((p) => !/^[1-9]\d{0,5}$/.test(p)))
        throw new Error('PIN prefixes are 1–6 digits, e.g. 49 or 4920.');
      if (!f.name.trim() || (!prefixes.length && !f.state_codes.length))
        throw new Error('Give the zone a name and at least one state or PIN prefix.');
      const row = {
        name: f.name.trim(),
        state_codes: f.state_codes,
        pincode_prefixes: prefixes,
        flat_fee_paise: toPaise(f.fee) ?? 0,
        free_above_paise: toPaise(f.free_above),
        cod_allowed: f.cod_allowed,
        is_active: f.is_active,
        sort_order: f.sort_order,
      };
      const { error } = f.id
        ? await sb().from('shipping_zones').update(row).eq('id', f.id)
        : await sb().from('shipping_zones').insert(row);
      if (error) throw error;
    },
    onSuccess: () => {
      toast('success', 'Delivery zone saved.');
      setEdit(null);
      void qc.invalidateQueries({ queryKey: ['zones'] });
    },
    onError: (e) => toast('error', errorMessage(e)),
  });

  if (q.isPending) return <Loading />;
  if (q.isError) return <ErrorState error={q.error} retry={() => void q.refetch()} />;

  return (
    <>
      <PageHeader
        title="Delivery zones"
        subtitle="Checkout only accepts PIN codes covered by an active zone. A PIN-prefix match wins over a state match."
        actions={
          <Button variant="primary" onClick={() => setEdit({ ...blank })}>
            New zone
          </Button>
        }
      />
      <div className="ad-grid-2">
        <Card title="Zones">
          {q.data.length === 0 ? (
            <Empty title="No delivery zones yet">
              <p className="ad-muted">
                Until a zone exists, checkout tells customers delivery is being set up.
              </p>
            </Empty>
          ) : (
            <TableScroll label="Delivery zones">
              <table className="ad-table">
                <thead>
                  <tr>
                    <th scope="col">Zone</th>
                    <th scope="col">Charges</th>
                    <th scope="col">Status</th>
                    <th scope="col">
                      <span className="ad-sr">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {q.data.map((z) => (
                    <tr key={z.id}>
                      <td>
                        {z.name}
                        <div className="ad-muted ad-small">
                          {[
                            ...z.state_codes.map(stateName),
                            ...z.pincode_prefixes.map((p) => `PIN ${p}…`),
                          ].join(', ')}
                        </div>
                      </td>
                      <td>
                        {money(z.flat_fee_paise)}
                        {z.free_above_paise != null && (
                          <div className="ad-muted ad-small">
                            free above {money(z.free_above_paise)}
                          </div>
                        )}
                      </td>
                      <td>
                        <Badge value={z.is_active ? 'active' : 'inactive'} />{' '}
                        {z.cod_allowed && <Badge value="info" label="COD" />}
                      </td>
                      <td className="ad-row ad-end">
                        <Button
                          variant="ghost"
                          onClick={() =>
                            setEdit({
                              id: z.id,
                              name: z.name,
                              state_codes: z.state_codes,
                              prefixes: z.pincode_prefixes.join(', '),
                              fee: toRupees(z.flat_fee_paise) || '0',
                              free_above: toRupees(z.free_above_paise),
                              cod_allowed: z.cod_allowed,
                              is_active: z.is_active,
                              sort_order: z.sort_order,
                            })
                          }
                        >
                          Edit
                        </Button>
                        <Button
                          variant="ghost"
                          onClick={async () => {
                            const { ok } = await confirm({
                              title: `Delete “${z.name}”?`,
                              danger: true,
                              confirmLabel: 'Delete',
                            });
                            if (!ok) return;
                            const { error } = await sb()
                              .from('shipping_zones')
                              .delete()
                              .eq('id', z.id);
                            if (error) toast('error', errorMessage(error));
                            void qc.invalidateQueries({ queryKey: ['zones'] });
                          }}
                        >
                          Delete
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableScroll>
          )}
        </Card>
        {edit && (
          <Card title={edit.id ? `Edit ${edit.name}` : 'New delivery zone'}>
            <form
              className="ad-stack"
              onSubmit={(e) => {
                e.preventDefault();
                save.mutate(edit);
              }}
            >
              <TextInput
                label="Zone name"
                value={edit.name}
                onChange={(e) => setEdit({ ...edit, name: e.target.value })}
                required
              />
              <Field label="States" hint="Hold Ctrl/⌘ to select several.">
                {(id, d) => (
                  <select
                    id={id}
                    aria-describedby={d}
                    multiple
                    size={6}
                    value={edit.state_codes}
                    onChange={(e) =>
                      setEdit({
                        ...edit,
                        state_codes: [...e.target.selectedOptions].map((o) => o.value),
                      })
                    }
                  >
                    {INDIAN_STATES.map(([c, n]) => (
                      <option key={c} value={c}>
                        {n}
                      </option>
                    ))}
                  </select>
                )}
              </Field>
              <TextInput
                label="PIN code prefixes"
                value={edit.prefixes}
                onChange={(e) => setEdit({ ...edit, prefixes: e.target.value })}
                hint="Comma-separated, e.g. 49, 4920"
              />
              <div className="ad-grid-2">
                <TextInput
                  label="Delivery charge (₹)"
                  inputMode="decimal"
                  value={edit.fee}
                  onChange={(e) => setEdit({ ...edit, fee: e.target.value })}
                />
                <TextInput
                  label="Free delivery above (₹, optional)"
                  inputMode="decimal"
                  value={edit.free_above}
                  onChange={(e) => setEdit({ ...edit, free_above: e.target.value })}
                />
              </div>
              <TextInput
                label="Priority (lower first)"
                type="number"
                value={edit.sort_order}
                onChange={(e) => setEdit({ ...edit, sort_order: Number(e.target.value) })}
              />
              <Checkbox
                label="Cash on delivery allowed in this zone"
                hint="COD must also be switched on in Settings → Checkout."
                checked={edit.cod_allowed}
                onChange={(e) => setEdit({ ...edit, cod_allowed: e.target.checked })}
              />
              <Checkbox
                label="Active"
                checked={edit.is_active}
                onChange={(e) => setEdit({ ...edit, is_active: e.target.checked })}
              />
              <div className="ad-row">
                <Button type="submit" variant="primary" busy={save.isPending}>
                  Save zone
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
