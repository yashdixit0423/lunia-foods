import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Reads the real token file so the test fails if a token drifts.
const css = readFileSync('src/styles/tokens.css', 'utf8');
const token = (name: string): string => {
  const m = new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`).exec(css);
  if (!m?.[1]) throw new Error(`token --${name} not found`);
  return m[1];
};

const luminance = (hex: string): number => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string): number => {
  const [hi, lo] = [luminance(token(a)), luminance(token(b))].sort((x, y) => y - x) as [
    number,
    number,
  ];
  return (hi + 0.05) / (lo + 0.05);
};

// [foreground, background, minimum] — 4.5 body text, 3 for large text / UI parts.
const PAIRS: [string, string, number][] = [
  ['ink', 'ivory', 4.5],
  ['ink', 'cream', 4.5],
  ['muted', 'ivory', 4.5],
  ['muted', 'cream', 4.5],
  ['muted', 'white', 4.5],
  ['green-700', 'ivory', 4.5],
  ['green-700', 'cream', 4.5],
  ['green-900', 'cream', 4.5],
  ['ivory', 'green-700', 4.5],
  ['ivory', 'green-900', 4.5],
  ['cream', 'green-900', 4.5],
  ['gold', 'green-900', 4.5],
  ['gold-deep', 'ivory', 4.5],
  ['gold-deep', 'cream', 4.5],
  ['gold-deep', 'white', 4.5],
  ['ivory', 'brown', 4.5],
  ['gold', 'brown-900', 4.5],
  ['gold', 'brown', 4.5],
  ['cream', 'brown', 4.5],
  ['danger', 'ivory', 4.5],
  ['danger', 'white', 4.5],
  ['success', 'ivory', 4.5],
];

describe('design token contrast (WCAG 2.x)', () => {
  it.each(PAIRS)('%s on %s ≥ %s:1', (fg, bg, min) => {
    expect(contrast(fg, bg)).toBeGreaterThanOrEqual(min);
  });

  it('documents why raw gold is not used for text on ivory', () => {
    expect(contrast('gold', 'ivory')).toBeLessThan(3);
  });
});
