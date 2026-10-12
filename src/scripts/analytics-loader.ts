/**
 * Consent-gated vendor loader. Included only when a GA4 or Meta Pixel ID is configured
 * (see ConsentBanner.astro). Until the visitor allows analytics nothing is requested from
 * Google or Meta. Events from this page view are buffered and either flushed on "Allow"
 * or dropped on "Decline".
 */
import {
  ANALYTICS_EVENT,
  CONSENT_EVENT,
  GA4_ID,
  PIXEL_ID,
  readConsent,
  toGa4,
  toPixel,
  type AnalyticsEvent,
  type Consent,
} from '@/lib/analytics';

type Fn = (...args: unknown[]) => void;
declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: Fn;
    fbq?: Fn & { queue?: unknown[]; callMethod?: Fn; loaded?: boolean; version?: string };
    _fbq?: unknown;
  }
}

function inject(src: string) {
  const s = document.createElement('script');
  s.async = true;
  s.src = src;
  document.head.append(s);
}

function loadGa4(id: string) {
  window.dataLayer = window.dataLayer ?? [];
  window.gtag = function gtag() {
    // gtag.js reads the `arguments` object, not an array.
    // eslint-disable-next-line prefer-rest-params
    window.dataLayer?.push(arguments);
  };
  window.gtag('js', new Date());
  window.gtag('config', id);
  inject(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`);
}

type Fbq = Fn & { queue: unknown[]; callMethod?: Fn; loaded: boolean; version: string; push?: Fn };

function loadPixel(id: string) {
  // Meta's standard stub: queue calls until fbevents.js takes over.
  const fbq = ((...args: unknown[]) => {
    if (fbq.callMethod) fbq.callMethod(...args);
    else fbq.queue.push(args);
  }) as Fbq;
  fbq.queue = [];
  fbq.loaded = true;
  fbq.version = '2.0';
  fbq.push = fbq;
  window.fbq = fbq;
  window._fbq = fbq;
  inject('https://connect.facebook.net/en_US/fbevents.js');
  fbq('init', id);
  fbq('track', 'PageView');
}

export function startAnalytics(cfg: { ga4?: string | undefined; pixel?: string | undefined }) {
  const ga4 = cfg.ga4 && GA4_ID.test(cfg.ga4) ? cfg.ga4 : null;
  const pixel = cfg.pixel && PIXEL_ID.test(cfg.pixel) ? cfg.pixel : null;
  if (!ga4 && !pixel) return;

  let state: Consent | null = readConsent();
  let loaded = false;
  let buffer: AnalyticsEvent[] = [...(window.lfEvents ?? [])];

  const send = (e: AnalyticsEvent) => {
    if (ga4) window.gtag?.('event', ...toGa4(e));
    if (pixel) window.fbq?.(...toPixel(e));
  };
  const load = () => {
    if (loaded) return;
    loaded = true;
    if (ga4) loadGa4(ga4);
    if (pixel) loadPixel(pixel);
    buffer.forEach(send);
    buffer = [];
  };

  window.addEventListener(ANALYTICS_EVENT, (ev) => {
    const e = (ev as CustomEvent<AnalyticsEvent>).detail;
    if (state === 'granted') send(e);
    else if (state === null) buffer.push(e);
  });
  window.addEventListener(CONSENT_EVENT, (ev) => {
    state = (ev as CustomEvent<Consent>).detail;
    if (state === 'granted') load();
    else buffer = [];
    // Withdrawing consent can't unload scripts already running; the next page load stays clean.
  });
  if (state === 'granted') load();
}
