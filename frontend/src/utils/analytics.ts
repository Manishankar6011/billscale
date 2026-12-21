/**
 * Analytics (GA4 + Meta Pixel) & UTM Attribution utilities.
 * Safely no-ops when VITE_GA_MEASUREMENT_ID or VITE_META_PIXEL_ID are not set.
 */

export interface AttributionData {
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  utmContent?: string;
  utmTerm?: string;
  refCode?: string;
  landingPath?: string;
  capturedAt?: string;
}

const ATTRIBUTION_STORAGE_KEY = 'billscale_attribution';

const GA_MEASUREMENT_ID = (import.meta.env.VITE_GA_MEASUREMENT_ID || '').trim();
const META_PIXEL_ID = (import.meta.env.VITE_META_PIXEL_ID || '').trim();

let initialized = false;

declare global {
  interface Window {
    dataLayer?: any[];
    gtag?: (...args: any[]) => void;
    fbq?: (...args: any[]) => void;
    _fbq?: any;
  }
}

export function initAnalytics(): void {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  if (GA_MEASUREMENT_ID && !window.gtag) {
    window.dataLayer = window.dataLayer || [];
    window.gtag = function gtag(...args: any[]) {
      window.dataLayer!.push(args);
    };
    window.gtag('js', new Date());
    window.gtag('config', GA_MEASUREMENT_ID, { send_page_view: false });

    const script = document.createElement('script');
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(GA_MEASUREMENT_ID)}`;
    document.head.appendChild(script);
  }

  if (META_PIXEL_ID && !window.fbq) {
    (function (f: any, b: Document, e: string, v: string) {
      if (f.fbq) return;
      const n: any = (f.fbq = function (...args: any[]) {
        if (n.callMethod) {
          n.callMethod.apply(n, args);
        } else {
          n.queue.push(args);
        }
      });
      if (!f._fbq) f._fbq = n;
      n.push = n;
      n.loaded = true;
      n.version = '2.0';
      n.queue = [];
      const t = b.createElement(e) as HTMLScriptElement;
      t.async = true;
      t.src = v;
      const s = b.getElementsByTagName(e)[0];
      if (s?.parentNode) {
        s.parentNode.insertBefore(t, s);
      } else {
        b.head.appendChild(t);
      }
    })(window, document, 'script', 'https://connect.facebook.net/en_US/fbevents.js');

    (window as any).fbq?.('init', META_PIXEL_ID);
  }
}

export function trackPageView(path: string): void {
  if (typeof window === 'undefined') return;
  initAnalytics();

  if (GA_MEASUREMENT_ID && window.gtag) {
    window.gtag('event', 'page_view', {
      page_path: path,
      page_location: window.location.href,
    });
  }

  if (META_PIXEL_ID && window.fbq) {
    window.fbq('track', 'PageView');
  }
}

const STANDARD_META_EVENTS = new Set([
  'CompleteRegistration',
  'Lead',
  'Purchase',
  'InitiateCheckout',
  'ViewContent',
]);

export function trackEvent(eventName: string, params?: Record<string, any>): void {
  if (typeof window === 'undefined') return;
  initAnalytics();

  if (GA_MEASUREMENT_ID && window.gtag) {
    window.gtag('event', eventName, params || {});
  }

  if (META_PIXEL_ID && window.fbq) {
    if (STANDARD_META_EVENTS.has(eventName)) {
      window.fbq('track', eventName, params || {});
    } else {
      window.fbq('trackCustom', eventName, params || {});
    }
  }
}

export function captureAttributionFromUrl(search?: string, pathname?: string): void {
  if (typeof window === 'undefined') return;
  const params = new URLSearchParams(search ?? window.location.search);

  const utmSource = params.get('utm_source')?.trim();
  const utmMedium = params.get('utm_medium')?.trim();
  const utmCampaign = params.get('utm_campaign')?.trim();
  const utmContent = params.get('utm_content')?.trim();
  const utmTerm = params.get('utm_term')?.trim();
  const refCode = params.get('ref')?.trim().toUpperCase();

  if (!utmSource && !utmMedium && !utmCampaign && !utmContent && !utmTerm && !refCode) {
    return;
  }

  const existing = getStoredAttribution() || {};
  const updated: AttributionData = {
    ...existing,
    ...(utmSource ? { utmSource } : {}),
    ...(utmMedium ? { utmMedium } : {}),
    ...(utmCampaign ? { utmCampaign } : {}),
    ...(utmContent ? { utmContent } : {}),
    ...(utmTerm ? { utmTerm } : {}),
    ...(refCode ? { refCode } : {}),
    landingPath: existing.landingPath || pathname || window.location.pathname,
    capturedAt: existing.capturedAt || new Date().toISOString(),
  };

  try {
    localStorage.setItem(ATTRIBUTION_STORAGE_KEY, JSON.stringify(updated));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function getStoredAttribution(): AttributionData | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(ATTRIBUTION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}
