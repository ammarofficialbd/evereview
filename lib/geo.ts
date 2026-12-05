import { BUSINESS_CATEGORIES, type BusinessCategory } from './types';

export function haversineDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function formatDistanceLabel(km: number): string {
  const miles = km * 0.621371;
  if (miles < 0.2) {
    return '0.1 mi away';
  }
  if (miles < 10) {
    return `${miles.toFixed(1)} mi (${km.toFixed(1)} km)`;
  }
  return `${Math.round(miles)} mi (${Math.round(km)} km)`;
}

export function sanitizeExternalUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const parsed = new URL(withProto);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

export function sanitizeAdDestinationUrl(raw: string): {
  url: string;
  isExternal: boolean;
} {
  const trimmed = raw.trim();
  if (!trimmed) return { url: '', isExternal: false };
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return { url: trimmed, isExternal: false };
  }
  const external = sanitizeExternalUrl(trimmed);
  if (external) {
    return { url: external, isExternal: true };
  }
  return { url: '', isExternal: false };
}

export function formatWhatsAppHref(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^(https?:\/\/|wa\.me\/)/i.test(trimmed)) {
    const safe = sanitizeExternalUrl(trimmed);
    if (safe) return safe;
  }
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length >= 6) {
    return `https://wa.me/${digits}`;
  }
  return '';
}

export function detectWebsitePlatform(url: string): string {
  const lower = url.toLowerCase();
  if (lower.includes('maps.app.goo.gl') || lower.includes('google.com/maps')) {
    return 'Google Maps';
  }
  if (
    lower.includes('google.') ||
    lower.includes('g.page') ||
    lower.includes('goo.gl')
  ) {
    return 'Google';
  }
  if (lower.includes('facebook.com') || lower.includes('fb.com')) return 'Facebook Page';
  if (lower.includes('instagram.com')) return 'Instagram';
  if (lower.includes('linkedin.com')) return 'LinkedIn';
  if (lower.includes('youtube.com') || lower.includes('youtu.be')) return 'YouTube';
  if (lower.includes('tiktok.com')) return 'TikTok';
  if (lower.includes('x.com') || lower.includes('twitter.com')) return 'X (Twitter)';
  if (lower.includes('wordpress.')) return 'WordPress';
  if (lower.includes('wixsite.com') || lower.includes('wix.com')) return 'Wix';
  if (lower.includes('shopify.') || lower.includes('myshopify.com')) return 'Shopify';
  if (lower.includes('webflow.')) return 'Webflow';
  if (lower.includes('etsy.com')) return 'Etsy';
  if (lower.includes('blogspot.com')) return 'Blogger';
  return 'Website';
}

export function parsePlatformWebsiteEntry(
  raw: string
): { platform: string; url: string } | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const sepIdx = trimmed.indexOf('::');
  if (sepIdx > 0 && sepIdx < 32) {
    const label = trimmed.slice(0, sepIdx).trim();
    const safeUrl = sanitizeExternalUrl(trimmed.slice(sepIdx + 2));
    if (!safeUrl) return null;
    return { platform: label || detectWebsitePlatform(safeUrl), url: safeUrl };
  }
  const safeUrl = sanitizeExternalUrl(trimmed);
  if (!safeUrl) return null;
  return { platform: detectWebsitePlatform(safeUrl), url: safeUrl };
}

export function getVideoEmbedInfo(
  rawUrl: string
): { kind: 'youtube' | 'vimeo' | 'direct'; src: string } | null {
  const safe = sanitizeExternalUrl(rawUrl);
  if (!safe) return null;

  try {
    const parsed = new URL(safe);
    const host = parsed.hostname.toLowerCase();

    if (host.includes('youtube.com')) {
      const vid = parsed.searchParams.get('v');
      if (vid && /^[a-zA-Z0-9_-]{6,20}$/.test(vid)) {
        return { kind: 'youtube', src: `https://www.youtube.com/embed/${vid}` };
      }
      const shortsMatch = parsed.pathname.match(/\/shorts\/([a-zA-Z0-9_-]{6,20})/);
      if (shortsMatch) {
        return { kind: 'youtube', src: `https://www.youtube.com/embed/${shortsMatch[1]}` };
      }
    }

    if (host === 'youtu.be') {
      const vid = parsed.pathname.replace('/', '').trim();
      if (vid && /^[a-zA-Z0-9_-]{6,20}$/.test(vid)) {
        return { kind: 'youtube', src: `https://www.youtube.com/embed/${vid}` };
      }
    }

    if (host.includes('vimeo.com')) {
      const vimeoMatch = parsed.pathname.match(/\/(\d{5,15})/);
      if (vimeoMatch) {
        return { kind: 'vimeo', src: `https://player.vimeo.com/video/${vimeoMatch[1]}` };
      }
    }

    return { kind: 'direct', src: safe };
  } catch {
    return null;
  }
}

export function parseLocationBusinessQuery(
  rawQuery: string,
  availableCategories: readonly string[] = BUSINESS_CATEGORIES
): {
  category: BusinessCategory | 'All';
  wantsNearMe: boolean;
  locationText: string;
  keyword: string;
} {
  const trimmed = rawQuery.trim();
  const lower = trimmed.toLowerCase();

  let matchedCategory: BusinessCategory | 'All' = 'All';
  for (const cat of availableCategories) {
    const catLower = cat.toLowerCase();
    const firstWord = catLower.split(' ')[0];
    if (
      lower.includes(catLower) ||
      (firstWord.length >= 4 && lower.includes(firstWord))
    ) {
      matchedCategory = cat;
      break;
    }
  }

  const wantsNearMe = /\bnear\s+me\b|\bnearby\b|\bclose\s+to\s+me\b/i.test(lower);

  let locationText = '';
  const nearOrInMatch = trimmed.match(/\b(?:near|in|around|at)\s+(.+)$/i);
  if (nearOrInMatch && !/^me$/i.test(nearOrInMatch[1].trim())) {
    locationText = nearOrInMatch[1].trim();
  }

  let keyword = trimmed
    .replace(/\b(?:near\s+me|nearby|close\s+to\s+me)\b/gi, '')
    .replace(/\b(?:near|in|around|at)\s+.+$/i, '')
    .trim();

  if (matchedCategory !== 'All' && keyword.toLowerCase() === matchedCategory.toLowerCase()) {
    keyword = '';
  }

  return {
    category: matchedCategory,
    wantsNearMe,
    locationText,
    keyword,
  };
}
