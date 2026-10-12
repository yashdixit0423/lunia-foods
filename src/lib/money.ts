/**
 * Money is stored and calculated in integer paise (1 INR = 100 paise).
 * Formatting to rupees happens only at render time.
 */
export type Paise = number;

export class MoneyError extends Error {
  override name = 'MoneyError';
}

export function assertPaise(value: number, label = 'amount'): asserts value is Paise {
  if (!Number.isSafeInteger(value)) {
    throw new MoneyError(`${label} must be a safe integer number of paise, got ${value}`);
  }
}

/** Convert a rupee string such as "249" or "249.50" to paise without float drift. */
export function rupeesToPaise(rupees: string): Paise {
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(rupees.trim());
  if (!match) throw new MoneyError(`Invalid rupee amount: "${rupees}"`);
  const whole = Number(match[1]);
  const fraction = Number((match[2] ?? '').padEnd(2, '0'));
  const paise = whole * 100 + fraction;
  assertPaise(paise);
  return paise;
}

export function sumPaise(values: readonly Paise[]): Paise {
  let total = 0;
  for (const v of values) {
    assertPaise(v);
    total += v;
  }
  assertPaise(total, 'total');
  return total;
}

export function multiplyPaise(unit: Paise, qty: number): Paise {
  assertPaise(unit, 'unit price');
  if (!Number.isSafeInteger(qty) || qty < 0) throw new MoneyError(`Invalid quantity: ${qty}`);
  const result = unit * qty;
  assertPaise(result, 'line total');
  return result;
}

const inrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const inrWholeFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

/** Format paise as INR. Whole-rupee amounts drop the ".00" unless `alwaysDecimals` is set. */
export function formatINR(paise: Paise, { alwaysDecimals = false } = {}): string {
  assertPaise(paise);
  const formatter = !alwaysDecimals && paise % 100 === 0 ? inrWholeFormatter : inrFormatter;
  return formatter.format(paise / 100);
}
