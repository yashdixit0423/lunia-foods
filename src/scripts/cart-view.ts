// <cart-view mode="drawer|page">: renders the bag from a SERVER quote (/api/quote).
// The browser only knows variant ids + quantities; every price, discount, shipping
// fee and tax figure shown here comes from quote_cart() in the database.
import { lineItems, rupees, track } from '@/lib/analytics';
import { getCart, onCartChange, type CartLine } from '@/lib/cart/store';
import type { Quote, QuoteLine } from '@/lib/checkout/quote';
import { INDIAN_STATES } from '@/lib/india';
import { buildWaLink, cartItemsText, renderTemplate } from '@/lib/whatsapp';

const inr = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 2,
});
const money = (paise: number) => inr.format(paise / 100).replace(/\.00$/, '');
const SESSION_KEY = 'lf-cart-prefs';

const ISSUE_TEXT: Record<string, string> = {
  unavailable: 'No longer available.',
  out_of_stock: 'Out of stock.',
  insufficient_stock: 'Only a few left — reduce the quantity.',
  below_min_qty: 'Below the minimum quantity.',
  above_max_qty: 'Above the maximum per order.',
};

interface Prefs {
  pincode?: string | undefined;
  state?: string | undefined;
  coupon?: string | undefined;
}
function readPrefs(): Prefs {
  try {
    return JSON.parse(sessionStorage.getItem(SESSION_KEY) ?? '{}') as Prefs;
  } catch {
    return {};
  }
}
function writePrefs(p: Prefs) {
  try {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(p));
  } catch {
    /* storage blocked */
  }
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | boolean | undefined> = {},
  ...children: (Node | string | null | undefined | false)[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === false) continue;
    if (k === 'text') node.textContent = String(v);
    else node.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children) if (c) node.append(c);
  return node;
}

class CartView extends HTMLElement {
  private quote: Quote | null = null;
  private seq = 0;
  private timer: number | undefined;
  private unsubscribe: (() => void) | undefined;

  get mode(): 'drawer' | 'page' {
    return this.getAttribute('mode') === 'page' ? 'page' : 'drawer';
  }

  connectedCallback() {
    this.unsubscribe = onCartChange(() => this.refresh());
    this.refresh(0);
  }
  disconnectedCallback() {
    this.unsubscribe?.();
  }

  /** Debounced re-quote; responses that arrive out of order are dropped. */
  refresh(delay = 150) {
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => void this.load(), delay);
  }

  private async load() {
    const lines = getCart().lines();
    if (!lines.length) {
      this.quote = null;
      this.render();
      return;
    }
    const mySeq = ++this.seq;
    this.setAttribute('aria-busy', 'true');
    const prefs = this.mode === 'page' ? readPrefs() : {};
    try {
      const res = await fetch('/api/quote', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ items: lines, ...prefs }),
      });
      const data = (await res.json()) as { ok: boolean; quote?: Quote };
      if (mySeq !== this.seq) return;
      if (!data.ok || !data.quote) throw new Error('quote failed');
      this.quote = data.quote;
      this.render();
    } catch {
      if (mySeq !== this.seq) return;
      this.renderError();
    } finally {
      if (mySeq === this.seq) this.removeAttribute('aria-busy');
    }
  }

  private renderError() {
    this.replaceChildren(
      el(
        'div',
        { class: 'cv-empty', role: 'alert' },
        el('p', { text: "We couldn't load your bag right now." }),
        el('button', {
          type: 'button',
          class: 'btn btn-secondary btn-md',
          'data-retry': true,
          text: 'Try again',
        }),
      ),
    );
    this.querySelector('[data-retry]')?.addEventListener('click', () => this.refresh(0));
  }

  private render() {
    // Keep focus on the equivalent control after re-rendering.
    const focusKey = (document.activeElement as HTMLElement | null)?.dataset?.focusKey;

    if (!this.quote || this.quote.lines.length === 0) {
      this.replaceChildren(
        el(
          'div',
          { class: 'cv-empty' },
          el('p', { class: 'cv-empty-title', text: 'Your bag is empty' }),
          el('a', { href: '/shop', class: 'btn btn-primary btn-md', text: 'Start shopping' }),
        ),
      );
      return;
    }
    const q = this.quote;
    const list = el('ul', { class: 'cv-lines', 'aria-label': 'Items in your bag' });
    for (const line of q.lines) list.append(this.renderLine(line));

    const summary = this.renderSummary(q);
    const children: Node[] = [list];
    if (this.mode === 'page') children.push(this.renderExtras(q));
    children.push(summary);
    this.replaceChildren(...children);

    if (focusKey)
      this.querySelector<HTMLElement>(`[data-focus-key="${CSS.escape(focusKey)}"]`)?.focus();
  }

  private renderLine(line: QuoteLine): HTMLLIElement {
    const id = line.variant_id;
    const name = line.product_name ?? 'Unavailable item';
    const li = el('li', { class: `cv-line${line.issue ? ' has-issue' : ''}` });
    const img = line.image
      ? el('img', {
          src: line.image,
          alt: '',
          width: '72',
          height: '90',
          loading: 'lazy',
          class: 'cv-img',
        })
      : el('div', { class: 'cv-img cv-img-empty', 'aria-hidden': 'true' });

    const title = line.product_slug
      ? el('a', { href: `/product/${line.product_slug}`, class: 'cv-name', text: name })
      : el('span', { class: 'cv-name', text: name });

    let variant: HTMLElement;
    const siblings = line.siblings ?? [];
    if (siblings.length > 1 && !line.issue?.startsWith('unavail')) {
      const select = el('select', {
        class: 'cv-variant input',
        'aria-label': `Pack size for ${name}`,
        'data-focus-key': `v-${id}`,
      });
      for (const s of siblings) {
        const o = el('option', { value: s.id, text: `${s.label} · ${money(s.price_paise)}` });
        if (s.id === id) o.selected = true;
        select.append(o);
      }
      select.addEventListener('change', () => getCart().swap(id, select.value));
      variant = select;
    } else {
      variant = el('span', { class: 'cv-label', text: line.variant_label ?? '' });
    }

    const max = Math.max(1, Math.max(line.max_orderable, line.issue ? 0 : line.qty));
    const qtyInput = el('input', {
      type: 'number',
      inputmode: 'numeric',
      class: 'cv-qty-input tabular',
      value: String(line.qty),
      min: '1',
      max: String(max),
      'aria-label': `Quantity of ${name}`,
      'data-focus-key': `q-${id}`,
    });
    const set = (n: number) => getCart().setQty(id, Math.max(1, Math.min(max, n)));
    qtyInput.addEventListener('change', () => set(Number(qtyInput.value)));
    const dec = el('button', {
      type: 'button',
      class: 'cv-qty-btn',
      'aria-label': `Decrease quantity of ${name}`,
      'data-focus-key': `d-${id}`,
      text: '−',
      disabled: line.qty <= 1,
    });
    dec.addEventListener('click', () => set(line.qty - 1));
    const inc = el('button', {
      type: 'button',
      class: 'cv-qty-btn',
      'aria-label': `Increase quantity of ${name}`,
      'data-focus-key': `i-${id}`,
      text: '+',
      disabled: line.qty >= max,
    });
    inc.addEventListener('click', () => set(line.qty + 1));
    const remove = el('button', {
      type: 'button',
      class: 'cv-remove',
      'data-focus-key': `r-${id}`,
      text: 'Remove',
    });
    remove.setAttribute('aria-label', `Remove ${name}`);
    remove.addEventListener('click', () => {
      getCart().remove(id);
      const items = lineItems([line]);
      if (items.length)
        track({
          event: 'remove_from_cart',
          currency: 'INR',
          value: rupees((line.unit_price_paise ?? 0) * line.qty),
          items,
        });
    });

    const price =
      line.unit_price_paise != null
        ? el('span', { class: 'cv-unit tabular', text: `${money(line.unit_price_paise)} each` })
        : null;
    const total = line.issue
      ? null
      : el('span', { class: 'cv-total tabular', text: money(line.line_subtotal_paise) });
    const issue = line.issue
      ? el('p', {
          class: 'cv-issue',
          role: 'status',
          text: ISSUE_TEXT[line.issue] ?? 'Unavailable.',
        })
      : null;

    li.append(
      img,
      el(
        'div',
        { class: 'cv-body' },
        title,
        el('div', { class: 'cv-meta' }, variant, price),
        issue,
        el(
          'div',
          { class: 'cv-controls' },
          el(
            'div',
            { class: 'cv-qty', role: 'group', 'aria-label': `Quantity of ${name}` },
            dec,
            qtyInput,
            inc,
          ),
          remove,
        ),
      ),
      el('div', { class: 'cv-right' }, total),
    );
    return li;
  }

  private renderExtras(q: Quote): HTMLElement {
    const prefs = readPrefs();
    const wrap = el('div', { class: 'cv-extras' });

    // Coupon
    const couponForm = el('form', { class: 'cv-form', novalidate: true });
    const couponInput = el('input', {
      id: 'cv-coupon',
      name: 'coupon',
      class: 'input',
      value: prefs.coupon ?? '',
      autocomplete: 'off',
      maxlength: '30',
      'aria-describedby': 'cv-coupon-msg',
      'data-focus-key': 'coupon',
    });
    const couponMsg = el('p', { id: 'cv-coupon-msg', class: 'cv-msg', role: 'status' });
    if (q.coupon) {
      couponMsg.textContent = q.coupon.message;
      couponMsg.dataset.tone = q.coupon.status === 'applied' ? 'success' : 'error';
      if (q.coupon.status !== 'applied') couponInput.setAttribute('aria-invalid', 'true');
    }
    const couponBtn = el('button', {
      type: 'submit',
      class: 'btn btn-secondary btn-md',
      text: 'Apply',
      'data-focus-key': 'coupon-apply',
    });
    couponForm.append(
      el('label', { for: 'cv-coupon', class: 'field-label', text: 'Coupon code' }),
      el('div', { class: 'cv-row' }, couponInput, couponBtn),
      couponMsg,
    );
    if (prefs.coupon) {
      const rm = el('button', {
        type: 'button',
        class: 'cv-link',
        text: 'Remove coupon',
        'data-focus-key': 'coupon-remove',
      });
      rm.addEventListener('click', () => {
        writePrefs({ ...readPrefs(), coupon: undefined });
        this.refresh(0);
      });
      couponForm.append(rm);
    }
    couponForm.addEventListener('submit', (e) => {
      e.preventDefault();
      writePrefs({ ...readPrefs(), coupon: couponInput.value.trim() || undefined });
      this.refresh(0);
    });

    // Delivery estimate
    const pinForm = el('form', { class: 'cv-form', novalidate: true });
    const pin = el('input', {
      id: 'cv-pin',
      name: 'pincode',
      class: 'input',
      inputmode: 'numeric',
      maxlength: '6',
      pattern: '[1-9][0-9]{5}',
      value: prefs.pincode ?? '',
      autocomplete: 'postal-code',
      'aria-describedby': 'cv-pin-msg',
      'data-focus-key': 'pin',
    });
    const state = el('select', {
      id: 'cv-state',
      name: 'state',
      class: 'input',
      autocomplete: 'address-level1',
      'aria-label': 'State',
      'data-focus-key': 'state',
    });
    state.append(el('option', { value: '', text: 'State' }));
    for (const [code, label] of INDIAN_STATES) {
      const o = el('option', { value: code, text: label });
      if (code === prefs.state) o.selected = true;
      state.append(o);
    }
    const pinMsg = el('p', { id: 'cv-pin-msg', class: 'cv-msg', role: 'status' });
    if (q.shipping.status === 'available') {
      pinMsg.textContent = q.shipping.fee_paise
        ? `Delivery: ${money(q.shipping.fee_paise)}`
        : 'Free delivery';
      pinMsg.dataset.tone = 'success';
    } else if (q.shipping.status !== 'needs_pincode') {
      pinMsg.textContent = q.shipping.message ?? '';
      pinMsg.dataset.tone = 'error';
      if (q.shipping.status === 'invalid_pincode') pin.setAttribute('aria-invalid', 'true');
    }
    pinForm.append(
      el('label', { for: 'cv-pin', class: 'field-label', text: 'Delivery PIN code' }),
      el(
        'div',
        { class: 'cv-row' },
        pin,
        state,
        el('button', {
          type: 'submit',
          class: 'btn btn-secondary btn-md',
          text: 'Check',
          'data-focus-key': 'pin-check',
        }),
      ),
      pinMsg,
    );
    pinForm.addEventListener('submit', (e) => {
      e.preventDefault();
      writePrefs({
        ...readPrefs(),
        pincode: pin.value.trim() || undefined,
        state: state.value || undefined,
      });
      this.refresh(0);
    });

    wrap.append(couponForm, pinForm);
    return wrap;
  }

  private renderSummary(q: Quote): HTMLElement {
    const rows: [string, string, string?][] = [['Subtotal', money(q.subtotal_paise)]];
    if (q.discount_paise > 0)
      rows.push([
        `Discount${q.coupon?.code ? ` (${q.coupon.code})` : ''}`,
        `−${money(q.discount_paise)}`,
        'discount',
      ]);
    if (this.mode === 'page') {
      rows.push([
        'Delivery',
        q.shipping.status === 'available'
          ? q.shipping.fee_paise
            ? money(q.shipping.fee_paise)
            : 'Free'
          : 'Calculated at checkout',
      ]);
      const tb = q.tax_breakdown;
      const taxText =
        tb.type === 'intra'
          ? `CGST ${money(tb.cgst_paise)} + SGST ${money(tb.sgst_paise)}`
          : tb.type === 'inter'
            ? `IGST ${money(tb.igst_paise)}`
            : money(tb.gst_paise);
      rows.push(['Includes GST', taxText, 'tax']);
    }
    const dl = el('dl', { class: 'cv-summary-rows' });
    for (const [k, v, cls] of rows)
      dl.append(
        el(
          'div',
          { class: `cv-sum-row ${cls ?? ''}` },
          el('dt', { text: k }),
          el('dd', { class: 'tabular', text: v }),
        ),
      );
    const totalLabel =
      this.mode === 'page' && q.shipping.status === 'available' ? 'Total' : 'Total before delivery';
    const totalValue = this.mode === 'page' ? q.total_paise : q.subtotal_paise - q.discount_paise;
    dl.append(
      el(
        'div',
        { class: 'cv-sum-row cv-sum-total' },
        el('dt', { text: totalLabel }),
        el('dd', { class: 'tabular', text: money(totalValue) }),
      ),
    );

    const blocked = q.issue_count > 0 || q.item_count === 0;
    const checkout = el('a', {
      href: blocked ? undefined : '/checkout',
      class: 'btn btn-primary btn-lg cv-checkout',
      role: blocked ? 'link' : undefined,
      'aria-disabled': blocked ? 'true' : undefined,
      text: 'Checkout',
    });
    const actions = el('div', { class: 'cv-actions' }, checkout);
    // WhatsApp enquiry (bag page): items only, plus a clear "not an order" line from the template.
    const waPhone = this.dataset.waPhone;
    const waTemplate = this.dataset.waTemplate;
    const validLines = q.lines.filter((l) => !l.issue && l.product_name);
    if (this.mode === 'page' && waPhone && waTemplate && validLines.length) {
      const href = buildWaLink(
        waPhone,
        renderTemplate(waTemplate, {
          items: cartItemsText(
            validLines.map((l) => ({
              name: l.product_name ?? '',
              label: l.variant_label ?? '',
              qty: l.qty,
            })),
          ),
        }),
      );
      if (href) {
        actions.append(
          el('a', {
            href,
            class: 'btn btn-secondary btn-lg',
            'data-wa-context': 'cart',
            target: '_blank',
            rel: 'noopener',
            text: 'Ask about these items on WhatsApp',
          }),
        );
      }
    }
    if (this.mode === 'drawer')
      actions.append(
        el('a', { href: '/cart', class: 'btn btn-secondary btn-lg', text: 'View bag' }),
      );
    const note =
      blocked && q.issue_count > 0
        ? el('p', {
            class: 'cv-msg',
            'data-tone': 'error',
            role: 'status',
            text: 'Please fix the highlighted items before checking out.',
          })
        : null;
    return el('section', { class: 'cv-summary', 'aria-label': 'Order summary' }, dl, note, actions);
  }
}

if (!customElements.get('cart-view')) customElements.define('cart-view', CartView);

export type { CartLine };
