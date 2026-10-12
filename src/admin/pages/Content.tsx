import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { INDIAN_STATES } from '@/lib/india';
import { buildWaLink, normalisePhone } from '@/lib/whatsapp';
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
  useToast,
} from '../ui';

type Json = Record<string, unknown>;
type FieldDef =
  | {
      path: string;
      label: string;
      type: 'text' | 'textarea' | 'number';
      hint?: string;
      rows?: number;
    }
  | { path: string; label: string; type: 'bool'; hint?: string }
  | {
      path: string;
      label: string;
      type: 'select';
      options: readonly (readonly [string, string])[];
      hint?: string;
    }
  | { path: string; label: string; type: 'paragraphs'; hint?: string }
  | {
      path: string;
      label: string;
      type: 'items';
      fields: { key: string; label: string; options?: readonly (readonly [string, string])[] }[];
      hint?: string;
    };

const get = (obj: Json, path: string): unknown =>
  path.split('.').reduce<unknown>((o, k) => (o as Json | undefined)?.[k], obj);
function set(obj: Json, path: string, value: unknown): Json {
  const [head, ...rest] = path.split('.');
  if (!head) return obj;
  return {
    ...obj,
    [head]: rest.length ? set((obj[head] as Json) ?? {}, rest.join('.'), value) : value,
  };
}

const SECTIONS: { key: string; title: string; note?: ReactNode; fields: FieldDef[] }[] = [
  {
    key: 'announcement',
    title: 'Announcement strip',
    fields: [
      { path: 'enabled', label: 'Show the announcement', type: 'bool' },
      { path: 'text', label: 'Text', type: 'text' },
      { path: 'href', label: 'Link (optional)', type: 'text', hint: 'e.g. /our-story' },
    ],
  },
  {
    key: 'hero',
    title: 'Homepage hero',
    fields: [
      { path: 'eyebrow', label: 'Eyebrow', type: 'text' },
      { path: 'headline', label: 'Headline', type: 'text' },
      { path: 'body', label: 'Supporting text', type: 'textarea', rows: 3 },
      { path: 'primary_cta.label', label: 'Primary button', type: 'text' },
      { path: 'primary_cta.href', label: 'Primary button link', type: 'text' },
      { path: 'secondary_cta.label', label: 'Secondary button', type: 'text' },
      { path: 'secondary_cta.href', label: 'Secondary button link', type: 'text' },
      {
        path: 'featured_note',
        label: 'Featured product line',
        type: 'text',
        hint: 'Shown only when the featured product is published.',
      },
    ],
  },
  {
    key: 'trust',
    title: 'Trust strip',
    note: 'Only statements the business can stand behind.',
    fields: [
      {
        path: 'items',
        label: 'Items',
        type: 'items',
        fields: [
          {
            key: 'icon',
            label: 'Icon',
            options: [
              ['label', 'Label'],
              ['bag', 'Bag'],
              ['chat', 'Chat'],
            ],
          },
          { key: 'title', label: 'Title' },
          { key: 'body', label: 'Text' },
        ],
      },
    ],
  },
  {
    key: 'story',
    title: 'Our story',
    fields: [
      { path: 'eyebrow', label: 'Eyebrow', type: 'text' },
      { path: 'headline', label: 'Headline', type: 'text' },
      {
        path: 'body',
        label: 'Paragraphs',
        type: 'paragraphs',
        hint: 'Separate paragraphs with a blank line. Confirmed facts only.',
      },
      {
        path: 'show_gate_photo',
        label: 'Show the facility gate photo',
        type: 'bool',
        hint: 'Only after confirming the photo is unedited.',
      },
    ],
  },
  {
    key: 'promise',
    title: 'Our promise',
    fields: [
      {
        path: 'items',
        label: 'Pillars',
        type: 'items',
        fields: [
          { key: 'title', label: 'Title' },
          { key: 'body', label: 'Text' },
        ],
      },
    ],
  },
  {
    key: 'whatsapp',
    title: 'WhatsApp',
    note: 'Demo mode shows customers a preview of the message instead of opening a chat. Turn it off once the real number is set.',
    fields: [
      {
        path: 'phone',
        label: 'WhatsApp number',
        type: 'text',
        hint: 'Empty hides WhatsApp everywhere.',
      },
      { path: 'demo', label: 'Demo mode (placeholder number)', type: 'bool' },
      { path: 'floating_enabled', label: 'Show the floating button', type: 'bool' },
      { path: 'default_message', label: 'Default message', type: 'textarea', rows: 2 },
      {
        path: 'product_template',
        label: 'Product enquiry template',
        type: 'textarea',
        rows: 3,
        hint: 'Placeholders: {product} {variant} {url}',
      },
      {
        path: 'cart_template',
        label: 'Bag enquiry template',
        type: 'textarea',
        rows: 4,
        hint: 'Placeholder: {items}. Keep the “not a confirmed order” line.',
      },
      {
        path: 'order_template',
        label: 'Order enquiry template',
        type: 'textarea',
        rows: 2,
        hint: 'Placeholders: {ref} {status}',
      },
      {
        path: 'availability_text',
        label: 'Availability text (optional)',
        type: 'text',
        hint: 'e.g. reply hours — only if accurate.',
      },
      { path: 'banner_heading', label: 'Homepage banner heading', type: 'text' },
      { path: 'banner_body', label: 'Homepage banner text', type: 'text' },
    ],
  },
  {
    key: 'newsletter',
    title: 'Newsletter',
    fields: [
      { path: 'enabled', label: 'Show the newsletter sign-up', type: 'bool' },
      { path: 'heading', label: 'Heading', type: 'text' },
      { path: 'body', label: 'Text', type: 'textarea', rows: 2 },
      {
        path: 'consent_text',
        label: 'Consent text',
        type: 'textarea',
        rows: 2,
        hint: 'Stored with each subscription as the record of consent.',
      },
    ],
  },
  {
    key: 'business',
    title: 'Business details (public)',
    note: 'Shown in the site footer and contact page as soon as they’re filled in. Enter only confirmed details.',
    fields: [
      { path: 'legal_name', label: 'Legal entity name', type: 'text' },
      { path: 'address', label: 'Registered address', type: 'textarea', rows: 2 },
      { path: 'fssai', label: 'FSSAI licence number', type: 'text' },
      { path: 'gstin', label: 'GSTIN', type: 'text' },
      { path: 'email', label: 'Support email', type: 'text' },
      { path: 'phone', label: 'Support phone', type: 'text' },
      { path: 'hours', label: 'Support hours', type: 'text' },
    ],
  },
  {
    key: 'socials',
    title: 'Social accounts',
    note: 'Real, verified accounts only.',
    fields: [
      {
        path: 'items',
        label: 'Accounts',
        type: 'items',
        fields: [
          { key: 'label', label: 'Name (e.g. Instagram)' },
          { key: 'href', label: 'URL' },
        ],
      },
    ],
  },
  {
    key: 'checkout',
    title: 'Checkout',
    fields: [
      {
        path: 'cod_enabled',
        label: 'Offer cash on delivery',
        type: 'bool',
        hint: 'Also needs a delivery zone that allows COD.',
      },
      {
        path: 'order_expiry_minutes',
        label: 'Minutes before an unpaid online order expires',
        type: 'number',
      },
    ],
  },
  {
    key: 'tax',
    title: 'Tax (GST)',
    note: 'Prices are entered including GST. Confirm these with your CA.',
    fields: [
      {
        path: 'business_state',
        label: 'Registered state',
        type: 'select',
        options: [['', '— not set (show total GST only) —'], ...INDIAN_STATES],
        hint: 'Decides CGST + SGST (same state) vs IGST.',
      },
      {
        path: 'shipping_gst_rate_bp',
        label: 'GST on delivery charges (basis points, 1800 = 18%)',
        type: 'number',
      },
    ],
  },
];

function FieldEditor({
  def,
  value,
  onChange,
}: {
  def: FieldDef;
  value: unknown;
  onChange: (v: unknown) => void;
}) {
  switch (def.type) {
    case 'bool':
      return (
        <Checkbox
          label={def.label}
          {...(def.hint ? { hint: def.hint } : {})}
          checked={Boolean(value)}
          onChange={(e) => onChange(e.target.checked)}
        />
      );
    case 'number':
      return (
        <TextInput
          label={def.label}
          hint={def.hint}
          type="number"
          value={String(value ?? 0)}
          onChange={(e) => onChange(Number(e.target.value))}
        />
      );
    case 'select':
      return (
        <SelectInput
          label={def.label}
          hint={def.hint}
          value={String(value ?? '')}
          onChange={(e) => onChange(e.target.value)}
        >
          {def.options.map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </SelectInput>
      );
    case 'textarea':
      return (
        <TextArea
          label={def.label}
          hint={def.hint}
          rows={def.rows ?? 3}
          value={String(value ?? '')}
          onChange={(e) => onChange(e.target.value)}
        />
      );
    case 'paragraphs':
      return (
        <TextArea
          label={def.label}
          hint={def.hint}
          rows={6}
          value={((value as string[]) ?? []).join('\n\n')}
          onChange={(e) =>
            onChange(
              e.target.value
                .split(/\n\s*\n/)
                .map((p) => p.trim())
                .filter(Boolean),
            )
          }
        />
      );
    case 'items': {
      const items = (value as Json[]) ?? [];
      return (
        <fieldset className="ad-items">
          <legend>{def.label}</legend>
          {items.map((item, i) => (
            <div key={i} className="ad-item-row">
              {def.fields.map((f) =>
                f.options ? (
                  <SelectInput
                    key={f.key}
                    label={f.label}
                    value={String(item[f.key] ?? '')}
                    onChange={(e) =>
                      onChange(
                        items.map((it, j) => (j === i ? { ...it, [f.key]: e.target.value } : it)),
                      )
                    }
                  >
                    {f.options.map(([v, l]) => (
                      <option key={v} value={v}>
                        {l}
                      </option>
                    ))}
                  </SelectInput>
                ) : (
                  <TextInput
                    key={f.key}
                    label={f.label}
                    value={String(item[f.key] ?? '')}
                    onChange={(e) =>
                      onChange(
                        items.map((it, j) => (j === i ? { ...it, [f.key]: e.target.value } : it)),
                      )
                    }
                  />
                ),
              )}
              <Button
                type="button"
                variant="ghost"
                onClick={() => onChange(items.filter((_, j) => j !== i))}
                aria-label={`Remove item ${i + 1}`}
              >
                Remove
              </Button>
            </div>
          ))}
          <Button
            type="button"
            onClick={() =>
              onChange([
                ...items,
                Object.fromEntries(def.fields.map((f) => [f.key, f.options?.[0]?.[0] ?? ''])),
              ])
            }
          >
            Add
          </Button>
        </fieldset>
      );
    }
    default:
      return (
        <TextInput
          label={def.label}
          hint={def.hint}
          value={String(value ?? '')}
          onChange={(e) => onChange(e.target.value)}
        />
      );
  }
}

function Section({ section, initial }: { section: (typeof SECTIONS)[number]; initial: Json }) {
  const toast = useToast();
  const qc = useQueryClient();
  const [value, setValue] = useState<Json>(initial);
  const dirty = JSON.stringify(value) !== JSON.stringify(initial);

  const save = useMutation({
    mutationFn: async () => {
      if (section.key === 'whatsapp') {
        const phone = String(value.phone ?? '');
        if (phone && !normalisePhone(phone))
          throw new Error(
            'That WhatsApp number isn’t valid. Use a 10-digit Indian mobile or +country code.',
          );
      }
      if (section.key === 'socials') {
        for (const s of (value.items as Json[]) ?? [])
          if (!/^https:\/\//.test(String(s.href)))
            throw new Error('Social links must start with https://');
      }
      const { error } = await sb()
        .from('site_settings')
        .update({ value: value as never })
        .eq('key', section.key);
      if (error) throw error;
    },
    onSuccess: () => {
      toast('success', `${section.title} saved. The live site updates within a few minutes.`);
      void qc.invalidateQueries({ queryKey: ['settings'] });
    },
    onError: (e) => toast('error', errorMessage(e)),
  });

  const waTest =
    section.key === 'whatsapp'
      ? buildWaLink(String(value.phone ?? ''), String(value.default_message ?? ''))
      : null;

  return (
    <Card title={section.title}>
      {section.note && <p className="ad-muted ad-small">{section.note}</p>}
      <form
        className="ad-stack"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate();
        }}
      >
        {section.fields.map((f) => (
          <FieldEditor
            key={f.path}
            def={f}
            value={get(value, f.path)}
            onChange={(v) => setValue((cur) => set(cur, f.path, v))}
          />
        ))}
        <div className="ad-row">
          <Button type="submit" variant="primary" disabled={!dirty} busy={save.isPending}>
            Save
          </Button>
          {waTest && (
            <a href={waTest} target="_blank" rel="noopener">
              Test link ↗
            </a>
          )}
        </div>
      </form>
    </Card>
  );
}

export default function Content() {
  const q = useQuery({
    queryKey: ['settings'],
    queryFn: async () => {
      const { data, error } = await sb().from('site_settings').select('key, value');
      if (error) throw error;
      return Object.fromEntries(data.map((r) => [r.key, r.value as Json]));
    },
  });
  if (q.isPending) return <Loading />;
  if (q.isError) return <ErrorState error={q.error} retry={() => void q.refetch()} />;
  const draft = q.data.business_draft as Json | undefined;
  return (
    <>
      <PageHeader
        title="Site content & settings"
        subtitle="Changes are audited. Public pages refresh within about 5 minutes (CDN cache)."
      />
      <nav className="ad-toc" aria-label="Sections">
        {SECTIONS.map((s) => (
          <a key={s.key} href={`#set-${s.key}`}>
            {s.title}
          </a>
        ))}
      </nav>
      <div className="ad-stack">
        {SECTIONS.map((s) => (
          <div key={s.key} id={`set-${s.key}`}>
            <Section
              key={JSON.stringify(q.data[s.key] ?? {})}
              section={s}
              initial={(q.data[s.key] as Json) ?? {}}
            />
            {s.key === 'business' && draft && (
              <details className="ad-defs">
                <summary>
                  Unverified details transcribed from the packaging (not shown publicly)
                </summary>
                <dl>
                  {Object.entries(draft).map(([k, v]) => (
                    <div key={k}>
                      <dt>{k.replace(/_/g, ' ')}</dt>
                      <dd>{String(v)}</dd>
                    </div>
                  ))}
                </dl>
              </details>
            )}
          </div>
        ))}
      </div>
    </>
  );
}
