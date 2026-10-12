import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { renderMarkdown } from '@/lib/content/markdown';
import { dateTime } from '../format';
import { errorMessage, sb } from '../supabase';
import {
  Badge,
  Button,
  Card,
  ErrorState,
  Loading,
  PageHeader,
  SelectInput,
  TextArea,
  TextInput,
  useToast,
} from '../ui';

interface Page {
  id: string;
  slug: string;
  title: string;
  summary: string | null;
  body_md: string;
  status: 'draft' | 'published' | 'archived';
  updated_at: string;
}

export default function Policies() {
  const toast = useToast();
  const qc = useQueryClient();
  const [edit, setEdit] = useState<Page | null>(null);
  const q = useQuery({
    queryKey: ['policies'],
    queryFn: async () => {
      const { data, error } = await sb().from('policy_pages').select('*').order('sort_order');
      if (error) throw error;
      return data as Page[];
    },
  });
  const preview = useMemo(() => (edit ? renderMarkdown(edit.body_md) : ''), [edit]);
  const hasPlaceholders = edit ? /\[(To be confirmed|Draft)[^\]]*\]/i.test(edit.body_md) : false;

  const save = useMutation({
    mutationFn: async (p: Page) => {
      if (p.status === 'published' && /\[(To be confirmed|Draft)[^\]]*\]/i.test(p.body_md)) {
        throw new Error('Replace every [To be confirmed …] placeholder before publishing.');
      }
      const { error } = await sb()
        .from('policy_pages')
        .update({ title: p.title, summary: p.summary, body_md: p.body_md, status: p.status })
        .eq('id', p.id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast('success', 'Policy saved.');
      void qc.invalidateQueries({ queryKey: ['policies'] });
    },
    onError: (e) => toast('error', errorMessage(e)),
  });

  if (q.isPending) return <Loading />;
  if (q.isError) return <ErrorState error={q.error} retry={() => void q.refetch()} />;

  return (
    <>
      <PageHeader
        title="Policy pages"
        subtitle="Drafts are visible with a “Draft — awaiting business approval” banner and hidden from search engines. Have them reviewed by your legal adviser."
      />
      <div className="ad-grid-sidebar">
        <Card title="Pages">
          <ul className="ad-list">
            {q.data.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  className="ad-list-btn"
                  aria-current={edit?.id === p.id || undefined}
                  onClick={() => setEdit({ ...p })}
                >
                  {p.title} <Badge value={p.status} />
                  <span className="ad-muted ad-small">Updated {dateTime(p.updated_at)}</span>
                </button>
              </li>
            ))}
          </ul>
        </Card>
        {edit ? (
          <Card
            title={edit.title}
            actions={
              <a href={`/policies/${edit.slug}`} target="_blank" rel="noopener">
                View ↗
              </a>
            }
          >
            <form
              className="ad-stack"
              onSubmit={(e) => {
                e.preventDefault();
                save.mutate(edit);
              }}
            >
              <div className="ad-grid-2">
                <TextInput
                  label="Title"
                  value={edit.title}
                  onChange={(e) => setEdit({ ...edit, title: e.target.value })}
                />
                <SelectInput
                  label="Status"
                  value={edit.status}
                  onChange={(e) => setEdit({ ...edit, status: e.target.value as Page['status'] })}
                >
                  <option value="draft">Draft (shown with banner)</option>
                  <option value="published">Published</option>
                  <option value="archived">Archived (hidden)</option>
                </SelectInput>
              </div>
              <TextInput
                label="Summary"
                value={edit.summary ?? ''}
                onChange={(e) => setEdit({ ...edit, summary: e.target.value })}
              />
              {hasPlaceholders && (
                <p className="ad-warn" role="note">
                  This page still has [To be confirmed …] placeholders, so it can’t be published
                  yet.
                </p>
              )}
              <div className="ad-grid-2">
                <TextArea
                  label="Content (Markdown)"
                  rows={20}
                  className="ad-mono"
                  value={edit.body_md}
                  onChange={(e) => setEdit({ ...edit, body_md: e.target.value })}
                  hint="## Heading · **bold** · - list · [link](/contact). Raw HTML is shown as text."
                />
                <div>
                  <p className="ad-field-label">Preview</p>
                  <div
                    className="ad-preview prose-lunia"
                    dangerouslySetInnerHTML={{ __html: preview }}
                  />
                </div>
              </div>
              <div className="ad-row">
                <Button type="submit" variant="primary" busy={save.isPending}>
                  Save
                </Button>
              </div>
            </form>
          </Card>
        ) : (
          <Card>
            <p className="ad-muted">Choose a page to edit.</p>
          </Card>
        )}
      </div>
    </>
  );
}
