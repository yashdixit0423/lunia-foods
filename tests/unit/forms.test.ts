import { describe, expect, it } from 'vitest';
import {
  enquirySchema,
  fieldErrors,
  newsletterSchema,
  normaliseIndianMobile,
} from '@/lib/validation/forms';

describe('normaliseIndianMobile', () => {
  it.each([
    ['9876543210', '9876543210'],
    ['+91 98765 43210', '9876543210'],
    ['91-98765-43210', '9876543210'],
    ['09876543210', '9876543210'],
  ])('%s → %s', (input, out) => expect(normaliseIndianMobile(input)).toBe(out));

  it.each(['12345', '5876543210', '98765432101', '+1 415 555 0100', ''])('rejects %s', (input) => {
    expect(normaliseIndianMobile(input)).toBeNull();
  });
});

describe('newsletterSchema', () => {
  it('accepts a valid email with consent and lowercases it', () => {
    const r = newsletterSchema.parse({ email: ' Reader@Example.COM ', consent: 'on' });
    expect(r.email).toBe('reader@example.com');
  });
  it('requires consent and a valid email', () => {
    const r = newsletterSchema.safeParse({ email: 'nope' });
    expect(r.success).toBe(false);
    if (!r.success) expect(Object.keys(fieldErrors(r.error)).sort()).toEqual(['consent', 'email']);
  });
});

describe('enquirySchema', () => {
  it('accepts phone-only enquiries and normalises the phone', () => {
    const r = enquirySchema.parse({
      name: 'Asha',
      phone: '+91 98765 43210',
      message: 'Hello there',
    });
    expect(r.phone).toBe('9876543210');
  });
  it('requires email or phone', () => {
    const r = enquirySchema.safeParse({ name: 'Asha', message: 'Hello there' });
    expect(r.success).toBe(false);
    if (!r.success) expect(fieldErrors(r.error).email).toMatch(/email address or phone/);
  });
  it('rejects a bad phone with a helpful message', () => {
    const r = enquirySchema.safeParse({ name: 'A', phone: '12345', message: 'Hello there' });
    expect(r.success).toBe(false);
    if (!r.success) expect(fieldErrors(r.error).phone).toMatch(/10-digit/);
  });
  it('enforces message length', () => {
    expect(enquirySchema.safeParse({ name: 'A', email: 'a@b.co', message: 'hi' }).success).toBe(
      false,
    );
    expect(
      enquirySchema.safeParse({ name: 'A', email: 'a@b.co', message: 'x'.repeat(4001) }).success,
    ).toBe(false);
  });
});
