import { describe, expect, it } from 'vitest';
import {
  CART_KEY,
  createCart,
  MAX_QTY_PER_LINE,
  parseCart,
  type KeyValueStore,
} from '@/lib/cart/store';

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';

function memoryStore(): KeyValueStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
}

describe('cart store', () => {
  it('stores only variant ids and quantities — never prices', () => {
    const store = memoryStore();
    const cart = createCart(store);
    cart.add(A, 2);
    expect(JSON.parse(store.data.get(CART_KEY) ?? '[]')).toEqual([{ variantId: A, qty: 2 }]);
  });

  it('dedupes by variant and clamps to the max quantity', () => {
    const cart = createCart(memoryStore());
    cart.add(A, 2, 4);
    cart.add(A, 5, 4);
    expect(cart.lines()).toEqual([{ variantId: A, qty: 4 }]);
    expect(cart.count()).toBe(4);
  });

  it('setQty 0 removes the line; remove and clear work', () => {
    const cart = createCart(memoryStore());
    cart.add(A, 1);
    cart.add(B, 3);
    cart.setQty(A, 0);
    expect(cart.lines()).toEqual([{ variantId: B, qty: 3 }]);
    cart.remove(B);
    expect(cart.lines()).toEqual([]);
    cart.add(A, 1);
    cart.clear();
    expect(cart.count()).toBe(0);
  });

  it('swaps pack size and merges into an existing line', () => {
    const cart = createCart(memoryStore());
    cart.add(A, 2);
    cart.add(B, 1);
    cart.swap(A, B);
    expect(cart.lines()).toEqual([{ variantId: B, qty: 3 }]);
  });

  it('ignores invalid ids and quantities', () => {
    const cart = createCart(memoryStore());
    cart.add('not-a-uuid', 1);
    cart.add(A, 0);
    cart.add(A, 1.5);
    expect(cart.lines()).toEqual([]);
  });

  it('sanitises tampered storage (prices, junk, duplicates, huge qty)', () => {
    const raw = JSON.stringify([
      { variantId: A, qty: 2, price: 1 },
      { variantId: A, qty: 500 },
      { variantId: 'x', qty: 1 },
      'junk',
      { variantId: B, qty: -1 },
    ]);
    expect(parseCart(raw)).toEqual([{ variantId: A, qty: MAX_QTY_PER_LINE }]);
    expect(parseCart('{not json')).toEqual([]);
  });

  it('works without storage (in-memory fallback) and emits changes', () => {
    const seen: number[] = [];
    const cart = createCart(null, (lines) => seen.push(lines.length));
    cart.add(A, 1);
    cart.add(B, 1);
    expect(cart.count()).toBe(2);
    expect(seen).toEqual([1, 2]);
  });
});
