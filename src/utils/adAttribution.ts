import { AdEventType, AdPlatform, AdTrackingConfig } from '../types';

export interface VisitorAttribution {
  sessionId: string;
  platform: AdPlatform;
  utmSource: string;
  utmMedium: string;
  utmCampaign: string;
  landingPath: string;
  referrerHost: string;
  hasClickId: boolean;
  capturedAt: number;
}

export const AD_PLATFORM_LABELS: Record<AdPlatform, string> = {
  google_ads: 'Google Ads',
  whatsapp_ads: 'WhatsApp Ads',
  facebook_ads: 'Facebook Ads',
  tiktok_ads: 'TikTok Ads',
  direct: 'Direct / Organic',
};

const SESSION_ID_KEY = 'hidayah_ad_session_id_v1';
const ATTRIBUTION_KEY = 'hidayah_ad_attribution_v1';
const ATTRIBUTION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

let adEventRecorder:
  | ((eventType: AdEventType, estimatedValueGbp?: number, clickLocation?: string) => void)
  | null = null;

export function registerAdEventRecorder(
  recorder:
    | ((eventType: AdEventType, estimatedValueGbp?: number, clickLocation?: string) => void)
    | null
): void {
  adEventRecorder = recorder;
}

export function getOrCreateAdSessionId(): string {
  if (typeof window === 'undefined') return 'ssr_session';
  try {
    const existing = window.sessionStorage.getItem(SESSION_ID_KEY);
    if (existing && /^[a-zA-Z0-9_-]{8,64}$/.test(existing)) {
      return existing;
    }
    const generated = `sess_${Date.now().toString(36)}_${Math.random()
      .toString(36)
      .slice(2, 8)}`.replace(/[^a-zA-Z0-9_-]/g, '');
    window.sessionStorage.setItem(SESSION_ID_KEY, generated);
    return generated;
  } catch {
    return `sess_${Date.now().toString(36)}`;
  }
}

function getSafeReferrerHost(): string {
  if (typeof document === 'undefined' || !document.referrer) return '';
  try {
    const url = new URL(document.referrer);
    const host = url.hostname.toLowerCase();
    if (typeof window !== 'undefined' && host === window.location.hostname.toLowerCase()) {
      return '';
    }
    return host.slice(0, 120);
  } catch {
    return '';
  }
}

function detectPlatformFromSignal(params: URLSearchParams, referrerHost: string): {
  platform: AdPlatform | null;
  hasClickId: boolean;
} {
  const utmSource = (params.get('utm_source') || '').trim().toLowerCase();
  const utmMedium = (params.get('utm_medium') || '').trim().toLowerCase();
  const refParam = (params.get('ref') || '').trim().toLowerCase();

  const hasGclid = Boolean(
    params.get('gclid') || params.get('gbraid') || params.get('wbraid')
  );
  const hasFbclid = Boolean(params.get('fbclid'));
  const hasTtclid = Boolean(params.get('ttclid'));

  // 1. WhatsApp Ads (Click-to-WhatsApp UTM / ref / wa.me referral)
  if (
    utmSource.includes('whatsapp') ||
    utmSource === 'wa' ||
    utmSource === 'ctwa' ||
    refParam.includes('whatsapp') ||
    referrerHost.includes('whatsapp.com') ||
    referrerHost.includes('wa.me')
  ) {
    return { platform: 'whatsapp_ads', hasClickId: hasFbclid || hasGclid };
  }

  // 2. TikTok Ads
  if (
    hasTtclid ||
    utmSource.includes('tiktok') ||
    utmSource === 'tt' ||
    utmSource === 'tt_ads' ||
    referrerHost.includes('tiktok.com')
  ) {
    return { platform: 'tiktok_ads', hasClickId: hasTtclid };
  }

  // 3. Facebook / Meta Ads (Facebook + Instagram paid social)
  if (
    hasFbclid ||
    utmSource.includes('facebook') ||
    utmSource.includes('instagram') ||
    utmSource === 'fb' ||
    utmSource === 'ig' ||
    utmSource === 'meta' ||
    utmSource === 'fb_ads' ||
    referrerHost.includes('facebook.com') ||
    referrerHost.includes('fb.com') ||
    referrerHost.includes('instagram.com')
  ) {
    return { platform: 'facebook_ads', hasClickId: hasFbclid };
  }

  // 4. Google Ads
  if (
    hasGclid ||
    utmSource.includes('google') ||
    utmSource.includes('adwords') ||
    utmSource === 'pmax' ||
    (utmMedium === 'cpc' && (!utmSource || referrerHost.includes('google.')))
  ) {
    return { platform: 'google_ads', hasClickId: hasGclid };
  }

  return { platform: null, hasClickId: false };
}

export function resolveVisitorAttribution(): VisitorAttribution {
  const sessionId = getOrCreateAdSessionId();
  if (typeof window === 'undefined') {
    return {
      sessionId,
      platform: 'direct',
      utmSource: '',
      utmMedium: '',
      utmCampaign: '',
      landingPath: '/',
      referrerHost: '',
      hasClickId: false,
      capturedAt: Date.now(),
    };
  }

  const params = new URLSearchParams(window.location.search);
  const referrerHost = getSafeReferrerHost();
  const signal = detectPlatformFromSignal(params, referrerHost);
  const landingPath = `${window.location.pathname || '/'}${window.location.hash || ''}`.slice(
    0,
    160
  );

  if (signal.platform) {
    const fresh: VisitorAttribution = {
      sessionId,
      platform: signal.platform,
      utmSource: (params.get('utm_source') || signal.platform).trim().slice(0, 80),
      utmMedium: (params.get('utm_medium') || (signal.hasClickId ? 'paid' : 'ad')).trim().slice(0, 80),
      utmCampaign: (params.get('utm_campaign') || '').trim().slice(0, 120),
      landingPath,
      referrerHost,
      hasClickId: signal.hasClickId,
      capturedAt: Date.now(),
    };
    try {
      window.localStorage.setItem(ATTRIBUTION_KEY, JSON.stringify(fresh));
    } catch {
      // Ignore private-mode storage restrictions
    }
    return fresh;
  }

  // Reuse prior non-expired ad attribution across multi-page browsing
  try {
    const raw = window.localStorage.getItem(ATTRIBUTION_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<VisitorAttribution>;
      if (
        parsed &&
        parsed.platform &&
        typeof parsed.capturedAt === 'number' &&
        Date.now() - parsed.capturedAt < ATTRIBUTION_TTL_MS
      ) {
        return {
          sessionId,
          platform: parsed.platform,
          utmSource: (parsed.utmSource || '').slice(0, 80),
          utmMedium: (parsed.utmMedium || '').slice(0, 80),
          utmCampaign: (parsed.utmCampaign || '').slice(0, 120),
          landingPath: (parsed.landingPath || landingPath).slice(0, 160),
          referrerHost: (parsed.referrerHost || referrerHost).slice(0, 120),
          hasClickId: Boolean(parsed.hasClickId),
          capturedAt: parsed.capturedAt,
        };
      }
    }
  } catch {
    // Ignore storage parse failure
  }

  const directAttr: VisitorAttribution = {
    sessionId,
    platform: 'direct',
    utmSource: (params.get('utm_source') || '').trim().slice(0, 80),
    utmMedium: (params.get('utm_medium') || '').trim().slice(0, 80),
    utmCampaign: (params.get('utm_campaign') || '').trim().slice(0, 120),
    landingPath,
    referrerHost,
    hasClickId: false,
    capturedAt: Date.now(),
  };

  try {
    window.localStorage.setItem(ATTRIBUTION_KEY, JSON.stringify(directAttr));
  } catch {
    // Ignore storage restrictions
  }

  return directAttr;
}

/**
 * Dynamically initializes Facebook (Meta) Pixel and TikTok Pixel when valid IDs are configured in Admin.
 */
export function initAdPixels(config?: AdTrackingConfig): void {
  if (typeof window === 'undefined' || !config) return;
  interface FbqFunction {
    (...args: unknown[]): void;
    callMethod?: (...args: unknown[]) => void;
    queue?: unknown[];
    push?: (...args: unknown[]) => void;
    loaded?: boolean;
    version?: string;
  }
  const win = window as unknown as {
    fbq?: FbqFunction;
    _fbq?: unknown;
    ttq?: {
      load?: (id: string) => void;
      page?: () => void;
      track?: (event: string, data?: Record<string, unknown>) => void;
      methods?: string[];
      _i?: Record<string, unknown>;
      [key: string]: unknown;
    };
    TiktokAnalyticsObject?: string;
    __hidayahFbPixelLoaded?: string;
    __hidayahTtqPixelLoaded?: string;
  };

  const fbId = (config.facebookPixelId || '').trim();
  if (/^\d{8,24}$/.test(fbId) && win.__hidayahFbPixelLoaded !== fbId) {
    win.__hidayahFbPixelLoaded = fbId;
    if (!win.fbq) {
      const fbqFunc: FbqFunction = function (...args: unknown[]) {
        if (fbqFunc.callMethod) {
          fbqFunc.callMethod(...args);
        } else {
          fbqFunc.queue = fbqFunc.queue || [];
          fbqFunc.queue.push(args);
        }
      };
      fbqFunc.push = fbqFunc;
      fbqFunc.loaded = true;
      fbqFunc.version = '2.0';
      fbqFunc.queue = [];
      win.fbq = fbqFunc;
      if (!win._fbq) win._fbq = fbqFunc;
      const script = document.createElement('script');
      script.async = true;
      script.src = 'https://connect.facebook.net/en_US/fbevents.js';
      document.head.appendChild(script);
    }
    win.fbq('init', fbId);
    win.fbq('track', 'PageView');
  }

  const ttId = (config.tiktokPixelId || '').trim();
  if (/^[A-Za-z0-9]{8,32}$/.test(ttId) && win.__hidayahTtqPixelLoaded !== ttId) {
    win.__hidayahTtqPixelLoaded = ttId;
    if (!win.ttq) {
      win.TiktokAnalyticsObject = 'ttq';
      const ttqObj: Record<string, unknown> & Array<unknown> = [] as unknown as Record<
        string,
        unknown
      > &
        Array<unknown>;
      const methods = [
        'page',
        'track',
        'identify',
        'instances',
        'debug',
        'on',
        'off',
        'once',
        'ready',
        'alias',
        'group',
        'enableCookie',
        'disableCookie',
      ];
      const setAndDefer = (target: Record<string, unknown>, method: string) => {
        target[method] = (...args: unknown[]) => {
          (target as unknown as Array<unknown>).push([method, ...args]);
        };
      };
      for (const m of methods) {
        setAndDefer(ttqObj, m);
      }
      ttqObj.load = (pixelId: string) => {
        const script = document.createElement('script');
        script.type = 'text/javascript';
        script.async = true;
        script.src = `https://analytics.tiktok.com/i18n/pixel/events.js?sdkid=${encodeURIComponent(
          pixelId
        )}&lib=ttq`;
        document.head.appendChild(script);
      };
      win.ttq = ttqObj as unknown as typeof win.ttq;
    }
    win.ttq?.load?.(ttId);
    win.ttq?.page?.();
  }
}

export function firePlatformConversionPixels(
  eventType: AdEventType,
  estimatedValueGbp?: number,
  clickLocation?: string
): void {
  if (typeof window === 'undefined') return;
  const win = window as unknown as {
    fbq?: (...args: unknown[]) => void;
    ttq?: { track?: (event: string, data?: Record<string, unknown>) => void };
    dataLayer?: unknown[];
  };

  const cleanLocation = clickLocation ? clickLocation.trim().slice(0, 80) : undefined;

  // Notify registered Firestore ad-event logger
  adEventRecorder?.(eventType, estimatedValueGbp, cleanLocation);

  // Fire Meta / Facebook Pixel conversion event
  if (typeof win.fbq === 'function') {
    if (eventType === 'quote_lead') {
      win.fbq('track', 'Lead', {
        currency: 'GBP',
        value: estimatedValueGbp || 0,
      });
    } else if (eventType === 'booking') {
      win.fbq('track', 'Purchase', {
        currency: 'GBP',
        value: estimatedValueGbp || 0,
      });
    } else if (eventType === 'phone_click' || eventType === 'whatsapp_click') {
      win.fbq('track', 'Contact', {
        content_name: cleanLocation ? `${eventType}: ${cleanLocation}` : eventType,
      });
    }
  }

  // Fire TikTok Pixel conversion event
  if (win.ttq && typeof win.ttq.track === 'function') {
    if (eventType === 'quote_lead') {
      win.ttq.track('SubmitForm', {
        currency: 'GBP',
        value: estimatedValueGbp || 0,
      });
    } else if (eventType === 'booking') {
      win.ttq.track('CompletePayment', {
        currency: 'GBP',
        value: estimatedValueGbp || 0,
      });
    } else if (eventType === 'phone_click' || eventType === 'whatsapp_click') {
      win.ttq.track('Contact', {
        content_name: cleanLocation ? `${eventType}: ${cleanLocation}` : eventType,
      });
    }
  }

  // Push unified event into GTM dataLayer
  win.dataLayer = win.dataLayer || [];
  if (eventType !== 'visit') {
    win.dataLayer.push({
      event: `hidayah_${eventType}`,
      ad_platform: resolveVisitorAttribution().platform,
      value_gbp: estimatedValueGbp || 0,
      ...(cleanLocation ? { click_location: cleanLocation } : {}),
    });
  }
}
