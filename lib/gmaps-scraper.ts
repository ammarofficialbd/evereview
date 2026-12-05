import dns from 'node:dns';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import * as cheerio from 'cheerio';
import puppeteer, { type Browser } from 'puppeteer-core';
import {
  BUSINESS_CATEGORIES,
  DEFAULT_BUSINESS_SERVICES,
  VALIDATION_LIMITS,
} from './types';
import { detectWebsitePlatform, sanitizeExternalUrl } from './geo';

export interface ScrapedBusinessData {
  name: string;
  rawCategory: string;
  suggestedCategory: string;
  services: string[];
  description: string;
  address: string;
  city: string;
  lat: number;
  lng: number;
  phone: string;
  email: string;
  website: string;
  additionalWebsites: string[];
  whatsappAddress: string;
  hours: string;
  photos: string[];
  resolvedMapsUrl: string;
  plusCode: string;
  googleRating: string;
  googleReviewCount: string;
  scrapeWarnings: string[];
}

const DESKTOP_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const CHROMIUM_CANDIDATE_PATHS = [
  process.env.CHROMIUM_EXECUTABLE_PATH || '',
  '/ms-playwright/chrome-headless-shell-linux64/chrome-headless-shell',
  '/ms-playwright/chromium_headless_shell-1247/chrome-headless-shell-linux64/chrome-headless-shell',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
];

function resolveChromiumExecutablePath(): string {
  for (const candidate of CHROMIUM_CANDIDATE_PATHS) {
    if (candidate && fs.existsSync(candidate)) {
      return candidate;
    }
  }
  // Scan /ms-playwright if a slightly different version folder exists
  try {
    const entries = fs.readdirSync('/ms-playwright');
    for (const entry of entries) {
      const p1 = path.join(
        '/ms-playwright',
        entry,
        'chrome-headless-shell-linux64',
        'chrome-headless-shell'
      );
      if (fs.existsSync(p1)) return p1;
      const p2 = path.join('/ms-playwright', entry, 'chrome-linux', 'chrome');
      if (fs.existsSync(p2)) return p2;
    }
  } catch {
    // Ignore directory read error
  }
  throw new Error('Headless Chromium binary was not found on this server.');
}

function isPrivateOrReservedIpv4(ip: string): boolean {
  const parts = ip.split('.').map((part) => Number(part));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b, c] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  if (a === 169 && b === 254) return true; // Link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return true;
  if (a === 192 && b === 168) return true;
  if (a === 198 && (b === 18 || b === 19)) return true;
  if (a === 198 && b === 51 && c === 100) return true;
  if (a === 203 && b === 0 && c === 113) return true;
  if (a >= 224) return true;
  return false;
}

function isPrivateOrReservedIp(ip: string): boolean {
  const cleaned = ip.trim().toLowerCase();
  if (net.isIPv4(cleaned)) {
    return isPrivateOrReservedIpv4(cleaned);
  }
  if (net.isIPv6(cleaned)) {
    if (cleaned === '::' || cleaned === '::1') return true;
    if (cleaned.startsWith('::ffff:')) {
      const mapped = cleaned.slice('::ffff:'.length);
      if (net.isIPv4(mapped)) return isPrivateOrReservedIpv4(mapped);
    }
    const firstHex = cleaned.split(':')[0] || '';
    const firstNum = Number.parseInt(firstHex, 16);
    if (!Number.isFinite(firstNum)) return true;
    // fc00::/7 (ULA), fe80::/10 (link-local), ff00::/8 (multicast)
    if ((firstNum & 0xfe00) === 0xfc00) return true;
    if ((firstNum & 0xffc0) === 0xfe80) return true;
    if ((firstNum & 0xff00) === 0xff00) return true;
    return false;
  }
  return true;
}

async function assertPublicRoutableUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('Invalid URL format.');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only HTTP and HTTPS URLs are supported.');
  }
  if (parsed.username || parsed.password) {
    throw new Error('Embedded credentials in URLs are not allowed.');
  }
  const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    !hostname ||
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal')
  ) {
    throw new Error('Private or local network hosts are not allowed.');
  }
  if (net.isIP(hostname)) {
    if (isPrivateOrReservedIp(hostname)) {
      throw new Error('Private IP addresses are not allowed.');
    }
    return parsed;
  }
  const records = await dns.promises.lookup(hostname, { all: true }).catch(() => []);
  if (!records || records.length === 0) {
    throw new Error('Could not resolve business domain.');
  }
  for (const record of records) {
    if (isPrivateOrReservedIp(record.address)) {
      throw new Error('Resolved host points to a restricted network.');
    }
  }
  return parsed;
}

export function extractMapsUrlFromInput(rawInput: string): string {
  const trimmed = rawInput.trim();
  if (!trimmed) return '';
  const urlMatch = trimmed.match(/https?:\/\/[^\s"'<>]+/i);
  if (urlMatch?.[0]) {
    return urlMatch[0].replace(/[),.;]+$/, '');
  }
  return trimmed;
}

export function validateGoogleMapsUrl(rawInput: string): URL {
  const trimmed = extractMapsUrlFromInput(rawInput);
  if (!trimmed || trimmed.length > 1200) {
    throw new Error('Provide a valid Google Maps link (up to 1200 characters).');
  }
  let parsed: URL;
  try {
    parsed = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
  } catch {
    throw new Error('Please paste a valid Google Maps URL.');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only HTTP/HTTPS Google Maps links are allowed.');
  }
  if (parsed.username || parsed.password) {
    throw new Error('URL credentials are not allowed.');
  }
  const host = parsed.hostname.toLowerCase();
  if (net.isIP(host)) {
    throw new Error('Direct IP Google Maps URLs are not allowed.');
  }
  const isShortMaps =
    host === 'maps.app.goo.gl' ||
    host === 'goo.gl' ||
    host === 'g.co' ||
    host === 'share.google' ||
    host === 'g.page';
  const isMapsSubdomain = /^maps\.google\.[a-z]{2,3}(?:\.[a-z]{2})?$/.test(host);
  const isGoogleDomain = /^(?:www\.)?google\.[a-z]{2,3}(?:\.[a-z]{2})?$/.test(host);

  if (isShortMaps) {
    if (host === 'goo.gl' && !parsed.pathname.startsWith('/maps')) {
      throw new Error('Only goo.gl/maps links are allowed.');
    }
    return parsed;
  }
  if (isMapsSubdomain) {
    return parsed;
  }
  if (isGoogleDomain && parsed.pathname.startsWith('/maps')) {
    return parsed;
  }
  throw new Error(
    'Only Google Maps links (maps.app.goo.gl, google.com/maps, maps.google.*, or share.google) are allowed.'
  );
}

function isAllowedGoogleAssetHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  return (
    h === 'maps.app.goo.gl' ||
    h === 'goo.gl' ||
    h === 'g.co' ||
    h === 'share.google' ||
    h === 'g.page' ||
    h === 'google.com' ||
    h.endsWith('.google.com') ||
    /^(?:[a-z0-9-]+\.)*google\.[a-z]{2,3}(?:\.[a-z]{2})?$/.test(h) ||
    h === 'gstatic.com' ||
    h.endsWith('.gstatic.com') ||
    h === 'googleusercontent.com' ||
    h.endsWith('.googleusercontent.com') ||
    h === 'ggpht.com' ||
    h.endsWith('.ggpht.com')
  );
}

function isAllowedBingAssetHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  return (
    h === 'bing.com' ||
    h.endsWith('.bing.com') ||
    h === 'bing.net' ||
    h.endsWith('.bing.net') ||
    h === 'virtualearth.net' ||
    h.endsWith('.virtualearth.net') ||
    h === 'msecnd.net' ||
    h.endsWith('.msecnd.net')
  );
}

function stripPuaIcons(text: string): string {
  return text
    .replace(/[\uE000-\uF8FF]/g, ' ')
    .replace(/\u202f|\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanOutboundUrl(rawUrl: string): string {
  const safe = sanitizeExternalUrl(rawUrl);
  if (!safe) return '';
  try {
    const parsed = new URL(safe);
    const trackingParams = [
      'utm_source',
      'utm_medium',
      'utm_campaign',
      'utm_term',
      'utm_content',
      'fbclid',
      'gclid',
    ];
    for (const p of trackingParams) {
      parsed.searchParams.delete(p);
    }
    if (parsed.hash.startsWith('#:~:')) {
      parsed.hash = '';
    }
    // Strip trailing '?' if empty
    const out = parsed.toString();
    return out.slice(0, VALIDATION_LIMITS.BUSINESS_WEBSITE_MAX);
  } catch {
    return safe.slice(0, VALIDATION_LIMITS.BUSINESS_WEBSITE_MAX);
  }
}

function parseCoordsFromMapsUrl(urlStr: string): { lat: number; lng: number } {
  // Prefer exact pin coords (!3dLAT!4dLNG) before viewport coords (@LAT,LNG)
  const pinMatch = urlStr.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/);
  if (pinMatch) {
    const lat = Number(pinMatch[1]);
    const lng = Number(pinMatch[2]);
    if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
      return { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) };
    }
  }
  const atMatch = urlStr.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
  if (atMatch) {
    const lat = Number(atMatch[1]);
    const lng = Number(atMatch[2]);
    if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
      return { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) };
    }
  }
  return { lat: 0, lng: 0 };
}

function extractCityFromAddressAndPlusCode(address: string, plusCode: string): string {
  // Example plusCode: "FVC5+Q8 London, United Kingdom"
  if (plusCode) {
    const cleanedPlus = plusCode
      .replace(/^[A-Z0-9]{4,8}\+[A-Z0-9]{2,4}\s*/i, '')
      .trim();
    if (cleanedPlus) {
      const firstPart = cleanedPlus.split(',')[0]?.trim();
      if (firstPart && firstPart.length >= 2 && firstPart.length <= 60) {
        return firstPart.slice(0, VALIDATION_LIMITS.BUSINESS_CITY_MAX);
      }
    }
  }
  // Fallback from address comma segments
  const parts = address
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length >= 3) {
    // Strip UK/US/CA postal codes from second-to-last segment if present
    const candidate = parts[parts.length - 2]
      .replace(/\b[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}\b/gi, '')
      .replace(/\b\d{4,6}(?:-\d{4})?\b/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (candidate && candidate.length >= 2) {
      return candidate.slice(0, VALIDATION_LIMITS.BUSINESS_CITY_MAX);
    }
  }
  if (parts.length === 2) {
    return parts[0].slice(0, VALIDATION_LIMITS.BUSINESS_CITY_MAX);
  }
  return '';
}

function formatCompactHours(rawHoursEntries: string[]): string {
  const daysOrder = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const fullToShort: Record<string, string> = {
    monday: 'Mon',
    tuesday: 'Tue',
    wednesday: 'Wed',
    thursday: 'Thu',
    friday: 'Fri',
    saturday: 'Sat',
    sunday: 'Sun',
  };
  const map = new Map<string, string>();
  for (const raw of rawHoursEntries) {
    const cleaned = stripPuaIcons(raw)
      .replace(/,\s*Copy open hours.*$/i, '')
      .trim();
    const match = cleaned.match(
      /^(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)[,\s]+(.+)$/i
    );
    if (!match) continue;
    const shortDay = fullToShort[match[1].toLowerCase()];
    if (!shortDay) continue;
    let timePart = match[2]
      .replace(/\s+to\s+/gi, '–')
      .replace(/\s*-\s*/g, '–')
      .replace(/\s+/g, ' ')
      .trim();
    if (!timePart) continue;
    if (/open 24 hours/i.test(timePart)) timePart = '24h';
    map.set(shortDay, timePart);
  }
  if (map.size === 0) return '';

  // Group consecutive days with identical schedule
  const groups: { days: string[]; hours: string }[] = [];
  for (const day of daysOrder) {
    const hrs = map.get(day);
    if (!hrs) continue;
    const last = groups[groups.length - 1];
    if (last && last.hours === hrs) {
      last.days.push(day);
    } else {
      groups.push({ days: [day], hours: hrs });
    }
  }

  const formatted = groups
    .map((g) => {
      const label =
        g.days.length >= 3
          ? `${g.days[0]}–${g.days[g.days.length - 1]}`
          : g.days.join(', ');
      return `${label}: ${g.hours}`;
    })
    .join(' · ');

  return formatted.slice(0, VALIDATION_LIMITS.BUSINESS_HOURS_MAX);
}

function upgradeGooglePhotoUrl(url: string): string {
  const trimmed = url.trim();
  if (!trimmed.startsWith('https://')) return '';
  // Exclude Google user profile avatars and tiny icons
  if (
    trimmed.includes('/a/ACg8') ||
    trimmed.includes('/a-/ALV-') ||
    trimmed.includes('AAAAAAAAAAI') ||
    trimmed.includes('s36-c') ||
    trimmed.includes('s40-c') ||
    trimmed.includes('s44-p') ||
    trimmed.includes('=w36-') ||
    trimmed.includes('maps.google.com/maps/api/staticmap')
  ) {
    return '';
  }
  if (!trimmed.includes('googleusercontent.com')) {
    return trimmed;
  }
  // Only accept genuine place/street-view photo paths
  const isPlacePhoto =
    trimmed.includes('/grass-cs/') ||
    trimmed.includes('/geougc-cs/') ||
    trimmed.includes('/p/') ||
    trimmed.includes('/gps-cs-s/') ||
    trimmed.includes('/gps-proxy/');
  if (!isPlacePhoto) return '';
  const base = trimmed.replace(/=[^/?#]+$/, '');
  return `${base}=w1000-h750-k-no`.slice(0, VALIDATION_LIMITS.MEDIA_URL_MAX);
}

function mapCategoryAndServices(params: {
  rawCategory: string;
  description: string;
  aboutTokens: string[];
  websiteText: string;
  availableCategories: readonly string[];
  availableServicesByCategory: Record<string, readonly string[]>;
}): { suggestedCategory: string; services: string[] } {
  const cats =
    params.availableCategories.length > 0
      ? params.availableCategories
      : [...BUSINESS_CATEGORIES];
  const rawLower = params.rawCategory.toLowerCase();
  const combined = `${params.rawCategory} ${params.description} ${params.aboutTokens.join(' ')} ${params.websiteText}`.toLowerCase();

  const findCat = (candidates: string[]): string | null => {
    for (const needle of candidates) {
      const hit = cats.find((c) => c.toLowerCase().includes(needle.toLowerCase()));
      if (hit) return hit;
    }
    return null;
  };

  let suggestedCategory = '';

  // Exact or close direct match first
  const firstRawRole = rawLower.split('/')[0]?.trim() || '';
  const directHit = cats.find(
    (c) =>
      c.toLowerCase() === rawLower ||
      (rawLower && rawLower.includes(c.toLowerCase())) ||
      (firstRawRole.length >= 3 && c.toLowerCase().includes(firstRawRole))
  );
  if (directHit) {
    suggestedCategory = directHit;
  }

  if (!suggestedCategory) {
    if (/plumb|drain|pipe|sewer|gas engineer|boiler/.test(rawLower)) {
      suggestedCategory = findCat(['Plumber', 'HVAC']) || '';
    } else if (/electri|wiring|solar/.test(rawLower)) {
      suggestedCategory = findCat(['Electrician']) || '';
    } else if (/hvac|heating|air conditioning|furnace|ventilation/.test(rawLower)) {
      suggestedCategory = findCat(['HVAC & Heating', 'HVAC', 'Plumber']) || '';
    } else if (
      /handyman|handywoman|handyperson|contractor|renovat|remodel|carpenter|builder|roof|paint|property maintenance/.test(
        rawLower
      )
    ) {
      suggestedCategory = findCat(['Contractor', 'Other Service']) || '';
    } else if (/auto|car |mechanic|garage|tire|tyre|brake|motor/.test(rawLower)) {
      suggestedCategory = findCat(['Auto Repair']) || '';
    } else if (
      /restaurant|cafe|coffee|bakery|bistro|diner|pizza|burger|kitchen|food|bar/.test(
        rawLower
      )
    ) {
      suggestedCategory = findCat(['Restaurant & Cafe']) || '';
    } else if (/salon|barber|spa|wellness|massage|beauty|nail|skin|gym/.test(rawLower)) {
      suggestedCategory = findCat(['Salon & Wellness']) || '';
    } else if (/clean|janitor|maid|laundry|pest/.test(rawLower)) {
      suggestedCategory = findCat(['Cleaning']) || '';
    } else if (
      /it |tech|computer|software|web|phone repair|repair service|cyber|network/.test(
        rawLower
      )
    ) {
      suggestedCategory = findCat(['IT & Tech Support']) || '';
    } else if (/law|attorney|solicitor|legal|account|tax|finance|bank|insurance/.test(rawLower)) {
      suggestedCategory = findCat(['Legal & Finance']) || '';
    } else if (/store|shop|retail|market|boutique|grocery|supermarket|pharmacy/.test(rawLower)) {
      suggestedCategory = findCat(['Retail & Shop']) || '';
    }
  }

  if (!suggestedCategory) {
    suggestedCategory =
      findCat(['Other Service']) || cats[0] || 'Other Service';
  }

  // Build service tags from matched admin category services + Maps About offerings
  const knownServices =
    params.availableServicesByCategory[suggestedCategory] ||
    (DEFAULT_BUSINESS_SERVICES as Record<string, readonly string[]>)[
      suggestedCategory
    ] ||
    [];

  const picked: string[] = [];
  const pushService = (val: string) => {
    const clean = stripPuaIcons(val)
      .replace(/^[:\-–•·]+/, '')
      .trim()
      .slice(0, VALIDATION_LIMITS.BUSINESS_SERVICE_MAX);
    if (!clean || clean.length < 2) return;
    if (picked.some((p) => p.toLowerCase() === clean.toLowerCase())) return;
    if (picked.length >= VALIDATION_LIMITS.BUSINESS_MAX_SERVICES) return;
    picked.push(clean);
  };

  for (const srv of knownServices) {
    const words = srv
      .toLowerCase()
      .split(/[\s/&,-]+/)
      .filter((w) => w.length >= 3);
    if (
      combined.includes(srv.toLowerCase()) ||
      words.some((w) => combined.includes(w))
    ) {
      pushService(srv);
    }
  }

  // Add clean Maps About / raw category tokens if space remains
  for (const token of params.aboutTokens) {
    if (token.length >= 3 && token.length <= VALIDATION_LIMITS.BUSINESS_SERVICE_MAX) {
      pushService(token);
    }
  }

  if (picked.length === 0 && params.rawCategory) {
    const firstRole = params.rawCategory.split('/')[0]?.trim();
    if (firstRole) pushService(firstRole);
  }

  return { suggestedCategory, services: picked };
}

function filterValidEmails(rawList: string[]): string[] {
  const blockedDomains = [
    'example.com',
    'sentry.io',
    'wixpress.com',
    'w3.org',
    'schema.org',
    'googleapis.com',
    'gstatic.com',
    'googleusercontent.com',
  ];
  const badExt = /\.(png|jpg|jpeg|gif|svg|webp|ico|css|js)$/i;
  const out: string[] = [];
  for (const raw of rawList) {
    const cleaned = raw.replace(/^mailto:/i, '').split('?')[0].trim().toLowerCase();
    if (!cleaned || cleaned.length > VALIDATION_LIMITS.BUSINESS_EMAIL_MAX) continue;
    if (!/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(cleaned)) continue;
    if (badExt.test(cleaned)) continue;
    const domain = cleaned.split('@')[1] || '';
    if (blockedDomains.some((b) => domain === b || domain.endsWith(`.${b}`))) continue;
    if (cleaned.startsWith('noreply@') || cleaned.startsWith('no-reply@')) continue;
    if (!out.includes(cleaned)) out.push(cleaned);
  }
  return out;
}

interface WebsiteCrawlResult {
  emails: string[];
  phones: string[];
  socialWebsites: string[];
  whatsappAddress: string;
  metaDescription: string;
  extraPhotos: string[];
  textSnippet: string;
  contactUrlCandidate: string;
  warning?: string;
}

function extractFromHtml(html: string, baseUrl: string): WebsiteCrawlResult {
  const $ = cheerio.load(html);
  const mailtos = $('a[href^="mailto:"]')
    .map((_, el) => $(el).attr('href') || '')
    .get();
  const tels = $('a[href^="tel:"]')
    .map((_, el) => ($(el).attr('href') || '').replace(/^tel:/i, '').trim())
    .get()
    .filter((t) => t.length >= 6 && t.length <= VALIDATION_LIMITS.BUSINESS_PHONE_MAX);
  const phones = Array.from(new Set(tels));

  const bodyText = $('body').text().replace(/\s+/g, ' ').trim();
  const regexEmails =
    bodyText.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g) || [];
  const emails = filterValidEmails([...mailtos, ...regexEmails]);

  const socialWebsites: string[] = [];
  let whatsappAddress = '';
  let contactUrlCandidate = '';

  const allLinks = $('a[href]')
    .map((_, el) => $(el).attr('href') || '')
    .get();

  for (const rawHref of allLinks) {
    let absUrl = '';
    try {
      absUrl = new URL(rawHref, baseUrl).toString();
    } catch {
      continue;
    }
    const lower = absUrl.toLowerCase();
    if (!lower.startsWith('http://') && !lower.startsWith('https://')) continue;

    if (
      !whatsappAddress &&
      (lower.includes('wa.me/') || lower.includes('api.whatsapp.com/'))
    ) {
      whatsappAddress = absUrl.slice(0, VALIDATION_LIMITS.BUSINESS_WHATSAPP_MAX);
      continue;
    }

    if (
      /facebook\.com\/|fb\.com\/|instagram\.com\/|linkedin\.com\/|youtube\.com\/|youtu\.be\/|tiktok\.com\/|x\.com\/|twitter\.com\//i.test(
        lower
      )
    ) {
      // Skip share intent links
      if (/sharer\.php|intent\/tweet|share\?/i.test(lower)) continue;
      const cleanSocial = cleanOutboundUrl(absUrl);
      if (!cleanSocial) continue;
      const platform = detectWebsitePlatform(cleanSocial);
      const encoded = `${platform}::${cleanSocial}`.slice(
        0,
        VALIDATION_LIMITS.BUSINESS_EXTRA_WEBSITE_MAX
      );
      if (!socialWebsites.includes(encoded)) {
        socialWebsites.push(encoded);
      }
    }

    if (
      !contactUrlCandidate &&
      /\/contact(?:-us)?\/?$/i.test(new URL(absUrl).pathname) &&
      new URL(absUrl).hostname === new URL(baseUrl).hostname
    ) {
      contactUrlCandidate = absUrl;
    }
  }

  const metaDescription = (
    $('meta[name="description"]').attr('content') ||
    $('meta[property="og:description"]').attr('content') ||
    ''
  )
    .trim()
    .slice(0, VALIDATION_LIMITS.BUSINESS_DESCRIPTION_MAX);

  const extraPhotos: string[] = [];
  const pushWebsitePhoto = (rawSrc: string) => {
    const trimmedSrc = rawSrc.trim();
    if (!trimmedSrc || trimmedSrc.startsWith('data:')) return;
    try {
      const resolved = new URL(trimmedSrc, baseUrl).toString();
      if (!resolved.startsWith('https://')) return;
      const lowerSrc = resolved.toLowerCase();
      if (
        lowerSrc.includes('googleusercontent.com/a/') ||
        lowerSrc.includes('googleusercontent.com/a-/') ||
        /(\.svg|emoji|pixel|1x1|gravatar|spinner|spacer|blank\.)/i.test(lowerSrc)
      ) {
        return;
      }
      const cleanImg = resolved.slice(0, VALIDATION_LIMITS.MEDIA_URL_MAX);
      if (!extraPhotos.includes(cleanImg) && extraPhotos.length < VALIDATION_LIMITS.BUSINESS_MAX_PHOTOS) {
        extraPhotos.push(cleanImg);
      }
    } catch {
      // ignore invalid image URL
    }
  };

  pushWebsitePhoto($('meta[property="og:image"]').attr('content') || '');
  pushWebsitePhoto($('meta[name="twitter:image"]').attr('content') || '');
  $('img').each((_, el) => {
    const src =
      $(el).attr('src') ||
      $(el).attr('data-src') ||
      $(el).attr('data-lazy-src') ||
      '';
    pushWebsitePhoto(src);
  });

  return {
    emails,
    phones,
    socialWebsites,
    whatsappAddress,
    metaDescription,
    extraPhotos,
    textSnippet: bodyText.slice(0, 5000),
    contactUrlCandidate,
  };
}

async function fetchPublicHtmlSafe(targetUrl: string): Promise<string> {
  let currentUrl = targetUrl;
  for (let hop = 0; hop <= 3; hop++) {
    const validated = await assertPublicRoutableUrl(currentUrl);
    const res = await fetch(validated.toString(), {
      method: 'GET',
      redirect: 'manual',
      signal: AbortSignal.timeout(7000),
      headers: {
        'User-Agent': DESKTOP_USER_AGENT,
        Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
      },
    });

    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get('location');
      if (!loc) throw new Error('Redirect without location.');
      currentUrl = new URL(loc, validated.toString()).toString();
      continue;
    }

    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.toLowerCase().includes('text/html')) {
      throw new Error('Non-HTML content.');
    }
    const text = await res.text();
    return text.slice(0, 1_500_000);
  }
  throw new Error('Too many redirects.');
}

async function crawlWebsiteWithChromium(
  browser: Browser,
  targetUrl: string
): Promise<WebsiteCrawlResult | null> {
  let page: Awaited<ReturnType<Browser['newPage']>> | null = null;
  const hostSafeCache = new Map<string, boolean>();
  try {
    await assertPublicRoutableUrl(targetUrl);
    page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 800 });
    await page.setUserAgent(DESKTOP_USER_AGENT);
    await page.setExtraHTTPHeaders({ 'Accept-Language': 'en-US,en;q=0.9' });

    await page.setRequestInterception(true);
    page.on('request', (req) => {
      void (async () => {
        try {
          const reqUrl = req.url();
          if (reqUrl.startsWith('data:') || reqUrl.startsWith('blob:')) {
            await req.continue();
            return;
          }
          const resourceType = req.resourceType();
          if (resourceType === 'media' || resourceType === 'font') {
            await req.abort();
            return;
          }
          let parsed: URL;
          try {
            parsed = new URL(reqUrl);
          } catch {
            await req.abort();
            return;
          }
          if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
            await req.abort();
            return;
          }
          const hostKey = parsed.hostname.toLowerCase();
          let isSafe = hostSafeCache.get(hostKey);
          if (isSafe === undefined) {
            try {
              await assertPublicRoutableUrl(reqUrl);
              isSafe = true;
            } catch {
              isSafe = false;
            }
            hostSafeCache.set(hostKey, isSafe);
          }
          if (!isSafe) {
            await req.abort();
            return;
          }
          await req.continue();
        } catch {
          await req.abort().catch(() => undefined);
        }
      })();
    });

    await page
      .goto(targetUrl, {
        waitUntil: 'domcontentloaded',
        timeout: 12000,
      })
      .catch(() => undefined);

    await new Promise((resolve) => setTimeout(resolve, 1400));
    const finalUrl = page.url();
    await assertPublicRoutableUrl(finalUrl);
    const html = await page.content();
    if (!html || html.length < 80) return null;
    return extractFromHtml(html.slice(0, 1_500_000), finalUrl);
  } catch {
    return null;
  } finally {
    if (page) {
      await page.close().catch(() => undefined);
    }
  }
}

function mergeWebsiteCrawlResults(
  primary: WebsiteCrawlResult,
  secondary: WebsiteCrawlResult
): WebsiteCrawlResult {
  const emails = Array.from(new Set([...primary.emails, ...secondary.emails]));
  const phones = Array.from(new Set([...primary.phones, ...secondary.phones]));
  const socialWebsites = Array.from(
    new Set([...primary.socialWebsites, ...secondary.socialWebsites])
  );
  const extraPhotos = [...primary.extraPhotos];
  for (const p of secondary.extraPhotos) {
    if (
      !extraPhotos.includes(p) &&
      extraPhotos.length < VALIDATION_LIMITS.BUSINESS_MAX_PHOTOS
    ) {
      extraPhotos.push(p);
    }
  }
  return {
    emails,
    phones,
    socialWebsites,
    whatsappAddress: primary.whatsappAddress || secondary.whatsappAddress,
    metaDescription: primary.metaDescription || secondary.metaDescription,
    extraPhotos,
    textSnippet:
      primary.textSnippet.length >= secondary.textSnippet.length
        ? primary.textSnippet
        : secondary.textSnippet,
    contactUrlCandidate:
      primary.contactUrlCandidate || secondary.contactUrlCandidate,
  };
}

async function crawlBusinessWebsite(
  websiteUrl: string,
  actionCandidateUrl: string,
  browser?: Browser | null
): Promise<WebsiteCrawlResult> {
  const empty: WebsiteCrawlResult = {
    emails: [],
    phones: [],
    socialWebsites: [],
    whatsappAddress: '',
    metaDescription: '',
    extraPhotos: [],
    textSnippet: '',
    contactUrlCandidate: '',
  };

  try {
    await assertPublicRoutableUrl(websiteUrl);
  } catch (err) {
    return {
      ...empty,
      warning:
        err instanceof Error
          ? `Skipped linked website (${err.message})`
          : 'Skipped linked website.',
    };
  }

  let primary: WebsiteCrawlResult | null = null;
  try {
    const html = await fetchPublicHtmlSafe(websiteUrl);
    primary = extractFromHtml(html, websiteUrl);
  } catch {
    // Some websites reject Node TLS or require JS rendering; Chromium fallback handles below
  }

  const looksSparse =
    !primary ||
    (primary.emails.length === 0 &&
      primary.socialWebsites.length === 0 &&
      primary.extraPhotos.length === 0 &&
      primary.textSnippet.length < 350);

  if (looksSparse && browser) {
    const browserRes = await crawlWebsiteWithChromium(browser, websiteUrl);
    if (browserRes) {
      primary = primary
        ? mergeWebsiteCrawlResults(primary, browserRes)
        : browserRes;
    }
  }

  // If no email yet and there's a /contact-us URL, check that too
  const contactTarget =
    (primary && primary.emails.length === 0 ? primary.contactUrlCandidate : '') ||
    (primary && primary.emails.length === 0 ? actionCandidateUrl : '');

  if (contactTarget && contactTarget !== websiteUrl) {
    try {
      const contactHtml = await fetchPublicHtmlSafe(contactTarget);
      const secondary = extractFromHtml(contactHtml, contactTarget);
      primary = primary
        ? mergeWebsiteCrawlResults(primary, secondary)
        : secondary;
    } catch {
      if (browser) {
        const secondaryBrowser = await crawlWebsiteWithChromium(
          browser,
          contactTarget
        );
        if (secondaryBrowser) {
          primary = primary
            ? mergeWebsiteCrawlResults(primary, secondaryBrowser)
            : secondaryBrowser;
        }
      }
    }
  }

  if (!primary) {
    return {
      ...empty,
      warning:
        'Linked website could not be reached for email/social auto-detection; Google Maps details were imported cleanly.',
    };
  }

  return primary;
}

interface BingFallbackResult {
  website: string;
  phone: string;
  description: string;
  rawCategory: string;
  socialWebsites: string[];
  photos: string[];
}

function decodeBingTargetUrl(rawHref: string): string {
  const trimmed = rawHref.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed, 'https://www.bing.com');
    if (
      parsed.hostname.endsWith('bing.com') &&
      parsed.pathname.startsWith('/ck/a')
    ) {
      const uParam = parsed.searchParams.get('u') || '';
      if (uParam.startsWith('a1')) {
        const b64 = uParam.slice(2).replace(/-/g, '+').replace(/_/g, '/');
        const decoded = Buffer.from(b64, 'base64').toString('utf8');
        if (decoded.startsWith('http://') || decoded.startsWith('https://')) {
          return cleanOutboundUrl(decoded);
        }
      }
    }
    return cleanOutboundUrl(parsed.toString());
  } catch {
    return '';
  }
}

async function crawlBingBusinessFallback(
  browser: Browser,
  params: {
    name: string;
    city: string;
    address: string;
    phone: string;
  }
): Promise<BingFallbackResult> {
  const empty: BingFallbackResult = {
    website: '',
    phone: '',
    description: '',
    rawCategory: '',
    socialWebsites: [],
    photos: [],
  };
  const query = [params.name, params.city || params.address, params.phone]
    .filter(Boolean)
    .join(' ')
    .trim();
  if (!query) return empty;

  let page: Awaited<ReturnType<Browser['newPage']>> | null = null;
  try {
    page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 800 });
    await page.setUserAgent(DESKTOP_USER_AGENT);
    await page.setExtraHTTPHeaders({ 'Accept-Language': 'en-US,en;q=0.9' });

    await page.setRequestInterception(true);
    page.on('request', (req) => {
      void (async () => {
        try {
          const reqUrl = req.url();
          if (reqUrl.startsWith('data:') || reqUrl.startsWith('blob:')) {
            await req.continue();
            return;
          }
          const parsed = new URL(reqUrl);
          if (
            (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') ||
            !isAllowedBingAssetHost(parsed.hostname) ||
            req.resourceType() === 'media'
          ) {
            await req.abort();
            return;
          }
          await req.continue();
        } catch {
          await req.abort().catch(() => undefined);
        }
      })();
    });

    const searchUrl = `https://www.bing.com/search?q=${encodeURIComponent(query)}`;
    await page
      .goto(searchUrl, { waitUntil: 'domcontentloaded', timeout: 10000 })
      .catch(() => undefined);
    await page
      .waitForSelector('.b_algo, .b_entityTP', { timeout: 5000 })
      .catch(() => undefined);

    const extracted = await page.evaluate(() => {
      const entity = document.querySelector('.b_entityTP');
      const entityText = entity?.textContent?.replace(/\s+/g, ' ').trim() || '';
      const entityLinks = Array.from(
        document.querySelectorAll('.b_entityTP a[href]')
      ).map((a) => ({
        text: (a.textContent || '').trim(),
        href: a.getAttribute('href') || '',
      }));

      const algoResults = Array.from(document.querySelectorAll('.b_algo'))
        .slice(0, 8)
        .map((el) => {
          const a = el.querySelector('h2 a[href]');
          const snippet =
            el.querySelector('.b_caption p, .b_lineclamp2, .b_lineclamp3')
              ?.textContent?.trim() || '';
          return {
            title: (a?.textContent || '').trim(),
            href: a?.getAttribute('href') || '',
            snippet,
          };
        });

      const entityImgs = Array.from(
        document.querySelectorAll('.b_entityTP img[src]')
      )
        .map((img) => img.getAttribute('src') || '')
        .filter((s) => s.startsWith('https://'));

      return { entityText, entityLinks, algoResults, entityImgs };
    });

    const directoryPattern =
      /facebook\.com|instagram\.com|linkedin\.com|youtube\.com|twitter\.com|x\.com|tiktok\.com|yelp\.|yell\.com|trustpilot\.|checkatrade\.|tripadvisor\.|yellowpages\.|companieshouse\.gov\.uk|endole\.co\.uk|google\.com|bing\.com|wikipedia\.org/i;

    let website = '';
    const socialWebsites: string[] = [];
    let description = '';

    for (const link of extracted.entityLinks) {
      const target = decodeBingTargetUrl(link.href);
      if (!target) continue;
      if (
        /facebook\.com\/|instagram\.com\/|linkedin\.com\/|youtube\.com\/|tiktok\.com\/|x\.com\/|twitter\.com\//i.test(
          target
        )
      ) {
        const entry = `${detectWebsitePlatform(target)}::${target}`;
        if (!socialWebsites.includes(entry)) socialWebsites.push(entry);
        continue;
      }
      if (!website && !directoryPattern.test(target) && /website/i.test(link.text)) {
        website = target;
      }
    }

    for (const row of extracted.algoResults) {
      const target = decodeBingTargetUrl(row.href);
      if (!target) continue;
      if (
        /facebook\.com\/|instagram\.com\/|linkedin\.com\/|youtube\.com\/|tiktok\.com\/|x\.com\/|twitter\.com\//i.test(
          target
        )
      ) {
        if (!/sharer\.php|intent\/tweet/i.test(target)) {
          const entry = `${detectWebsitePlatform(target)}::${target}`;
          if (!socialWebsites.includes(entry)) socialWebsites.push(entry);
        }
        continue;
      }
      if (!website && !directoryPattern.test(target)) {
        website = target;
        if (!description && row.snippet) {
          description = row.snippet;
        }
      }
    }

    if (!description && extracted.algoResults[0]?.snippet) {
      description = extracted.algoResults[0].snippet;
    }

    const phoneMatch = extracted.entityText.match(
      /(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{2,4}\)?[\s.-]?)?\d{3,4}[\s.-]?\d{3,4}/
    );
    const phone = phoneMatch ? phoneMatch[0].trim() : '';

    return {
      website,
      phone,
      description: description.slice(0, VALIDATION_LIMITS.BUSINESS_DESCRIPTION_MAX),
      rawCategory: '',
      socialWebsites: socialWebsites.slice(0, VALIDATION_LIMITS.BUSINESS_MAX_EXTRA_WEBSITES),
      photos: extracted.entityImgs.slice(0, VALIDATION_LIMITS.BUSINESS_MAX_PHOTOS),
    };
  } catch {
    return empty;
  } finally {
    if (page) {
      await page.close().catch(() => undefined);
    }
  }
}

interface GoogleEmbedPlaceData {
  name: string;
  address: string;
  city: string;
  lat: number;
  lng: number;
  phone: string;
  website: string;
  rawCategory: string;
  plusCode: string;
  rating: string;
  reviewCount: string;
  hoursEntries: string[];
}

function decodeGoogleRedirectWebsite(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/url?')) {
    try {
      const parsed = new URL(`https://www.google.com${trimmed}`);
      return parsed.searchParams.get('q') || '';
    } catch {
      return '';
    }
  }
  return trimmed;
}

async function resolveCanonicalMapsUrl(startUrl: URL): Promise<string> {
  let current = startUrl.toString();
  for (let hop = 0; hop < 6; hop++) {
    let parsedCurrent: URL;
    try {
      parsedCurrent = new URL(current);
    } catch {
      break;
    }
    const host = parsedCurrent.hostname.toLowerCase();
    // Unwrap /sorry/index?continue=... or consent.google.*?continue=... if encountered
    if (
      parsedCurrent.pathname.startsWith('/sorry/') ||
      host.startsWith('consent.google.')
    ) {
      const cont = parsedCurrent.searchParams.get('continue');
      if (cont) {
        current = cont;
        continue;
      }
      break;
    }
    const isShortener =
      host === 'maps.app.goo.gl' ||
      host === 'goo.gl' ||
      host === 'g.co' ||
      host === 'share.google' ||
      host === 'g.page';
    if (!isShortener) {
      break;
    }
    try {
      const res = await fetch(current, {
        method: 'GET',
        redirect: 'manual',
        signal: AbortSignal.timeout(7000),
        headers: {
          'User-Agent': DESKTOP_USER_AGENT,
          'Accept-Language': 'en-US,en;q=0.9',
        },
      });
      const loc = res.headers.get('location');
      if (!loc) break;
      const nextUrl = new URL(loc, current);
      if (
        nextUrl.pathname.startsWith('/sorry/') ||
        nextUrl.hostname.toLowerCase().startsWith('consent.google.')
      ) {
        const cont = nextUrl.searchParams.get('continue');
        if (cont) {
          current = cont;
          continue;
        }
        break;
      }
      validateGoogleMapsUrl(nextUrl.toString());
      current = nextUrl.toString();
    } catch {
      break;
    }
  }
  return current;
}

function parseNameFromMapsUrl(urlStr: string): string {
  const match = urlStr.match(/\/maps\/place\/([^/@?]+)/);
  if (!match?.[1]) return '';
  try {
    return decodeURIComponent(match[1].replace(/\+/g, ' ')).trim();
  } catch {
    return match[1].replace(/\+/g, ' ').trim();
  }
}

async function fetchGoogleEmbedPlaceData(
  canonicalUrl: string
): Promise<GoogleEmbedPlaceData | null> {
  let embedUrl = '';
  const cidHexMatch =
    canonicalUrl.match(/!1s0x[0-9a-fA-F]+:0x([0-9a-fA-F]+)/) ||
    canonicalUrl.match(/:0x([0-9a-fA-F]+)/);
  if (cidHexMatch?.[1]) {
    try {
      const cidDecimal = BigInt(`0x${cidHexMatch[1]}`).toString();
      if (/^\d+$/.test(cidDecimal)) {
        embedUrl = `https://maps.google.com/maps?cid=${cidDecimal}&output=embed`;
      }
    } catch {
      // Fallback below
    }
  }

  if (!embedUrl) {
    const cidQueryMatch = canonicalUrl.match(/[?&]cid=(\d+)/);
    if (cidQueryMatch?.[1]) {
      embedUrl = `https://maps.google.com/maps?cid=${cidQueryMatch[1]}&output=embed`;
    }
  }

  if (!embedUrl) {
    const urlName = parseNameFromMapsUrl(canonicalUrl);
    const coords = parseCoordsFromMapsUrl(canonicalUrl);
    const qParts = [
      urlName,
      coords.lat !== 0 || coords.lng !== 0 ? `${coords.lat},${coords.lng}` : '',
    ]
      .filter(Boolean)
      .join(' ');
    if (qParts) {
      embedUrl = `https://maps.google.com/maps?q=${encodeURIComponent(qParts)}&output=embed`;
    }
  }

  if (!embedUrl) return null;

  try {
    const res = await fetch(embedUrl, {
      method: 'GET',
      signal: AbortSignal.timeout(8000),
      headers: {
        'User-Agent': DESKTOP_USER_AGENT,
        'Accept-Language': 'en-US,en;q=0.9',
      },
    });
    if (!res.ok) return null;
    const html = await res.text();
    const startIdx = html.indexOf('initEmbed(');
    if (startIdx < 0) return null;
    const afterStart = startIdx + 'initEmbed('.length;
    const endIdx = html.indexOf(');\n', afterStart);
    const altEndIdx = endIdx >= 0 ? endIdx : html.indexOf(');', afterStart);
    if (altEndIdx <= afterStart) return null;

    const payload = JSON.parse(html.slice(afterStart, altEndIdx)) as unknown[];
    const section = Array.isArray(payload?.[21]) ? (payload[21] as unknown[]) : null;
    const placeArr = Array.isArray(section?.[3]) ? (section[3] as unknown[]) : null;
    if (!placeArr) return null;

    const spotMeta = Array.isArray(placeArr[0]) ? (placeArr[0] as unknown[]) : null;
    const coordPair = Array.isArray(spotMeta?.[2]) ? (spotMeta[2] as unknown[]) : null;
    const lat = Number(coordPair?.[0]) || 0;
    const lng = Number(coordPair?.[1]) || 0;

    const name = typeof placeArr[1] === 'string' ? placeArr[1].trim() : '';
    const addrParts = Array.isArray(placeArr[2])
      ? placeArr[2].filter((p): p is string => typeof p === 'string')
      : [];
    const fullAddr =
      (typeof placeArr[13] === 'string' && placeArr[13].trim()) ||
      addrParts.join(', ');

    const ratingNum = typeof placeArr[3] === 'number' ? placeArr[3] : null;
    const rating = ratingNum !== null ? ratingNum.toFixed(1) : '';
    const reviewCount = typeof placeArr[4] === 'string' ? placeArr[4].trim() : '';
    const phone = typeof placeArr[7] === 'string' ? placeArr[7].trim() : '';

    const websiteBlock = Array.isArray(placeArr[11])
      ? (placeArr[11] as unknown[])
      : null;
    const rawSite =
      typeof websiteBlock?.[0] === 'string'
        ? decodeGoogleRedirectWebsite(websiteBlock[0])
        : '';
    const website = cleanOutboundUrl(rawSite);
    const rawCategory =
      typeof placeArr[12] === 'string' ? placeArr[12].trim() : '';

    const plusBlock = Array.isArray(placeArr[38])
      ? (placeArr[38] as unknown[])
      : null;
    const plusLabelArr = Array.isArray(plusBlock?.[2])
      ? (plusBlock[2] as unknown[])
      : null;
    const plusCode =
      typeof plusLabelArr?.[0] === 'string' ? plusLabelArr[0].trim() : '';

    const hoursEntries: string[] = [];
    const hoursRoot = Array.isArray(placeArr[39])
      ? (placeArr[39] as unknown[])
      : null;
    const weekDays = Array.isArray(hoursRoot?.[0])
      ? (hoursRoot[0] as unknown[])
      : [];
    for (const dayRow of weekDays) {
      if (!Array.isArray(dayRow)) continue;
      const dayName = typeof dayRow[0] === 'string' ? dayRow[0].trim() : '';
      const slots = Array.isArray(dayRow[3]) ? (dayRow[3] as unknown[]) : [];
      const firstSlot = Array.isArray(slots[0]) ? (slots[0] as unknown[]) : null;
      const timeStr =
        typeof firstSlot?.[0] === 'string' ? firstSlot[0].trim() : '';
      if (dayName && timeStr) {
        hoursEntries.push(`${dayName}, ${timeStr}`);
      }
    }

    const city = extractCityFromAddressAndPlusCode(fullAddr, plusCode);

    return {
      name,
      address: fullAddr,
      city,
      lat: Number.isFinite(lat) ? Number(lat.toFixed(6)) : 0,
      lng: Number.isFinite(lng) ? Number(lng.toFixed(6)) : 0,
      phone,
      website,
      rawCategory,
      plusCode,
      rating,
      reviewCount,
      hoursEntries,
    };
  } catch {
    return null;
  }
}

async function reverseGeocodeNominatim(
  lat: number,
  lng: number
): Promise<{ address: string; city: string } | null> {
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) {
    return null;
  }
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&addressdetails=1&lat=${lat}&lon=${lng}`,
      {
        signal: AbortSignal.timeout(6000),
        headers: {
          'User-Agent': 'EvereviewCommunityDirectory/1.0 (contact@evereview.app)',
          'Accept-Language': 'en',
        },
      }
    );
    if (!res.ok) return null;
    const data = (await res.json().catch(() => null)) as {
      display_name?: string;
      address?: {
        city?: string;
        town?: string;
        village?: string;
        municipality?: string;
        county?: string;
        state?: string;
      };
    } | null;
    if (!data?.display_name) return null;
    const city =
      data.address?.city ||
      data.address?.town ||
      data.address?.village ||
      data.address?.municipality ||
      data.address?.county ||
      data.address?.state ||
      '';
    return {
      address: data.display_name.slice(0, VALIDATION_LIMITS.BUSINESS_ADDRESS_MAX),
      city: city.slice(0, VALIDATION_LIMITS.BUSINESS_CITY_MAX),
    };
  } catch {
    return null;
  }
}

export async function scrapeGoogleMapsBusiness(params: {
  url: string;
  availableCategories?: readonly string[];
  availableServicesByCategory?: Record<string, readonly string[]>;
}): Promise<ScrapedBusinessData> {
  const validatedMapsUrl = validateGoogleMapsUrl(params.url);
  const canonicalUrl = await resolveCanonicalMapsUrl(validatedMapsUrl);
  const executablePath = resolveChromiumExecutablePath();
  const warnings: string[] = [];

  // Fast structured Maps embed extraction (works reliably even if full Maps web triggers /sorry/index)
  const embedData = await fetchGoogleEmbedPlaceData(canonicalUrl);

  let domData = {
    h1: '',
    rawCategory: '',
    address: '',
    phone: '',
    websiteHref: '',
    actionLinks: [] as string[],
    plusCode: '',
    hoursAria: [] as string[],
    ownerSummary: '',
    editorialDesc: '',
    rating: '',
    reviewCount: '',
    domImgs: [] as string[],
    appImgs: [] as string[],
    appEmails: [] as string[],
    appSocials: [] as string[],
    hasAboutTab: false,
  };
  let aboutTokens: string[] = [];
  let resolvedMapsUrl = canonicalUrl;
  let blockedByCaptcha = false;

  let name = '';
  let rawCategory = '';
  let address = '';
  let plusCode = '';
  let city = '';
  let lat = 0;
  let lng = 0;
  let hours = '';
  let website = '';
  let actionBookingUrl = '';
  let phone = '';
  let email = '';
  let description = '';
  const additionalWebsites: string[] = [];
  const photoMap = new Map<string, string>();
  let siteResult: WebsiteCrawlResult = {
    emails: [],
    phones: [],
    socialWebsites: [],
    whatsappAddress: '',
    metaDescription: '',
    extraPhotos: [],
    textSnippet: '',
    contactUrlCandidate: '',
  };

  let browser: Browser | null = null;
  try {
    browser = await puppeteer.launch({
      executablePath,
      headless: true,
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--disable-gpu',
        '--disable-blink-features=AutomationControlled',
      ],
    });

    const page = await browser.newPage();
    await page.setViewport({ width: 1366, height: 900 });
    await page.setUserAgent(DESKTOP_USER_AGENT);
    await page.setExtraHTTPHeaders({ 'Accept-Language': 'en-US,en;q=0.9' });

    // Guard Chromium requests against local/private network access & unnecessary third-party tracking
    await page.setRequestInterception(true);
    page.on('request', (req) => {
      const reqUrl = req.url();
      if (reqUrl.startsWith('data:') || reqUrl.startsWith('blob:')) {
        void req.continue();
        return;
      }
      try {
        const parsed = new URL(reqUrl);
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
          void req.abort();
          return;
        }
        if (!isAllowedGoogleAssetHost(parsed.hostname)) {
          void req.abort();
          return;
        }
        const resourceType = req.resourceType();
        if (resourceType === 'media') {
          void req.abort();
          return;
        }
        void req.continue();
      } catch {
        void req.abort();
      }
    });

    await page
      .goto(canonicalUrl, {
        waitUntil: 'domcontentloaded',
        timeout: 18000,
      })
      .catch(() => undefined);

    await page
      .waitForFunction(
        () =>
          Boolean(document.querySelector('h1')) ||
          window.location.href.includes('/sorry/') ||
          window.location.hostname.startsWith('consent.google.'),
        { timeout: 10000 }
      )
      .catch(() => undefined);

    if (page.url().includes('/sorry/')) {
      blockedByCaptcha = true;
      const cont = new URL(page.url()).searchParams.get('continue');
      if (cont) resolvedMapsUrl = cont;
    } else {
      // Handle Google Cookie Consent screen if encountered
      if (page.url().includes('consent.google.')) {
        const consentBtn = await page.$(
          'form[action*="consent"] button[type="submit"], button[aria-label*="Accept"], button[aria-label*="Reject"]'
        );
        if (consentBtn) {
          await Promise.all([
            page
              .waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 12000 })
              .catch(() => undefined),
            consentBtn.click(),
          ]);
        }
      }

      if (page.url().includes('/sorry/')) {
        blockedByCaptcha = true;
        const cont = new URL(page.url()).searchParams.get('continue');
        if (cont) resolvedMapsUrl = cont;
      } else {
        await page.waitForSelector('h1', { timeout: 10000 }).catch(() => undefined);
        await new Promise((resolve) => setTimeout(resolve, 1600));
        resolvedMapsUrl = page.url();

        domData = await page.evaluate(() => {
          const h1 = document.querySelector('h1')?.textContent?.trim() || '';
          const rawCategory =
            document
              .querySelector('button[jsaction*="category"]')
              ?.textContent?.trim() || '';

          const addressEl = document.querySelector('[data-item-id="address"]');
          const address =
            addressEl
              ?.getAttribute('aria-label')
              ?.replace(/^Address:\s*/i, '')
              .trim() ||
            addressEl?.textContent?.trim() ||
            '';

          const phoneEl = document.querySelector('[data-item-id^="phone"]');
          const phone =
            phoneEl
              ?.getAttribute('aria-label')
              ?.replace(/^Phone:\s*/i, '')
              .trim() ||
            phoneEl?.textContent?.trim() ||
            '';

          const websiteHref =
            document
              .querySelector('[data-item-id="authority"]')
              ?.getAttribute('href') || '';
          const actionLinks = Array.from(
            document.querySelectorAll('a[data-item-id^="action:"]')
          )
            .map((el) => el.getAttribute('href') || '')
            .filter(Boolean);

          const plusCodeEl = document.querySelector('[data-item-id="oloc"]');
          const plusCode =
            plusCodeEl
              ?.getAttribute('aria-label')
              ?.replace(/^Plus code:\s*/i, '')
              .trim() ||
            plusCodeEl?.textContent?.trim() ||
            '';

          const hoursAria = Array.from(document.querySelectorAll('[aria-label]'))
            .map((el) => el.getAttribute('aria-label') || '')
            .filter((a) =>
              /^(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)[,\s]/i.test(
                a
              )
            );

          const ownerSummaryEl = Array.from(
            document.querySelectorAll('[role="main"] div')
          ).find((el) => {
            const txt = el.textContent?.trim() || '';
            return (
              txt.startsWith('From the owner') &&
              txt.length > 25 &&
              txt.length < 700
            );
          });
          const ownerSummary = ownerSummaryEl
            ? (ownerSummaryEl.textContent || '')
                .replace(/^From the owner/i, '')
                .replace(
                  /\s*\d+\s+(?:minute|hour|day|week|month|year)s?\s+ago\s*(?:Learn more)?$/i,
                  ''
                )
                .replace(/\bLearn more\b$/i, '')
                .trim()
            : '';

          const editorialDesc =
            document.querySelector('.PYvSYb')?.textContent?.trim() || '';

          const rating =
            document
              .querySelector('div.F7nice span[aria-hidden="true"]')
              ?.textContent?.trim() || '';
          const reviewCount =
            document
              .querySelector('div.F7nice span[aria-label*="review"]')
              ?.getAttribute('aria-label')
              ?.trim() || '';

          const domImgs = Array.from(document.querySelectorAll('img'))
            .map((img) => img.src || '')
            .filter((src) => src.includes('googleusercontent.com'));

          let appImgs: string[] = [];
          let appEmails: string[] = [];
          let appSocials: string[] = [];
          try {
            const w = window as unknown as {
              APP_INITIALIZATION_STATE?: unknown;
            };
            const rawState = JSON.stringify(w.APP_INITIALIZATION_STATE || []);
            appImgs =
              rawState.match(
                /https:\/\/lh[35]\.googleusercontent\.com\/[^"\\]+/g
              ) || [];
            appEmails =
              rawState.match(
                /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g
              ) || [];
            const allStateUrls =
              rawState.match(/https?:\/\/[^"\\ ]+/g) || [];
            appSocials = allStateUrls.filter((u) =>
              /facebook\.com|instagram\.com|linkedin\.com|youtube\.com|twitter\.com|x\.com|tiktok\.com|wa\.me/i.test(
                u
              )
            );
          } catch {
            // Ignore serialization fallback
          }

          const tabs = Array.from(document.querySelectorAll('[role="tab"]')).map(
            (t) => ({
              label: (t.textContent || '').trim(),
            })
          );

          return {
            h1,
            rawCategory,
            address,
            phone,
            websiteHref,
            actionLinks,
            plusCode,
            hoursAria,
            ownerSummary,
            editorialDesc,
            rating,
            reviewCount,
            domImgs,
            appImgs,
            appEmails,
            appSocials,
            hasAboutTab: tabs.some((t) => /about/i.test(t.label)),
          };
        });

        // Try clicking the "About" tab on Google Maps if present to collect Service options / Highlights
        if (domData.hasAboutTab) {
          try {
            await page.evaluate(() => {
              const aboutTab = Array.from(
                document.querySelectorAll('[role="tab"]')
              ).find((t) => /about/i.test(t.textContent || ''));
              if (aboutTab instanceof HTMLElement) {
                aboutTab.click();
              }
            });
            await new Promise((resolve) => setTimeout(resolve, 900));
            aboutTokens = await page.evaluate(() => {
              const items = Array.from(
                document.querySelectorAll(
                  '[role="main"] li, [role="main"] [aria-label]'
                )
              )
                .map((el) => el.textContent?.trim() || '')
                .filter(
                  (t) =>
                    t.length >= 3 &&
                    t.length <= 42 &&
                    !/^(Overview|Reviews|About|Photos|Updates)$/i.test(t)
                );
              return Array.from(new Set(items)).slice(0, 20);
            });
          } catch {
            // Non-fatal if About tab doesn't expose extra chips
          }
        }
      }
    }

    await page.close().catch(() => undefined);

    const urlCoords = parseCoordsFromMapsUrl(resolvedMapsUrl);
    lat =
      embedData && (embedData.lat !== 0 || embedData.lng !== 0)
        ? embedData.lat
        : urlCoords.lat;
    lng =
      embedData && (embedData.lat !== 0 || embedData.lng !== 0)
        ? embedData.lng
        : urlCoords.lng;

    const urlNameFallback = parseNameFromMapsUrl(resolvedMapsUrl);
    name = stripPuaIcons(
      domData.h1 || embedData?.name || urlNameFallback
    ).slice(0, VALIDATION_LIMITS.ITEM_NAME_MAX);
    rawCategory = stripPuaIcons(
      domData.rawCategory || embedData?.rawCategory || ''
    );

    address = stripPuaIcons(domData.address || embedData?.address || '').slice(
      0,
      VALIDATION_LIMITS.BUSINESS_ADDRESS_MAX
    );
    plusCode = stripPuaIcons(domData.plusCode || embedData?.plusCode || '');
    city =
      extractCityFromAddressAndPlusCode(address, plusCode) ||
      embedData?.city ||
      '';

    if ((!address || !city) && (lat !== 0 || lng !== 0)) {
      const geoFallback = await reverseGeocodeNominatim(lat, lng);
      if (geoFallback) {
        if (!address) address = geoFallback.address;
        if (!city) city = geoFallback.city;
      }
    }

    const hoursSource =
      domData.hoursAria.length > 0
        ? domData.hoursAria
        : embedData?.hoursEntries || [];
    hours = formatCompactHours(hoursSource);

    website =
      cleanOutboundUrl(domData.websiteHref) || embedData?.website || '';
    actionBookingUrl =
      domData.actionLinks
        .map((u) => cleanOutboundUrl(u))
        .find((u) => u && u !== website) || '';

    for (const rawImg of [...domData.domImgs, ...domData.appImgs]) {
      const upgraded = upgradeGooglePhotoUrl(rawImg);
      if (!upgraded) continue;
      const key = upgraded.split('=')[0];
      if (!photoMap.has(key)) {
        photoMap.set(key, upgraded);
      }
      if (photoMap.size >= VALIDATION_LIMITS.BUSINESS_MAX_PHOTOS) break;
    }

    let bingDescription = '';
    let bingPhone = '';
    const bingSocials: string[] = [];

    if (
      blockedByCaptcha &&
      name &&
      (!website || !embedData || photoMap.size === 0)
    ) {
      const bingData = await crawlBingBusinessFallback(browser, {
        name,
        city,
        address,
        phone: stripPuaIcons(domData.phone || embedData?.phone || ''),
      });
      if (!website && bingData.website) {
        website = bingData.website;
      }
      bingPhone = bingData.phone;
      bingDescription = bingData.description;
      bingSocials.push(...bingData.socialWebsites);
      for (const bImg of bingData.photos) {
        const key = bImg.split('?')[0];
        if (
          !photoMap.has(key) &&
          photoMap.size < VALIDATION_LIMITS.BUSINESS_MAX_PHOTOS
        ) {
          photoMap.set(key, bImg);
        }
      }
    }

    if (website) {
      siteResult = await crawlBusinessWebsite(website, actionBookingUrl, browser);
      if (siteResult.warning) {
        warnings.push(siteResult.warning);
      }
    }

    if (blockedByCaptcha && (embedData || website)) {
      warnings.push(
        'Google Maps web view temporarily rate-limited this server IP; place details were imported via Google Maps embed, search & website crawl.'
      );
    }

    phone = stripPuaIcons(
      domData.phone || embedData?.phone || siteResult.phones[0] || bingPhone || ''
    ).slice(0, VALIDATION_LIMITS.BUSINESS_PHONE_MAX);

    const mergedEmails = filterValidEmails([
      ...siteResult.emails,
      ...domData.appEmails,
    ]);
    email = mergedEmails[0] || '';

    const pushAdditional = (entry: string) => {
      const trimmed = entry
        .trim()
        .slice(0, VALIDATION_LIMITS.BUSINESS_EXTRA_WEBSITE_MAX);
      if (
        trimmed &&
        !additionalWebsites.includes(trimmed) &&
        additionalWebsites.length < VALIDATION_LIMITS.BUSINESS_MAX_EXTRA_WEBSITES
      ) {
        additionalWebsites.push(trimmed);
      }
    };

    for (const social of [...siteResult.socialWebsites, ...bingSocials]) {
      pushAdditional(social);
    }
    for (const rawSoc of domData.appSocials) {
      const cleanSoc = cleanOutboundUrl(rawSoc);
      if (cleanSoc && !/sharer\.php|intent\/tweet/i.test(cleanSoc)) {
        pushAdditional(`${detectWebsitePlatform(cleanSoc)}::${cleanSoc}`);
      }
    }
    if (actionBookingUrl) {
      pushAdditional(
        `${detectWebsitePlatform(actionBookingUrl)}::${actionBookingUrl}`
      );
    }
    const cleanMapsListingUrl = validatedMapsUrl
      .toString()
      .slice(0, VALIDATION_LIMITS.BUSINESS_WEBSITE_MAX);
    if (cleanMapsListingUrl) {
      pushAdditional(`Google Maps::${cleanMapsListingUrl}`);
    }

    for (const extraImg of siteResult.extraPhotos) {
      const key = extraImg.split('?')[0];
      if (!photoMap.has(key) && photoMap.size < VALIDATION_LIMITS.BUSINESS_MAX_PHOTOS) {
        photoMap.set(key, extraImg);
      }
    }

    const rawDesc =
      stripPuaIcons(domData.editorialDesc) ||
      stripPuaIcons(domData.ownerSummary) ||
      stripPuaIcons(siteResult.metaDescription) ||
      stripPuaIcons(bingDescription);
    description = rawDesc.slice(0, VALIDATION_LIMITS.BUSINESS_DESCRIPTION_MAX);
  } finally {
    if (browser) {
      await browser.close().catch(() => undefined);
    }
  }

  const { suggestedCategory, services } = mapCategoryAndServices({
    rawCategory,
    description,
    aboutTokens,
    websiteText: siteResult.textSnippet,
    availableCategories: params.availableCategories || BUSINESS_CATEGORIES,
    availableServicesByCategory: params.availableServicesByCategory || {},
  });

  if (!name && !address) {
    throw new Error(
      'Could not locate a business listing at that Google Maps link. Make sure the link points directly to a place page.'
    );
  }

  return {
    name,
    rawCategory,
    suggestedCategory,
    services,
    description,
    address,
    city,
    lat,
    lng,
    phone,
    email,
    website,
    additionalWebsites,
    whatsappAddress: siteResult.whatsappAddress,
    hours,
    photos: Array.from(photoMap.values()).slice(
      0,
      VALIDATION_LIMITS.BUSINESS_MAX_PHOTOS
    ),
    resolvedMapsUrl: resolvedMapsUrl.slice(0, 500),
    plusCode,
    googleRating: stripPuaIcons(domData.rating || embedData?.rating || ''),
    googleReviewCount: stripPuaIcons(
      domData.reviewCount || embedData?.reviewCount || ''
    ),
    scrapeWarnings: warnings,
  };
}
