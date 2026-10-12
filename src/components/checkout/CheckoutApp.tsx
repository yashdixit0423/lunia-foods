import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { lineItems, rupees, track } from '@/lib/analytics';
import { useForm, useWatch, type FieldPath } from 'react-hook-form';
import { z } from '@/lib/validation/zod';
import { CART_KEY, getCart, onCartChange, parseCart, type CartLine } from '@/lib/cart/store';
import type { Quote } from '@/lib/checkout/quote';
import { normaliseIndianMobile } from '@/lib/validation/forms';

interface Props {
  onlinePayments: boolean;
  codEnabled: boolean;
  states: readonly (readonly [string, string])[];
  prefill: { email?: string; fullName?: string; phone?: string };
  signedIn: boolean;
}

const inr = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 2,
});
const money = (paise: number) => inr.format(paise / 100).replace(/\.00$/, '');

const phone = z
  .string()
  .trim()
  .refine((v) => normaliseIndianMobile(v) !== null, 'Enter a 10-digit Indian mobile number.');
const pincode = z
  .string()
  .trim()
  .regex(/^[1-9]\d{5}$/, 'Enter a valid 6-digit PIN code.');

const schema = z
  .object({
    email: z
      .string()
      .trim()
      .min(1, 'Enter your email address.')
      .pipe(z.email({ error: 'Enter a valid email address.' })),
    phone,
    fullName: z.string().trim().min(1, 'Enter the recipient’s full name.').max(120),
    line1: z.string().trim().min(3, 'Enter the house / street address.').max(200),
    line2: z.string().trim().max(200).optional(),
    city: z.string().trim().min(2, 'Enter the city or town.').max(80),
    stateCode: z.string().regex(/^[A-Z]{2}$/, 'Choose a state.'),
    pincode,
    billingSame: z.boolean(),
    billingName: z.string().trim().max(120).optional(),
    billingLine1: z.string().trim().max(200).optional(),
    billingCity: z.string().trim().max(80).optional(),
    billingState: z.string().optional(),
    billingPincode: z.string().trim().optional(),
    notes: z.string().trim().max(500, 'Notes can be up to 500 characters.').optional(),
    paymentMethod: z.enum(['razorpay', 'cod'], { error: 'Choose a payment method.' }),
  })
  .superRefine((v, ctx) => {
    if (v.billingSame) return;
    if (!v.billingName)
      ctx.addIssue({ code: 'custom', path: ['billingName'], message: 'Enter the billing name.' });
    if (!v.billingLine1 || v.billingLine1.length < 3)
      ctx.addIssue({
        code: 'custom',
        path: ['billingLine1'],
        message: 'Enter the billing address.',
      });
    if (!v.billingCity)
      ctx.addIssue({ code: 'custom', path: ['billingCity'], message: 'Enter the billing city.' });
    if (!v.billingState || !/^[A-Z]{2}$/.test(v.billingState))
      ctx.addIssue({
        code: 'custom',
        path: ['billingState'],
        message: 'Choose the billing state.',
      });
    if (!v.billingPincode || !/^[1-9]\d{5}$/.test(v.billingPincode))
      ctx.addIssue({
        code: 'custom',
        path: ['billingPincode'],
        message: 'Enter a valid billing PIN code.',
      });
  });
type FormValues = z.infer<typeof schema>;

interface OrderResponse {
  ok: boolean;
  error?: string;
  message?: string;
  fields?: string[];
  quote?: Quote;
  reference?: string;
  accessToken?: string;
  paymentMethod?: 'razorpay' | 'cod';
  razorpay?: {
    keyId: string;
    orderId: string;
    amount: number;
    currency: string;
    prefill: { email: string; contact: string };
  };
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open(): void;
      on(event: string, cb: (e: unknown) => void): void;
    };
  }
}

const FIELD_MAP: Record<string, FieldPath<FormValues>> = {
  email: 'email',
  phone: 'phone',
  'shippingAddress.fullName': 'fullName',
  'shippingAddress.line1': 'line1',
  'shippingAddress.city': 'city',
  'shippingAddress.stateCode': 'stateCode',
  'shippingAddress.pincode': 'pincode',
};

// Cart as an external store: localStorage is the source of truth (ids + qty only).
let snapRaw: string | null | undefined;
let snapVal: CartLine[] = [];
function cartSnapshot(): CartLine[] {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(CART_KEY);
  } catch {
    /* storage blocked */
  }
  if (raw !== snapRaw) {
    snapRaw = raw;
    snapVal = parseCart(raw);
  }
  return snapVal;
}
const subscribeCart = (cb: () => void) => onCartChange(() => cb());
const serverSnapshot = (): CartLine[] | null => null;

/** FNV-1a — a short, stable fingerprint of the submission (not security-sensitive). */
function fingerprint(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

function loadRazorpay(): Promise<void> {
  if (window.Razorpay) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://checkout.razorpay.com/v1/checkout.js';
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error('Razorpay failed to load'));
    document.head.append(s);
  });
}

export default function CheckoutApp({
  onlinePayments,
  codEnabled,
  states,
  prefill,
  signedIn,
}: Props) {
  const cartLines = useSyncExternalStore<CartLine[] | null>(
    subscribeCart,
    cartSnapshot,
    serverSnapshot,
  );
  const hydrated = cartLines !== null;
  const lines = useMemo(() => cartLines ?? [], [cartLines]);
  const [fetchedQuote, setQuote] = useState<Quote | null>(null);
  const began = useRef(false); // begin_checkout fires once per visit, on the first priced quote
  const quote = lines.length ? fetchedQuote : null;
  const [quoteError, setQuoteError] = useState(false);
  const [coupon, setCoupon] = useState('');
  const [couponInput, setCouponInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [banner, setBanner] = useState<{ tone: 'error' | 'info'; text: string } | null>(null);
  // Per-visit random salt + fingerprint of the submission = idempotency key:
  // identical resubmits (double click, retry) reuse it; any change gets a new one.
  const [salt] = useState(() => crypto.randomUUID().replace(/-/g, ''));

  const {
    register,
    handleSubmit,
    control,
    setError,
    setValue,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    mode: 'onTouched',
    defaultValues: {
      email: prefill.email ?? '',
      phone: prefill.phone ?? '',
      fullName: prefill.fullName ?? '',
      line1: '',
      line2: '',
      city: '',
      stateCode: '',
      pincode: '',
      billingSame: true,
      notes: '',
      paymentMethod: onlinePayments ? 'razorpay' : codEnabled ? 'cod' : 'razorpay',
    },
  });

  // useWatch subscribes per field (React-Compiler compatible, unlike watch()).
  const pin = useWatch({ control, name: 'pincode' });
  const stateCode = useWatch({ control, name: 'stateCode' });
  const email = useWatch({ control, name: 'email' });
  const billingSame = useWatch({ control, name: 'billingSame' });
  const paymentMethod = useWatch({ control, name: 'paymentMethod' });

  // Server quote: re-priced whenever items, coupon or destination change.
  useEffect(() => {
    if (!lines.length) return;
    const controller = new AbortController();
    const t = window.setTimeout(async () => {
      try {
        const res = await fetch('/api/quote', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            items: lines,
            ...(coupon ? { coupon } : {}),
            ...(/^[1-9]\d{5}$/.test(pin ?? '') ? { pincode: pin } : {}),
            ...(stateCode ? { state: stateCode } : {}),
            ...(email && email.includes('@') ? { email } : {}),
          }),
        });
        const data = (await res.json()) as { ok: boolean; quote?: Quote };
        if (!data.ok || !data.quote) throw new Error('quote');
        setQuote(data.quote);
        setQuoteError(false);
        if (!began.current && data.quote.lines.length) {
          began.current = true;
          track({
            event: 'begin_checkout',
            currency: 'INR',
            value: rupees(data.quote.subtotal_paise),
            items: lineItems(data.quote.lines),
          });
        }
      } catch (err) {
        if ((err as Error).name !== 'AbortError') setQuoteError(true);
      }
    }, 250);
    return () => {
      controller.abort();
      window.clearTimeout(t);
    };
  }, [lines, coupon, pin, stateCode, email]);

  const codAllowedHere =
    codEnabled && quote?.shipping.status === 'available' && Boolean(quote.shipping.cod_allowed);
  useEffect(() => {
    if (
      paymentMethod === 'cod' &&
      quote?.shipping.status === 'available' &&
      !codAllowedHere &&
      onlinePayments
    ) {
      setValue('paymentMethod', 'razorpay');
    }
  }, [paymentMethod, codAllowedHere, quote?.shipping.status, onlinePayments, setValue]);

  const noPaymentMethod = !onlinePayments && !codEnabled;

  // Same submission → same idempotency key (double clicks and retries reuse it);
  // a different basket/destination/method gets a fresh key.
  const signature = useMemo(
    () => JSON.stringify({ lines, coupon, pin, stateCode, paymentMethod, email }),
    [lines, coupon, pin, stateCode, paymentMethod, email],
  );
  const idempotencyKey = `ck_${salt}_${fingerprint(signature)}`;

  const showBanner = (tone: 'error' | 'info', text: string, moveFocus = true) => {
    setBanner({ tone, text });
    if (moveFocus) window.setTimeout(() => document.getElementById('ck-banner')?.focus(), 0);
  };

  const finish = (ref: string, token: string) => {
    getCart().clear();
    window.location.assign(
      `/order-confirmation/${encodeURIComponent(ref)}?t=${encodeURIComponent(token)}&placed=1`,
    );
  };

  const onSubmit = async (v: FormValues) => {
    if (submitting) return;
    setBanner(null);
    if (!quote?.can_checkout) {
      showBanner(
        'error',
        quote?.shipping.message ?? 'Please check the items and delivery details.',
      );
      return;
    }
    setSubmitting(true);
    const phoneNorm = normaliseIndianMobile(v.phone) ?? v.phone;
    const body = {
      idempotencyKey,
      items: lines,
      email: v.email,
      phone: phoneNorm,
      paymentMethod: v.paymentMethod,
      ...(coupon ? { coupon } : {}),
      ...(v.notes ? { notes: v.notes } : {}),
      shippingAddress: {
        fullName: v.fullName,
        phone: phoneNorm,
        line1: v.line1,
        ...(v.line2 ? { line2: v.line2 } : {}),
        city: v.city,
        stateCode: v.stateCode,
        pincode: v.pincode,
      },
      ...(!v.billingSame
        ? {
            billingAddress: {
              fullName: v.billingName,
              line1: v.billingLine1,
              city: v.billingCity,
              stateCode: v.billingState,
              pincode: v.billingPincode,
            },
          }
        : {}),
    };

    let data: OrderResponse;
    try {
      const res = await fetch('/api/checkout/order', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      data = (await res.json()) as OrderResponse;
    } catch {
      setSubmitting(false);
      showBanner('error', 'Network problem — your order was not placed. Please try again.');
      return;
    }

    if (!data.ok || !data.reference || !data.accessToken) {
      setSubmitting(false);
      if (data.quote) setQuote(data.quote);
      for (const f of data.fields ?? []) {
        const name = FIELD_MAP[f];
        if (name) setError(name, { message: 'Please check this field.' });
      }
      showBanner('error', data.message ?? 'Your order could not be placed.');
      return;
    }

    if (data.paymentMethod === 'cod') {
      finish(data.reference, data.accessToken);
      return;
    }

    // Online payment via Razorpay Checkout (script loaded on this page only).
    const rp = data.razorpay;
    if (!rp) {
      setSubmitting(false);
      showBanner('error', 'Payment could not be started.');
      return;
    }
    try {
      await loadRazorpay();
    } catch {
      setSubmitting(false);
      showBanner(
        'error',
        'The payment window could not be loaded. Please check your connection and try again.',
      );
      return;
    }
    const ref = data.reference;
    const token = data.accessToken;
    const Razorpay = window.Razorpay;
    if (!Razorpay) {
      setSubmitting(false);
      showBanner('error', 'The payment window could not be loaded. Please try again.');
      return;
    }
    const checkout = new Razorpay({
      key: rp.keyId,
      order_id: rp.orderId,
      amount: rp.amount,
      currency: rp.currency,
      name: 'Lunia Foods',
      description: `Order ${ref}`,
      prefill: rp.prefill,
      theme: { color: '#214F32' },
      handler: async (resp: {
        razorpay_order_id: string;
        razorpay_payment_id: string;
        razorpay_signature: string;
      }) => {
        try {
          await fetch('/api/checkout/verify', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              reference: ref,
              accessToken: token,
              razorpayOrderId: resp.razorpay_order_id,
              razorpayPaymentId: resp.razorpay_payment_id,
              razorpaySignature: resp.razorpay_signature,
            }),
          });
        } finally {
          // The confirmation page shows "confirming" until the verified webhook marks it paid.
          finish(ref, token);
        }
      },
      modal: {
        ondismiss: () => {
          setSubmitting(false);
          showBanner(
            'info',
            'Payment was not completed. Your items are still reserved for a short time — you can try again.',
          );
        },
      },
    });
    checkout.open();
  };

  // React Hook Form focuses the first invalid field; the banner (role=alert) only announces.
  const onInvalid = () => showBanner('error', 'Please correct the highlighted fields.', false);

  const applyCoupon = () => setCoupon(couponInput.trim().toUpperCase());

  if (!hydrated) return <p className="ck-muted">Loading checkout…</p>;
  if (!lines.length) {
    return (
      <div className="ck-empty">
        <p className="ck-empty-title">Your bag is empty</p>
        <a className="btn btn-primary btn-md" href="/shop">
          Continue shopping
        </a>
      </div>
    );
  }

  const fieldError = (name: FieldPath<FormValues>) => {
    const msg = errors[name]?.message;
    return msg ? (
      <p className="field-error" id={`ck-${name}-error`}>
        {String(msg)}
      </p>
    ) : null;
  };
  const describedBy = (name: FieldPath<FormValues>) =>
    errors[name] ? `ck-${name}-error` : undefined;

  const shipping = quote?.shipping;
  const tb = quote?.tax_breakdown;

  return (
    <form
      className="ck"
      onSubmit={handleSubmit(onSubmit, onInvalid)}
      noValidate
      aria-busy={submitting}
    >
      <div className="ck-main">
        {banner && (
          <div
            id="ck-banner"
            tabIndex={-1}
            className="form-status"
            data-tone={banner.tone === 'error' ? 'error' : 'success'}
            role="alert"
          >
            {banner.text}
          </div>
        )}
        {noPaymentMethod && (
          <div className="form-status" data-tone="error" role="note">
            Online payment is being set up. Please <a href="/contact">contact us</a> to place an
            order in the meantime.
          </div>
        )}

        <fieldset className="ck-section">
          <legend className="ck-legend">Contact</legend>
          {!signedIn && (
            <p className="ck-muted">
              Have an account? <a href="/account/sign-in?next=/checkout">Sign in</a> — or check out
              as a guest.
            </p>
          )}
          <div className="ck-grid-2">
            <div className="field">
              <label className="field-label" htmlFor="ck-email">
                Email
              </label>
              <input
                id="ck-email"
                className="input"
                type="email"
                autoComplete="email"
                inputMode="email"
                aria-invalid={Boolean(errors.email)}
                aria-describedby={describedBy('email')}
                {...register('email')}
              />
              {fieldError('email')}
            </div>
            <div className="field">
              <label className="field-label" htmlFor="ck-phone">
                Mobile number
              </label>
              <input
                id="ck-phone"
                className="input"
                type="tel"
                autoComplete="tel-national"
                inputMode="tel"
                aria-invalid={Boolean(errors.phone)}
                aria-describedby={describedBy('phone')}
                {...register('phone')}
              />
              {fieldError('phone')}
            </div>
          </div>
        </fieldset>

        <fieldset className="ck-section">
          <legend className="ck-legend">Delivery address</legend>
          <div className="field">
            <label className="field-label" htmlFor="ck-fullName">
              Full name
            </label>
            <input
              id="ck-fullName"
              className="input"
              autoComplete="name"
              aria-invalid={Boolean(errors.fullName)}
              aria-describedby={describedBy('fullName')}
              {...register('fullName')}
            />
            {fieldError('fullName')}
          </div>
          <div className="field">
            <label className="field-label" htmlFor="ck-line1">
              House / flat, street
            </label>
            <input
              id="ck-line1"
              className="input"
              autoComplete="address-line1"
              aria-invalid={Boolean(errors.line1)}
              aria-describedby={describedBy('line1')}
              {...register('line1')}
            />
            {fieldError('line1')}
          </div>
          <div className="field">
            <label className="field-label" htmlFor="ck-line2">
              Area, landmark <span className="field-optional">(optional)</span>
            </label>
            <input
              id="ck-line2"
              className="input"
              autoComplete="address-line2"
              {...register('line2')}
            />
          </div>
          <div className="ck-grid-3">
            <div className="field">
              <label className="field-label" htmlFor="ck-city">
                City / town
              </label>
              <input
                id="ck-city"
                className="input"
                autoComplete="address-level2"
                aria-invalid={Boolean(errors.city)}
                aria-describedby={describedBy('city')}
                {...register('city')}
              />
              {fieldError('city')}
            </div>
            <div className="field">
              <label className="field-label" htmlFor="ck-stateCode">
                State
              </label>
              <select
                id="ck-stateCode"
                className="input"
                autoComplete="address-level1"
                aria-invalid={Boolean(errors.stateCode)}
                aria-describedby={describedBy('stateCode')}
                {...register('stateCode')}
              >
                <option value="">Choose…</option>
                {states.map(([code, name]) => (
                  <option key={code} value={code}>
                    {name}
                  </option>
                ))}
              </select>
              {fieldError('stateCode')}
            </div>
            <div className="field">
              <label className="field-label" htmlFor="ck-pincode">
                PIN code
              </label>
              <input
                id="ck-pincode"
                className="input"
                inputMode="numeric"
                maxLength={6}
                autoComplete="postal-code"
                aria-invalid={
                  Boolean(errors.pincode) ||
                  shipping?.status === 'invalid_pincode' ||
                  shipping?.status === 'not_serviceable'
                }
                aria-describedby={['ck-pincode-ship', describedBy('pincode')]
                  .filter(Boolean)
                  .join(' ')}
                {...register('pincode')}
              />
              {fieldError('pincode')}
              <p
                id="ck-pincode-ship"
                className={`ck-ship ${shipping?.status === 'available' ? 'ok' : 'warn'}`}
                role="status"
              >
                {shipping?.status === 'available'
                  ? shipping.fee_paise
                    ? `Delivery ${money(shipping.fee_paise)}`
                    : 'Free delivery'
                  : shipping?.status === 'needs_pincode'
                    ? ''
                    : (shipping?.message ?? '')}
              </p>
            </div>
          </div>
          <label className="ck-check">
            <input type="checkbox" {...register('billingSame')} />
            Billing address is the same as delivery
          </label>
          {!billingSame && (
            <div className="ck-billing">
              <div className="field">
                <label className="field-label" htmlFor="ck-billingName">
                  Billing name
                </label>
                <input
                  id="ck-billingName"
                  className="input"
                  autoComplete="billing name"
                  aria-describedby={describedBy('billingName')}
                  {...register('billingName')}
                />
                {fieldError('billingName')}
              </div>
              <div className="field">
                <label className="field-label" htmlFor="ck-billingLine1">
                  Billing address
                </label>
                <input
                  id="ck-billingLine1"
                  className="input"
                  autoComplete="billing address-line1"
                  aria-describedby={describedBy('billingLine1')}
                  {...register('billingLine1')}
                />
                {fieldError('billingLine1')}
              </div>
              <div className="ck-grid-3">
                <div className="field">
                  <label className="field-label" htmlFor="ck-billingCity">
                    City
                  </label>
                  <input
                    id="ck-billingCity"
                    className="input"
                    autoComplete="billing address-level2"
                    aria-describedby={describedBy('billingCity')}
                    {...register('billingCity')}
                  />
                  {fieldError('billingCity')}
                </div>
                <div className="field">
                  <label className="field-label" htmlFor="ck-billingState">
                    State
                  </label>
                  <select
                    id="ck-billingState"
                    className="input"
                    aria-describedby={describedBy('billingState')}
                    {...register('billingState')}
                  >
                    <option value="">Choose…</option>
                    {states.map(([code, name]) => (
                      <option key={code} value={code}>
                        {name}
                      </option>
                    ))}
                  </select>
                  {fieldError('billingState')}
                </div>
                <div className="field">
                  <label className="field-label" htmlFor="ck-billingPincode">
                    PIN code
                  </label>
                  <input
                    id="ck-billingPincode"
                    className="input"
                    inputMode="numeric"
                    maxLength={6}
                    aria-describedby={describedBy('billingPincode')}
                    {...register('billingPincode')}
                  />
                  {fieldError('billingPincode')}
                </div>
              </div>
            </div>
          )}
          <div className="field">
            <label className="field-label" htmlFor="ck-notes">
              Delivery notes <span className="field-optional">(optional)</span>
            </label>
            <textarea
              id="ck-notes"
              className="input ck-notes"
              maxLength={500}
              aria-describedby={describedBy('notes')}
              {...register('notes')}
            />
            {fieldError('notes')}
          </div>
        </fieldset>

        <fieldset className="ck-section">
          <legend className="ck-legend">Payment</legend>
          <div
            className="ck-pay-options"
            role="radiogroup"
            aria-describedby={describedBy('paymentMethod')}
          >
            <div className={`ck-pay ${!onlinePayments ? 'is-disabled' : ''}`}>
              <input
                id="ck-pay-online"
                type="radio"
                value="razorpay"
                disabled={!onlinePayments}
                aria-describedby="ck-pay-online-hint"
                {...register('paymentMethod')}
              />
              <span>
                <label htmlFor="ck-pay-online">
                  <strong>Pay online</strong>
                </label>
                <span id="ck-pay-online-hint" className="ck-muted">
                  {onlinePayments
                    ? 'UPI, cards, net banking and wallets via Razorpay.'
                    : 'Online payment is being set up.'}
                </span>
              </span>
            </div>
            {codEnabled && (
              <div className={`ck-pay ${!codAllowedHere ? 'is-disabled' : ''}`}>
                <input
                  id="ck-pay-cod"
                  type="radio"
                  value="cod"
                  disabled={!codAllowedHere}
                  aria-describedby="ck-pay-cod-hint"
                  {...register('paymentMethod')}
                />
                <span>
                  <label htmlFor="ck-pay-cod">
                    <strong>Cash on delivery</strong>
                  </label>
                  <span id="ck-pay-cod-hint" className="ck-muted">
                    {codAllowedHere
                      ? 'Pay when your order arrives.'
                      : quote?.shipping.status === 'available'
                        ? 'Not available for this PIN code.'
                        : 'Enter your PIN code to check availability.'}
                  </span>
                </span>
              </div>
            )}
          </div>
          {fieldError('paymentMethod')}
        </fieldset>
      </div>

      <aside className="ck-summary" aria-label="Order summary">
        <h2 className="ck-summary-title">Order summary</h2>
        {quoteError && (
          <p className="field-error" role="alert">
            Couldn't update totals. Retrying when you change something.
          </p>
        )}
        <ul className="ck-lines">
          {quote?.lines.map((l) => (
            <li key={l.variant_id} className={l.issue ? 'has-issue' : undefined}>
              <span>
                {l.product_name ?? 'Unavailable item'}{' '}
                <span className="ck-muted">
                  · {l.variant_label} × {l.qty}
                </span>
                {l.issue && (
                  <span className="ck-issue">
                    {' '}
                    — {l.issue === 'unavailable' ? 'no longer available' : 'not enough stock'}
                  </span>
                )}
              </span>
              <span className="tabular">{l.issue ? '—' : money(l.line_subtotal_paise)}</span>
            </li>
          ))}
        </ul>
        {quote && quote.issue_count > 0 && (
          <p className="field-error" role="alert">
            Some items need attention. <a href="/cart">Review your bag</a>.
          </p>
        )}

        <div className="ck-coupon">
          <label className="field-label" htmlFor="ck-coupon">
            Coupon code
          </label>
          <div className="ck-row">
            <input
              id="ck-coupon"
              className="input"
              value={couponInput}
              maxLength={30}
              autoComplete="off"
              onChange={(e) => setCouponInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  applyCoupon();
                }
              }}
              aria-describedby="ck-coupon-msg"
              aria-invalid={Boolean(quote?.coupon && quote.coupon.status !== 'applied')}
            />
            <button type="button" className="btn btn-secondary btn-md" onClick={applyCoupon}>
              Apply
            </button>
          </div>
          <p
            id="ck-coupon-msg"
            className={`ck-ship ${quote?.coupon?.status === 'applied' ? 'ok' : 'warn'}`}
            role="status"
          >
            {quote?.coupon?.message ?? ''}
            {coupon && (
              <button
                type="button"
                className="ck-link"
                onClick={() => {
                  setCoupon('');
                  setCouponInput('');
                }}
              >
                Remove
              </button>
            )}
          </p>
        </div>

        {quote && (
          <dl className="ck-totals">
            <div>
              <dt>Subtotal</dt>
              <dd className="tabular">{money(quote.subtotal_paise)}</dd>
            </div>
            {quote.discount_paise > 0 && (
              <div className="ck-discount">
                <dt>Discount</dt>
                <dd className="tabular">−{money(quote.discount_paise)}</dd>
              </div>
            )}
            <div>
              <dt>Delivery</dt>
              <dd className="tabular">
                {shipping?.status === 'available'
                  ? shipping.fee_paise
                    ? money(shipping.fee_paise)
                    : 'Free'
                  : 'Enter PIN code'}
              </dd>
            </div>
            {tb && (
              <div className="ck-tax">
                <dt>Includes GST</dt>
                <dd className="tabular">
                  {tb.type === 'intra'
                    ? `CGST ${money(tb.cgst_paise)} + SGST ${money(tb.sgst_paise)}`
                    : tb.type === 'inter'
                      ? `IGST ${money(tb.igst_paise)}`
                      : money(tb.gst_paise)}
                </dd>
              </div>
            )}
            <div className="ck-total">
              <dt>Total</dt>
              <dd className="tabular" data-testid="ck-total">
                {money(quote.total_paise)}
              </dd>
            </div>
          </dl>
        )}
        <button
          type="submit"
          className="btn btn-primary btn-lg ck-submit"
          // Not disabled while details are missing: pressing it explains what's wrong (a dead
          // button can't be focused and says nothing to keyboard or screen-reader users).
          disabled={submitting || noPaymentMethod}
        >
          {submitting ? 'Placing order…' : paymentMethod === 'cod' ? 'Place order' : 'Pay securely'}
        </button>
        <p className="ck-muted ck-fine">
          Prices include taxes. By placing your order you agree to our{' '}
          <a href="/policies/terms">terms</a>.
        </p>
      </aside>
    </form>
  );
}
