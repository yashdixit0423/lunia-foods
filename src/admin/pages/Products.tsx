import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router';
import { money } from '../format';
import { sb } from '../supabase';
import {
  Badge,
  Empty,
  ErrorState,
  Loading,
  PageHeader,
  SelectInput,
  TextInput,
  TableScroll,
} from '../ui';

export default function Products() {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const q = useQuery({
    queryKey: ['products', status],
    queryFn: async () => {
      let query = sb()
        .from('products')
        .select(
          'id, slug, name, status, data_verified, is_featured, updated_at, category:categories(name), variants:product_variants(id, label, price_paise, is_active, inventory(on_hand, reserved, low_stock_threshold))',
        )
        .order('updated_at', { ascending: false });
      if (status) query = query.eq('status', status as 'draft' | 'published' | 'archived');
      const { data, error } = await query;
      if (error) throw error;
      return data;
    },
  });
  const rows = (q.data ?? []).filter(
    (p) => !search || `${p.name} ${p.slug}`.toLowerCase().includes(search.toLowerCase()),
  );

  return (
    <>
      <PageHeader
        title="Products"
        subtitle="Products are visible to customers only when published, and they can only be published once “Data verified” is ticked."
        actions={
          <Link to="/products/new" className="ad-btn ad-btn-primary">
            New product
          </Link>
        }
      />
      <div className="ad-filters">
        <TextInput
          label="Search"
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Name or slug"
        />
        <SelectInput label="Status" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All</option>
          <option value="published">Published</option>
          <option value="draft">Draft</option>
          <option value="archived">Archived</option>
        </SelectInput>
      </div>
      {q.isPending ? (
        <Loading />
      ) : q.isError ? (
        <ErrorState error={q.error} retry={() => void q.refetch()} />
      ) : rows.length === 0 ? (
        <Empty title="No products match">
          <Link to="/products/new">Create a product</Link>
        </Empty>
      ) : (
        <TableScroll label="Products">
          <table className="ad-table">
            <thead>
              <tr>
                <th scope="col">Product</th>
                <th scope="col">Status</th>
                <th scope="col">Pack sizes</th>
                <th scope="col" className="num">
                  Stock
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => {
                const active = p.variants.filter((v) => v.is_active);
                const prices = active.map((v) => v.price_paise);
                const stock = p.variants.reduce(
                  (n, v) =>
                    n + Math.max(0, (v.inventory?.on_hand ?? 0) - (v.inventory?.reserved ?? 0)),
                  0,
                );
                const low = p.variants.some(
                  (v) =>
                    v.inventory &&
                    v.inventory.on_hand - v.inventory.reserved <= v.inventory.low_stock_threshold,
                );
                return (
                  <tr key={p.id}>
                    <td>
                      <Link to={`/products/${p.id}`}>{p.name}</Link>
                      <div className="ad-muted ad-small">
                        {p.category?.name ?? 'No category'} · /product/{p.slug}
                      </div>
                    </td>
                    <td>
                      <Badge value={p.status} />{' '}
                      {!p.data_verified && <Badge value="draft" label="unverified" />}
                      {p.is_featured && <Badge value="info" label="featured" />}
                    </td>
                    <td className="tabular">
                      {active.length}{' '}
                      {prices.length > 0 && (
                        <span className="ad-muted">
                          · {money(Math.min(...prices))}
                          {prices.length > 1 && `–${money(Math.max(...prices))}`}
                        </span>
                      )}
                    </td>
                    <td className="num tabular">
                      {stock} {low && <Badge value="pending" label="low" />}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </TableScroll>
      )}
    </>
  );
}
