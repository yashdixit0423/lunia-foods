/**
 * "Orders [9]" count badges (customer account + admin). One formatter for both so the
 * storefront and the admin always agree.
 *   0 / unknown → no badge · 1–999 → the number · 1000+ → "999+"
 */
export const BADGE_MAX = 999;

const valid = (count: number | null | undefined): count is number =>
  typeof count === 'number' && Number.isFinite(count) && count > 0;

/** Text inside the pill, or null when no badge should be shown. */
export function badgeText(count: number | null | undefined): string | null {
  if (!valid(count)) return null;
  return count > BADGE_MAX ? `${BADGE_MAX}+` : String(Math.floor(count));
}

/**
 * What screen readers hear after the link text: "Orders, 9 orders". `noun` is singular/plural,
 * e.g. ['open order', 'open orders'] for the admin.
 */
export function badgeLabel(
  count: number | null | undefined,
  noun: readonly [singular: string, plural: string] = ['order', 'orders'],
): string | null {
  if (!valid(count)) return null;
  if (count > BADGE_MAX) return `more than ${BADGE_MAX} ${noun[1]}`;
  const n = Math.floor(count);
  return `${n} ${n === 1 ? noun[0] : noun[1]}`;
}

/** Full accessible name for a link that carries a badge: "Orders, 9 orders" (or just "Orders"). */
export function badgedLinkLabel(
  text: string,
  count: number | null | undefined,
  noun?: readonly [singular: string, plural: string],
): string {
  const label = badgeLabel(count, noun);
  return label ? `${text}, ${label}` : text;
}
