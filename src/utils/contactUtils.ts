import { firePlatformConversionPixels } from './adAttribution';

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Strips non-digit characters (and leading 00 international prefix) so wa.me links
 * work reliably regardless of spaces, dashes, or leading "+" entered in Admin.
 */
export function formatWhatsAppDigits(raw: string): string {
  const digits = (raw || '').replace(/\D+/g, '');
  if (digits.startsWith('00')) {
    return digits.slice(2);
  }
  if (digits.startsWith('0') && digits.length >= 10) {
    return `44${digits.slice(1)}`;
  }
  return digits;
}

/**
 * Builds a safe https://wa.me/... link with an optional pre-filled message.
 */
export function buildWhatsAppUrl(rawNumber: string, message?: string): string {
  const digits = formatWhatsAppDigits(rawNumber);
  const base = `https://wa.me/${digits}`;
  if (!message) return base;
  return `${base}?text=${encodeURIComponent(message)}`;
}

/**
 * Fires Google Ads phone click conversion + Meta/TikTok Contact pixels + Firestore adEvents.
 */
export function trackPhoneCallConversion(sourceLocation?: string): void {
  if (typeof window === 'undefined') return;
  const cleanLocation = (sourceLocation || 'Website Phone Link').trim().slice(0, 80);
  const win = window as unknown as {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  };
  win.dataLayer = win.dataLayer || [];
  if (typeof win.gtag === 'function') {
    win.gtag('event', 'conversion', {
      send_to: 'AW-18607195092/8QLUCJnTv84dENSHzahF',
      value: 1.0,
      currency: 'GBP',
    });
  }
  win.dataLayer.push({
    event: 'phone_click',
    send_to: 'AW-18607195092/8QLUCJnTv84dENSHzahF',
    phone_number: '0203 642 3999',
    click_location: cleanLocation,
  });
  firePlatformConversionPixels('phone_click', undefined, cleanLocation);
}

/**
 * Fires Meta/TikTok Contact pixels + Firestore adEvents when a visitor clicks a WhatsApp CTA.
 */
export function trackWhatsAppClick(sourceLocation?: string): void {
  if (typeof window === 'undefined') return;
  const cleanLocation = (sourceLocation || 'Website WhatsApp Link').trim().slice(0, 80);
  firePlatformConversionPixels('whatsapp_click', undefined, cleanLocation);
}

/**
 * Replaces previous phone, email, WhatsApp digits, and office address strings
 * inside CMS pages so Contact Us, Beat My Price, and Legal pages stay synced.
 */
export function replaceContactDetailsDeep<T>(
  value: T,
  prev: {
    phone: string;
    whatsappNumber: string;
    email: string;
    officeAddress: string;
  },
  next: {
    phone: string;
    whatsappNumber: string;
    email: string;
    officeAddress: string;
  }
): T {
  const pairs: Array<[string, string]> = [];

  if (prev.email.trim() && next.email.trim() && prev.email.trim() !== next.email.trim()) {
    pairs.push([prev.email.trim(), next.email.trim()]);
  }
  if (prev.phone.trim() && next.phone.trim() && prev.phone.trim() !== next.phone.trim()) {
    pairs.push([prev.phone.trim(), next.phone.trim()]);
  }
  const prevWa = formatWhatsAppDigits(prev.whatsappNumber);
  const nextWa = formatWhatsAppDigits(next.whatsappNumber);
  if (prevWa && nextWa && prevWa !== nextWa) {
    pairs.push([prevWa, nextWa]);
  }
  if (
    prev.officeAddress.trim() &&
    next.officeAddress.trim() &&
    prev.officeAddress.trim() !== next.officeAddress.trim()
  ) {
    pairs.push([prev.officeAddress.trim(), next.officeAddress.trim()]);
    // Also match shorter address prefix without ", United Kingdom"
    const shortPrev = prev.officeAddress.replace(/,\s*United Kingdom$/i, '').trim();
    const shortNext = next.officeAddress.replace(/,\s*United Kingdom$/i, '').trim();
    if (shortPrev && shortNext && shortPrev !== prev.officeAddress.trim()) {
      pairs.push([shortPrev, shortNext]);
    }
  }

  if (pairs.length === 0) return value;

  const transformString = (text: string): string => {
    let out = text;
    for (const [oldVal, newVal] of pairs) {
      out = out.replace(new RegExp(escapeRegExp(oldVal), 'gi'), newVal);
    }
    return out;
  };

  const walk = (node: unknown): unknown => {
    if (typeof node === 'string') {
      if (node.startsWith('data:image/') || node.startsWith('/src/assets/')) {
        return node;
      }
      return transformString(node);
    }
    if (Array.isArray(node)) {
      return node.map((item) => walk(item));
    }
    if (node && typeof node === 'object') {
      const result: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
        if (k === 'slug' || k === 'id' || k === 'category' || k === 'actionType') {
          result[k] = v;
        } else {
          result[k] = walk(v);
        }
      }
      return result;
    }
    return node;
  };

  return walk(value) as T;
}

/**
 * Strips any legacy "ATOL 11842" / "11842" and legacy dummy phone/WhatsApp
 * placeholder references from strings and CMS payloads (including pre-seeded Firestore documents).
 */
export function sanitizeLegacyAtolText(text: string): string {
  if (!text) return text;
  let out = text
    .replace(/442079460821/g, '442036423999')
    .replace(/020\s*7946\s*0821/g, '0203 642 3999');
  if (!out.includes('11842')) return out;
  out = out
    .replace(/\s*ATOL\s+Protected\s+11842\.?/gi, '')
    .replace(/Official\s+CAA\s+ATOL\s+Licence:\s*11842/gi, 'UK Civil Aviation Authority Financial Protection')
    .replace(/under\s+ATOL\s+Licence\s+11842/gi, 'with UK financial protection')
    .replace(/\(\s*ATOL\s*11842\s*\)/gi, '')
    .replace(/ATOL\s*11842\s*&\s*/gi, '')
    .replace(/Uniform\s+ATOL\s*11842\s+protection/gi, 'Uniform financial protection')
    .replace(/ATOL\s*11842\s+financially\s+protected/gi, 'Financially protected')
    .replace(/ATOL\s*11842\s+financial\s+protection/gi, 'Comprehensive financial protection')
    .replace(/\bATOL\s*11842\b/gi, '')
    .replace(/\b11842\b/g, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+\./g, '.')
    .trim();
  return out;
}

export function sanitizeLegacyAtolDeep<T>(value: T): T {
  const walk = (node: unknown, keyName?: string): unknown => {
    if (typeof node === 'string') {
      if (node.startsWith('data:image/') || node.startsWith('/src/assets/')) {
        return node;
      }
      if (keyName === 'atolNumber' && node.includes('11842')) {
        return '';
      }
      if (keyName === 'whatsappNumber' && (node.includes('79460821') || node.includes('7946 0821'))) {
        return '442036423999';
      }
      if (keyName === 'phone' && /020\s*7946\s*0821/.test(node)) {
        return '0203 642 3999';
      }
      return sanitizeLegacyAtolText(node);
    }
    if (Array.isArray(node)) {
      return node.map((item) => walk(item));
    }
    if (node && typeof node === 'object') {
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
        out[k] = walk(v, k);
      }
      return out;
    }
    return node;
  };
  return walk(value) as T;
}

