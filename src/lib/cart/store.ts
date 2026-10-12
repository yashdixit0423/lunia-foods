/**
 * Client cart: persisted to localStorage as [{ variantId, qty }] only — never
 * prices. Every total is computed on the server (quote_cart) from these ids.
 */
export interface CartLine {
  variantId: string;
  qty: number;
}

export const CART_KEY = 'lf-cart-v1';
export const CART_EVENT = 'lf:cart';
export const MAX_LINES = 30;
export const MAX_QTY_PER_LINE = 99;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function defaultStorage(): KeyValueStore | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

/** Parse and sanitise whatever is in storage; anything malformed is dropped. */
export function parseCart(raw: string | null): CartLine[] {
  if (!raw) return [];
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(data)) return [];
  const merged = new Map<string, number>();
  for (const entry of data) {
    if (!entry || typeof entry !== 'object') continue;
    const { variantId, qty } = entry as Record<string, unknown>;
    if (typeof variantId !== 'string' || !UUID.test(variantId)) continue;
    if (typeof qty !== 'number' || !Number.isInteger(qty) || qty < 1) continue;
    merged.set(variantId, Math.min(MAX_QTY_PER_LINE, (merged.get(variantId) ?? 0) + qty));
  }
  return [...merged].slice(0, MAX_LINES).map(([variantId, qty]) => ({ variantId, qty }));
}

export function createCart(
  storage: KeyValueStore | null = defaultStorage(),
  emit?: (lines: CartLine[]) => void,
) {
  let memory: CartLine[] = [];

  const read = (): CartLine[] => (storage ? parseCart(storage.getItem(CART_KEY)) : memory);
  const write = (lines: CartLine[]) => {
    const clean = parseCart(JSON.stringify(lines));
    if (storage) {
      try {
        if (clean.length) storage.setItem(CART_KEY, JSON.stringify(clean));
        else storage.removeItem(CART_KEY);
      } catch {
        memory = clean; // quota/blocked storage: keep this page view working
      }
    } else {
      memory = clean;
    }
    emit?.(clean);
    return clean;
  };

  return {
    lines: read,
    count: () => read().reduce((n, l) => n + l.qty, 0),
    /** Adds qty, merging with an existing line; clamps to `maxQty` when given. */
    add(variantId: string, qty: number, maxQty = MAX_QTY_PER_LINE): CartLine[] {
      if (!UUID.test(variantId) || !Number.isInteger(qty) || qty < 1) return read();
      const lines = read();
      const existing = lines.find((l) => l.variantId === variantId);
      const cap = Math.max(1, Math.min(maxQty, MAX_QTY_PER_LINE));
      if (existing) existing.qty = Math.min(cap, existing.qty + qty);
      else if (lines.length < MAX_LINES) lines.push({ variantId, qty: Math.min(cap, qty) });
      return write(lines);
    },
    setQty(variantId: string, qty: number): CartLine[] {
      const lines = read();
      const next =
        qty <= 0
          ? lines.filter((l) => l.variantId !== variantId)
          : lines.map((l) =>
              l.variantId === variantId
                ? { ...l, qty: Math.min(MAX_QTY_PER_LINE, Math.floor(qty)) }
                : l,
            );
      return write(next);
    },
    /** Replace one variant with another (pack-size switch), merging if the target exists. */
    swap(fromId: string, toId: string): CartLine[] {
      const lines = read();
      const from = lines.find((l) => l.variantId === fromId);
      if (!from || !UUID.test(toId)) return lines;
      const rest = lines.filter((l) => l.variantId !== fromId);
      const target = rest.find((l) => l.variantId === toId);
      if (target) target.qty = Math.min(MAX_QTY_PER_LINE, target.qty + from.qty);
      else rest.push({ variantId: toId, qty: from.qty });
      return write(rest);
    },
    remove(variantId: string): CartLine[] {
      return write(read().filter((l) => l.variantId !== variantId));
    },
    clear(): CartLine[] {
      return write([]);
    },
  };
}

export type Cart = ReturnType<typeof createCart>;

/** Browser singleton that broadcasts changes to this tab and syncs across tabs. */
let browserCart: Cart | null = null;
export function getCart(): Cart {
  browserCart ??= createCart(defaultStorage(), (lines) => {
    window.dispatchEvent(new CustomEvent<CartLine[]>(CART_EVENT, { detail: lines }));
  });
  return browserCart;
}

export function onCartChange(fn: (lines: CartLine[]) => void): () => void {
  const local = (e: Event) => fn((e as CustomEvent<CartLine[]>).detail);
  const cross = (e: StorageEvent) => {
    if (e.key === CART_KEY) fn(parseCart(e.newValue));
  };
  window.addEventListener(CART_EVENT, local);
  window.addEventListener('storage', cross);
  return () => {
    window.removeEventListener(CART_EVENT, local);
    window.removeEventListener('storage', cross);
  };
}
