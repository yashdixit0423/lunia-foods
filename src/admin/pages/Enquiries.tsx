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
  TextArea,
  useToast,
} from '../ui';

type Status = 'new' | 'replied' | 'closed';

export default function Enquiries() {
  const toast = useToast();
  const qc = useQueryClient();
  const [status, setStatus] = useState<Status | ''>('new');
  const [notes, setNotes] = useState<Record<string, string>>({});
  const q = useQuery({
    queryKey: ['enquiries', status],
    queryFn: async () => {
      let query = sb()
        .from('enquiries')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(100);
      if (status) query = query.eq('status', status);
      const { data, error } = await query;
      if (error) throw error;
      return data;
    },
  });
  const update = useMutation({
    mutationFn: async (v: { id: string; status?: Status; admin_notes?: string }) => {
      const { id, ...patch } = v;
      const { error } = await sb().from('enquiries').update(patch).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast('success', 'Enquiry updated.');
      void qc.invalidateQueries({ queryKey: ['enquiries'] });
    },
    onError: (e) => toast('error', errorMessage(e)),
  });

  return (
    <>
      <PageHeader
        title="Enquiries"
        subtitle="Messages from the contact form. Reply by email or phone, then mark them replied."
      />
      <div className="ad-filters">
        <SelectInput
          label="Status"
          value={status}
          onChange={(e) => setStatus(e.target.value as Status | '')}
        >
          <option value="new">New</option>
          <option value="replied">Replied</option>
          <option value="closed">Closed</option>
          <option value="">All</option>
        </SelectInput>
      </div>
      {q.isPending ? (
        <Loading />
      ) : q.isError ? (
        <ErrorState error={q.error} retry={() => void q.refetch()} />
      ) : q.data.length === 0 ? (
        <Empty title="No enquiries here" />
      ) : (
        <ul className="ad-cards">
          {q.data.map((e) => (
            <li key={e.id} className="ad-card">
              <div className="ad-row ad-between">
                <strong>{e.name}</strong>
                <span className="ad-row">
                  <Badge value={e.status} />{' '}
                  <span className="ad-muted ad-small">{dateTime(e.created_at)}</span>
                </span>
              </div>
              <p className="ad-small">
                {e.email && <a href={`mailto:${e.email}`}>{e.email}</a>}{' '}
                {e.phone && <a href={`tel:+91${e.phone}`}>+91 {e.phone}</a>}
              </p>
              <p className="ad-message">{e.message}</p>
              <TextArea
                label="Internal notes"
                rows={2}
                value={notes[e.id] ?? e.admin_notes ?? ''}
                onChange={(ev) => setNotes({ ...notes, [e.id]: ev.target.value })}
              />
              <div className="ad-row">
                {notes[e.id] !== undefined && notes[e.id] !== (e.admin_notes ?? '') && (
                  <Button
                    onClick={() => update.mutate({ id: e.id, admin_notes: notes[e.id] ?? '' })}
                  >
                    Save notes
                  </Button>
                )}
                {e.status !== 'replied' && (
                  <Button
                    variant="primary"
                    onClick={() => update.mutate({ id: e.id, status: 'replied' })}
                  >
                    Mark replied
                  </Button>
                )}
                {e.status !== 'closed' && (
                  <Button
                    variant="ghost"
                    onClick={() => update.mutate({ id: e.id, status: 'closed' })}
                  >
                    Close
                  </Button>
                )}
                {e.status !== 'new' && (
                  <Button
                    variant="ghost"
                    onClick={() => update.mutate({ id: e.id, status: 'new' })}
                  >
                    Reopen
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
