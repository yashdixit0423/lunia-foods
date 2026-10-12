import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { dateTime } from '../format';
import { errorMessage, sb } from '../supabase';
import {
  Badge,
  Button,
  Empty,
  ErrorState,
  Loading,
  PageHeader,
  SelectInput,
  useToast,
} from '../ui';

type Status = 'pending' | 'approved' | 'rejected';

/** Only approved reviews are ever shown on the site. Nothing here creates or edits review text. */
export default function Reviews() {
  const toast = useToast();
  const qc = useQueryClient();
  const [status, setStatus] = useState<Status>('pending');
  const q = useQuery({
    queryKey: ['reviews', status],
    queryFn: async () => {
      const { data, error } = await sb()
        .from('reviews')
        .select('*, product:products(name, slug)')
        .eq('status', status)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data;
    },
  });
  const moderate = useMutation({
    mutationFn: async ({ id, to }: { id: string; to: Status }) => {
      const { error } = await sb().from('reviews').update({ status: to }).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast('success', 'Review updated.');
      void qc.invalidateQueries({ queryKey: ['reviews'] });
    },
    onError: (e) => toast('error', errorMessage(e)),
  });

  return (
    <>
      <PageHeader
        title="Reviews"
        subtitle="Approve only genuine reviews. Approved reviews appear on the product page and homepage."
      />
      <div className="ad-filters">
        <SelectInput
          label="Show"
          value={status}
          onChange={(e) => setStatus(e.target.value as Status)}
        >
          <option value="pending">Waiting for moderation</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
        </SelectInput>
      </div>
      {q.isPending ? (
        <Loading />
      ) : q.isError ? (
        <ErrorState error={q.error} retry={() => void q.refetch()} />
      ) : q.data.length === 0 ? (
        <Empty title="Nothing here" />
      ) : (
        <ul className="ad-cards">
          {q.data.map((r) => (
            <li key={r.id} className="ad-card">
              <div className="ad-row ad-between">
                <span>
                  <strong>{r.author_name}</strong> on {r.product?.name ?? 'a product'} ·{' '}
                  {'★'.repeat(r.rating)}
                  <span className="ad-sr"> {r.rating} out of 5</span>
                </span>
                <span className="ad-row">
                  {r.is_verified_purchase && <Badge value="approved" label="verified purchase" />}
                  <span className="ad-muted ad-small">{dateTime(r.created_at)}</span>
                </span>
              </div>
              {r.title && (
                <p>
                  <strong>{r.title}</strong>
                </p>
              )}
              <p className="ad-message">{r.body}</p>
              <div className="ad-row">
                {r.status !== 'approved' && (
                  <Button
                    variant="primary"
                    onClick={() => moderate.mutate({ id: r.id, to: 'approved' })}
                  >
                    Approve
                  </Button>
                )}
                {r.status !== 'rejected' && (
                  <Button
                    variant="ghost"
                    onClick={() => moderate.mutate({ id: r.id, to: 'rejected' })}
                  >
                    Reject
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
