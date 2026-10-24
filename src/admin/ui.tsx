import '@/styles/count-badge.css';
import { badgeText } from '@/lib/count-badge';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';

// ── Toasts ──────────────────────────────────────────────────────────
interface Toast {
  id: number;
  tone: 'success' | 'error';
  text: string;
}
const ToastCtx = createContext<(tone: Toast['tone'], text: string) => void>(() => {});
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const push = useCallback((tone: Toast['tone'], text: string) => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, tone, text }]);
    window.setTimeout(
      () => setToasts((t) => t.filter((x) => x.id !== id)),
      tone === 'error' ? 8000 : 4000,
    );
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="ad-toasts" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`ad-toast ad-toast-${t.tone}`}>
            {t.text}
            <button
              type="button"
              aria-label="Dismiss"
              onClick={() => setToasts((all) => all.filter((x) => x.id !== t.id))}
            >
              ×
            </button>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

// ── Confirm dialog ──────────────────────────────────────────────────
interface ConfirmOptions {
  title: string;
  body?: ReactNode;
  confirmLabel?: string;
  danger?: boolean;
  /** Ask for a reason; the dialog returns it. */
  reason?: { label: string; minLength: number };
}
type ConfirmFn = (o: ConfirmOptions) => Promise<{ ok: boolean; reason: string }>;
const ConfirmCtx = createContext<ConfirmFn>(async () => ({ ok: false, reason: '' }));
export const useConfirm = () => useContext(ConfirmCtx);

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [opts, setOpts] = useState<ConfirmOptions | null>(null);
  const [reason, setReason] = useState('');
  const resolver = useRef<((v: { ok: boolean; reason: string }) => void) | null>(null);
  const reasonId = useId();

  const confirm = useCallback<ConfirmFn>((o) => {
    setOpts(o);
    setReason('');
    return new Promise((resolve) => {
      resolver.current = resolve;
    });
  }, []);
  useEffect(() => {
    if (opts && ref.current && !ref.current.open) ref.current.showModal();
  }, [opts]);
  const close = (ok: boolean) => {
    resolver.current?.({ ok, reason: reason.trim() });
    resolver.current = null;
    ref.current?.close();
    setOpts(null);
  };
  const reasonOk = !opts?.reason || reason.trim().length >= opts.reason.minLength;

  return (
    <ConfirmCtx.Provider value={confirm}>
      {children}
      <dialog
        ref={ref}
        className="ad-dialog"
        aria-labelledby="ad-confirm-title"
        onCancel={() => close(false)}
      >
        {opts && (
          <form
            method="dialog"
            className="ad-dialog-body"
            onSubmit={(e) => {
              e.preventDefault();
              if (reasonOk) close(true);
            }}
          >
            <h2 id="ad-confirm-title">{opts.title}</h2>
            {opts.body && <div className="ad-muted">{opts.body}</div>}
            {opts.reason && (
              <div className="ad-field">
                <label htmlFor={reasonId}>{opts.reason.label}</label>
                <textarea
                  id={reasonId}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  rows={3}
                  required
                  minLength={opts.reason.minLength}
                />
                <p className="ad-hint">
                  At least {opts.reason.minLength} characters. Saved in the audit log.
                </p>
              </div>
            )}
            <div className="ad-row ad-end">
              <Button type="button" variant="ghost" onClick={() => close(false)}>
                Cancel
              </Button>
              <Button
                type="submit"
                variant={opts.danger ? 'danger' : 'primary'}
                disabled={!reasonOk}
              >
                {opts.confirmLabel ?? 'Confirm'}
              </Button>
            </div>
          </form>
        )}
      </dialog>
    </ConfirmCtx.Provider>
  );
}

// ── Basics ──────────────────────────────────────────────────────────
export function Button({
  variant = 'secondary',
  busy,
  className,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  busy?: boolean;
}) {
  return (
    <button
      {...rest}
      className={`ad-btn ad-btn-${variant} ${className ?? ''}`}
      disabled={rest.disabled || busy}
      aria-busy={busy || undefined}
    >
      {busy ? 'Working…' : children}
    </button>
  );
}

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="ad-page-head">
      <div>
        <h1>{title}</h1>
        {subtitle && <p className="ad-muted">{subtitle}</p>}
      </div>
      {actions && <div className="ad-row">{actions}</div>}
    </header>
  );
}

export function Card({
  title,
  children,
  actions,
}: {
  title?: string;
  children: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <section className="ad-card" aria-label={title}>
      {(title || actions) && (
        <div className="ad-card-head">
          {title && <h2>{title}</h2>}
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}

type FieldProps = { label: string; hint?: ReactNode; error?: string | undefined; id?: string };

export function Field({
  label,
  hint,
  error,
  id,
  children,
}: FieldProps & { children: (id: string, describedBy?: string) => ReactNode }) {
  const auto = useId();
  const fid = id ?? auto;
  const describedBy =
    [hint ? `${fid}-hint` : '', error ? `${fid}-err` : ''].filter(Boolean).join(' ') || undefined;
  return (
    <div className="ad-field">
      <label htmlFor={fid}>{label}</label>
      {children(fid, describedBy)}
      {hint && (
        <p id={`${fid}-hint`} className="ad-hint">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${fid}-err`} className="ad-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

export const TextInput = ({
  label,
  hint,
  error,
  ...rest
}: FieldProps & InputHTMLAttributes<HTMLInputElement>) => (
  <Field label={label} hint={hint} error={error} {...(rest.id ? { id: rest.id } : {})}>
    {(id, d) => (
      <input {...rest} id={id} aria-describedby={d} aria-invalid={Boolean(error) || undefined} />
    )}
  </Field>
);
export const TextArea = ({
  label,
  hint,
  error,
  ...rest
}: FieldProps & TextareaHTMLAttributes<HTMLTextAreaElement>) => (
  <Field label={label} hint={hint} error={error}>
    {(id, d) => (
      <textarea {...rest} id={id} aria-describedby={d} aria-invalid={Boolean(error) || undefined} />
    )}
  </Field>
);
export const SelectInput = ({
  label,
  hint,
  error,
  children,
  ...rest
}: FieldProps & SelectHTMLAttributes<HTMLSelectElement>) => (
  <Field label={label} hint={hint} error={error}>
    {(id, d) => (
      <select {...rest} id={id} aria-describedby={d} aria-invalid={Boolean(error) || undefined}>
        {children}
      </select>
    )}
  </Field>
);
export function Checkbox({
  label,
  hint,
  ...rest
}: { label: string; hint?: string } & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  return (
    <div className="ad-check">
      <input type="checkbox" id={id} {...rest} aria-describedby={hint ? `${id}-hint` : undefined} />
      <label htmlFor={id}>{label}</label>
      {hint && (
        <p id={`${id}-hint`} className="ad-hint">
          {hint}
        </p>
      )}
    </div>
  );
}

/** Wide tables scroll inside this box instead of widening the page (keyboard-scrollable). */
export function TableScroll({ label, children }: { label: string; children: ReactNode }) {
  return (
    // eslint-disable-next-line jsx-a11y-x/no-noninteractive-tabindex -- scroll region must be keyboard-reachable
    <div className="ad-table-scroll" role="region" aria-label={label} tabIndex={0}>
      {children}
    </div>
  );
}

/**
 * "Orders [9]" pill — visual only (aria-hidden, not focusable). The parent link carries the spoken
 * text: aria-label={badgedLinkLabel('Orders', n, noun)} → "Orders, 9 open orders" (flex layout
 * would otherwise insert stray spaces into a computed name). Renders nothing at 0 / unknown.
 */
export function CountBadge({ count }: { count: number | null | undefined }) {
  const text = badgeText(count);
  if (!text) return null;
  return (
    <span className="count-badge" aria-hidden="true" data-count-badge>
      {text}
    </span>
  );
}

const TONES: Record<string, string> = {
  paid: 'good',
  confirmed: 'good',
  published: 'good',
  approved: 'good',
  delivered: 'good',
  active: 'good',
  replied: 'good',
  pending_payment: 'warn',
  authorized: 'warn',
  unpaid: 'warn',
  draft: 'warn',
  pending: 'warn',
  new: 'warn',
  processing: 'info',
  packed: 'info',
  shipped: 'info',
  cancelled: 'bad',
  expired: 'bad',
  failed: 'bad',
  rejected: 'bad',
  archived: 'muted',
  inactive: 'muted',
  closed: 'muted',
  unfulfilled: 'muted',
  refunded: 'muted',
  partially_refunded: 'warn',
  returned: 'bad',
};
/** Status chip: always text + colour, never colour alone. */
export function Badge({ value, label }: { value: string; label?: string }) {
  return (
    <span className={`ad-badge ad-badge-${TONES[value] ?? 'muted'}`}>
      {label ?? value.replace(/_/g, ' ')}
    </span>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="ad-empty">
      <p className="ad-empty-title">{title}</p>
      {children}
    </div>
  );
}

export function Loading({ label = 'Loading…' }: { label?: string }) {
  return (
    <p className="ad-loading" role="status">
      {label}
    </p>
  );
}

export function ErrorState({ error, retry }: { error: unknown; retry?: () => void }) {
  return (
    <div className="ad-error-box" role="alert">
      <p>{(error as Error)?.message ?? 'Could not load data.'}</p>
      {retry && (
        <Button type="button" onClick={retry}>
          Try again
        </Button>
      )}
    </div>
  );
}
