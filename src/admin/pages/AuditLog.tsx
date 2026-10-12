import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { dateTime } from '../format';
import { sb } from '../supabase';
import { Empty, ErrorState, Loading, PageHeader, SelectInput, TableScroll } from '../ui';

const ENTITIES = [
  '',
  'orders',
  'products',
  'product_variants',
  'inventory',
  'product_images',
  'categories',
  'coupons',
  'site_settings',
  'policy_pages',
  'recipes',
  'reviews',
  'enquiries',
  'shipping_zones',
  'user_roles',
];

/** Which top-level fields changed between before/after. */
function changed(before: unknown, after: unknown): string[] {
  const b = (before ?? {}) as Record<string, unknown>;
  const a = (after ?? {}) as Record<string, unknown>;
  return [...new Set([...Object.keys(b), ...Object.keys(a)])].filter(
    (k) => k !== 'updated_at' && JSON.stringify(b[k]) !== JSON.stringify(a[k]),
  );
}

export default function AuditLog() {
  const [entity, setEntity] = useState('');
  const q = useQuery({
    queryKey: ['audit', entity],
    queryFn: async () => {
      let query = sb().from('audit_logs').select('*').order('id', { ascending: false }).limit(150);
      if (entity) query = query.eq('entity', entity);
      const { data, error } = await query;
      if (error) throw error;
      return data;
    },
  });
  return (
    <>
      <PageHeader
        title="Audit log"
        subtitle="Every change made in the admin, with who made it and what changed. Read-only."
      />
      <div className="ad-filters">
        <SelectInput label="Area" value={entity} onChange={(e) => setEntity(e.target.value)}>
          {ENTITIES.map((e) => (
            <option key={e} value={e}>
              {e ? e.replace(/_/g, ' ') : 'All'}
            </option>
          ))}
        </SelectInput>
      </div>
      {q.isPending ? (
        <Loading />
      ) : q.isError ? (
        <ErrorState error={q.error} retry={() => void q.refetch()} />
      ) : q.data.length === 0 ? (
        <Empty title="No changes recorded yet" />
      ) : (
        <TableScroll label="Audit log">
          <table className="ad-table">
            <thead>
              <tr>
                <th scope="col">When</th>
                <th scope="col">Who</th>
                <th scope="col">What</th>
                <th scope="col">Changed</th>
              </tr>
            </thead>
            <tbody>
              {q.data.map((a) => (
                <tr key={a.id}>
                  <td className="ad-small">{dateTime(a.created_at)}</td>
                  <td className="ad-small">{a.actor_email ?? 'system'}</td>
                  <td>
                    {a.action} · {a.entity.replace(/_/g, ' ')}
                    {a.note && <div className="ad-muted ad-small">“{a.note}”</div>}
                  </td>
                  <td className="ad-small">
                    {changed(a.before, a.after).slice(0, 6).join(', ')}
                    <details>
                      <summary>Details</summary>
                      <pre className="ad-json">
                        {JSON.stringify({ before: a.before, after: a.after }, null, 2)}
                      </pre>
                    </details>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>
      )}
    </>
  );
}
