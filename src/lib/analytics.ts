/**
 * Minimal event bus. Pushes to window.dataLayer (GA4/GTM, wired in Phase 6 only
 * after consent) and emits a DOM event so tests and other listeners can observe.
 */
export type AnalyticsEvent =
  | {
      event: 'whatsapp_click';
      context: 'floating' | 'product' | 'cart' | 'order' | 'banner' | 'contact';
    }
  | { event: string; [key: string]: unknown };

declare global {
  interface Window {
    dataLayer?: unknown[];
  }
}

export function track(payload: AnalyticsEvent): void {
  if (typeof window === 'undefined') return;
  window.dataLayer = window.dataLayer ?? [];
  window.dataLayer.push(payload);
  window.dispatchEvent(new CustomEvent('lf:analytics', { detail: payload }));
}
