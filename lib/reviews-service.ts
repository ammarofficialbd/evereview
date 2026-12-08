'use client';

import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  Timestamp,
  type DocumentData,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from './firebase';
import { parsePlatformWebsiteEntry, sanitizeAdDestinationUrl, sanitizeExternalUrl } from './geo';
import {
  AD_PLACEMENTS,
  ADMIN_EMAIL,
  BUSINESS_CATEGORIES,
  DEFAULT_BRANDS,
  DEFAULT_BUSINESS_SERVICES,
  DEFAULT_COUNTRIES,
  DONATION_CURRENCIES,
  ITEM_CATEGORIES,
  ITEM_SUBCATEGORIES,
  LEGACY_PERSON_SUBCATEGORIES,
  MAX_SERVICES_PER_BUSINESS_CATEGORY,
  MAX_SUBCATEGORIES_PER_CATEGORY,
  PERSON_SUBCATEGORY_GROUPS,
  VALIDATION_LIMITS,
  type AdLinkedTargetType,
  type AdPlacement,
  type AdRequest,
  type AdRequestStatus,
  type AdStatus,
  type BusinessCategory,
  type BusinessListing,
  type BusinessListingMode,
  type BusinessListingTier,
  type BusinessOwnerContact,
  type BusinessProfile,
  type BusinessStatus,
  type CatalogConfig,
  type DonationConfig,
  type DonationCurrency,
  type DonationRecord,
  type ItemCategory,
  type ItemReview,
  type ReviewItem,
  type ReviewTargetType,
  type SiteAd,
} from './types';

function toMillis(value: unknown): number {
  if (value instanceof Timestamp) {
    return value.toMillis();
  }
  if (
    value &&
    typeof value === 'object' &&
    'seconds' in value &&
    typeof (value as { seconds: unknown }).seconds === 'number'
  ) {
    return (value as { seconds: number }).seconds * 1000;
  }
  return Date.now();
}

export function normalizeDisplayName(user: User): string {
  const raw = (user.displayName || '').trim();
  if (raw.length > 0) {
    return raw.slice(0, VALIDATION_LIMITS.DISPLAY_NAME_MAX);
  }
  return 'Community Reviewer';
}

export function normalizeLookupName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

export const DEFAULT_CATALOG_CONFIG: CatalogConfig = {
  categories: [...ITEM_CATEGORIES],
  subCategoriesByCategory: Object.fromEntries(
    ITEM_CATEGORIES.map((cat) => [cat, [...ITEM_SUBCATEGORIES[cat]]])
  ),
  brands: [...DEFAULT_BRANDS],
  businessCategories: [...BUSINESS_CATEGORIES],
  businessServicesByCategory: Object.fromEntries(
    BUSINESS_CATEGORIES.map((cat) => [cat, [...DEFAULT_BUSINESS_SERVICES[cat]]])
  ),
  updatedByUid: '',
  updatedAtMs: 0,
};

export function mapCatalogConfigDoc(data: DocumentData): CatalogConfig {
  const rawCats = Array.isArray(data.categories)
    ? data.categories
        .filter((c): c is string => typeof c === 'string')
        .map((c) => c.trim().slice(0, VALIDATION_LIMITS.CATEGORY_MAX))
        .filter((c) => c.length > 0)
    : [];

  const uniqueCats: string[] = [];
  const seenCats = new Set<string>();
  for (const c of rawCats) {
    const key = c.toLowerCase();
    if (!seenCats.has(key)) {
      seenCats.add(key);
      uniqueCats.push(c);
    }
    if (uniqueCats.length >= 40) break;
  }

  const categories = uniqueCats.length > 0 ? uniqueCats : [...DEFAULT_CATALOG_CONFIG.categories];

  const rawMap =
    data.subCategoriesByCategory && typeof data.subCategoriesByCategory === 'object'
      ? (data.subCategoriesByCategory as Record<string, unknown>)
      : {};

  const subCategoriesByCategory: Record<string, string[]> = {};
  for (const cat of categories) {
    const rawSubs = rawMap[cat];
    if (Array.isArray(rawSubs)) {
      const cleanSubs: string[] = [];
      const seenSubs = new Set<string>();
      for (const s of rawSubs) {
        if (typeof s !== 'string') continue;
        const clean = s.trim().slice(0, VALIDATION_LIMITS.SUBCATEGORY_MAX);
        if (!clean) continue;
        const lower = clean.toLowerCase();
        if (!seenSubs.has(lower)) {
          seenSubs.add(lower);
          cleanSubs.push(clean);
        }
        if (cleanSubs.length >= MAX_SUBCATEGORIES_PER_CATEGORY) break;
      }
      const isLegacyPersonDefaults =
        cat === 'Person' &&
        cleanSubs.length === LEGACY_PERSON_SUBCATEGORIES.length &&
        cleanSubs.every((sub) =>
          LEGACY_PERSON_SUBCATEGORIES.some(
            (legacy) => legacy.toLowerCase() === sub.toLowerCase()
          )
        );
      subCategoriesByCategory[cat] = isLegacyPersonDefaults
        ? [...ITEM_SUBCATEGORIES.Person]
        : cleanSubs;
    } else if (
      (ITEM_CATEGORIES as readonly string[]).includes(cat) &&
      (ITEM_SUBCATEGORIES as Record<string, readonly string[]>)[cat]
    ) {
      subCategoriesByCategory[cat] = [
        ...(ITEM_SUBCATEGORIES as Record<string, readonly string[]>)[cat],
      ];
    } else {
      subCategoriesByCategory[cat] = [];
    }
  }

  let brands: string[];
  if (Array.isArray(data.brands)) {
    const cleanBrands: string[] = [];
    const seenBrands = new Set<string>();
    for (const rawBrand of data.brands) {
      if (typeof rawBrand !== 'string') continue;
      const clean = rawBrand.trim().slice(0, VALIDATION_LIMITS.BRAND_MAX);
      if (!clean) continue;
      const lower = clean.toLowerCase();
      if (!seenBrands.has(lower)) {
        seenBrands.add(lower);
        cleanBrands.push(clean);
      }
      if (cleanBrands.length >= 80) break;
    }
    brands = cleanBrands;
  } else {
    brands = [...DEFAULT_CATALOG_CONFIG.brands];
  }

  let businessCategories: string[];
  if (Array.isArray(data.businessCategories)) {
    const cleanBizCats: string[] = [];
    const seenBizCats = new Set<string>();
    for (const rawBizCat of data.businessCategories) {
      if (typeof rawBizCat !== 'string') continue;
      const clean = rawBizCat.trim().slice(0, VALIDATION_LIMITS.CATEGORY_MAX);
      if (!clean) continue;
      const lower = clean.toLowerCase();
      if (!seenBizCats.has(lower)) {
        seenBizCats.add(lower);
        cleanBizCats.push(clean);
      }
      if (cleanBizCats.length >= 40) break;
    }
    businessCategories =
      cleanBizCats.length > 0 ? cleanBizCats : [...DEFAULT_CATALOG_CONFIG.businessCategories];
  } else {
    businessCategories = [...DEFAULT_CATALOG_CONFIG.businessCategories];
  }

  const rawBizServicesMap =
    data.businessServicesByCategory &&
    typeof data.businessServicesByCategory === 'object'
      ? (data.businessServicesByCategory as Record<string, unknown>)
      : {};

  const businessServicesByCategory: Record<string, string[]> = {};
  for (const bizCat of businessCategories) {
    const rawServices = rawBizServicesMap[bizCat];
    if (Array.isArray(rawServices)) {
      const cleanServices: string[] = [];
      const seenServices = new Set<string>();
      for (const rawService of rawServices) {
        if (typeof rawService !== 'string') continue;
        const clean = rawService
          .trim()
          .slice(0, VALIDATION_LIMITS.BUSINESS_SERVICE_MAX);
        if (!clean) continue;
        const lower = clean.toLowerCase();
        if (!seenServices.has(lower)) {
          seenServices.add(lower);
          cleanServices.push(clean);
        }
        if (cleanServices.length >= MAX_SERVICES_PER_BUSINESS_CATEGORY) break;
      }
      businessServicesByCategory[bizCat] = cleanServices;
    } else if (
      (BUSINESS_CATEGORIES as readonly string[]).includes(bizCat) &&
      (DEFAULT_BUSINESS_SERVICES as Record<string, readonly string[]>)[bizCat]
    ) {
      businessServicesByCategory[bizCat] = [
        ...(DEFAULT_BUSINESS_SERVICES as Record<string, readonly string[]>)[bizCat],
      ];
    } else {
      businessServicesByCategory[bizCat] = [];
    }
  }

  return {
    categories,
    subCategoriesByCategory,
    brands,
    businessCategories,
    businessServicesByCategory,
    updatedByUid: String(data.updatedByUid || ''),
    updatedAtMs: toMillis(data.updatedAt),
  };
}

export function sanitizeItemCategory(
  input: string,
  allowedCategories?: readonly string[]
): ItemCategory {
  const trimmed = (input || '').trim().slice(0, VALIDATION_LIMITS.CATEGORY_MAX);
  if (!trimmed) {
    return allowedCategories && allowedCategories.length > 0
      ? allowedCategories[0]
      : 'Other';
  }
  if (allowedCategories && allowedCategories.length > 0) {
    const match = allowedCategories.find(
      (cat) => cat.toLowerCase() === trimmed.toLowerCase()
    );
    if (match) return match;
    return allowedCategories.includes('Other') ? 'Other' : allowedCategories[0];
  }
  return trimmed;
}

export function sanitizeItemSubCategory(
  category: ItemCategory,
  input?: string,
  subCategoriesMap?: Record<string, readonly string[]>
): string {
  const trimmed = (input || '').trim().slice(0, VALIDATION_LIMITS.SUBCATEGORY_MAX);
  if (!trimmed) return '';
  if (subCategoriesMap) {
    const allowed = subCategoriesMap[category] || [];
    const match = allowed.find((sub) => sub.toLowerCase() === trimmed.toLowerCase());
    return match || '';
  }
  return trimmed;
}

export function sanitizeItemBrand(
  input?: string,
  allowedBrands?: readonly string[]
): string {
  const trimmed = (input || '').trim().slice(0, VALIDATION_LIMITS.BRAND_MAX);
  if (!trimmed) return '';
  if (allowedBrands) {
    const match = allowedBrands.find((b) => b.toLowerCase() === trimmed.toLowerCase());
    return match || '';
  }
  return trimmed;
}

const COUNTRY_ALIASES: Record<string, string> = {
  us: 'United States',
  usa: 'United States',
  'u.s.': 'United States',
  'u.s.a.': 'United States',
  america: 'United States',
  uk: 'United Kingdom',
  'u.k.': 'United Kingdom',
  britain: 'United Kingdom',
  'great britain': 'United Kingdom',
  england: 'United Kingdom',
  uae: 'United Arab Emirates',
  bd: 'Bangladesh',
  korea: 'South Korea',
};

export function sanitizeItemCountry(
  category: ItemCategory,
  input?: string
): string {
  if (category !== 'Person') return '';
  const trimmed = (input || '').trim().replace(/\s+/g, ' ').slice(0, VALIDATION_LIMITS.COUNTRY_MAX);
  if (!trimmed) return '';
  const lower = trimmed.toLowerCase();
  if (COUNTRY_ALIASES[lower]) {
    return COUNTRY_ALIASES[lower];
  }
  const canonical = DEFAULT_COUNTRIES.find((c) => c.toLowerCase() === lower);
  return canonical || trimmed;
}

export function sanitizeBusinessCategory(
  input: string,
  allowedCategories?: readonly string[]
): BusinessCategory {
  const trimmed = (input || '').trim().slice(0, VALIDATION_LIMITS.CATEGORY_MAX);
  if (!trimmed) {
    return allowedCategories && allowedCategories.length > 0
      ? allowedCategories[0]
      : 'Other Service';
  }
  if (allowedCategories && allowedCategories.length > 0) {
    const match = allowedCategories.find(
      (cat) => cat.toLowerCase() === trimmed.toLowerCase()
    );
    if (match) return match;
    return allowedCategories.includes('Other Service')
      ? 'Other Service'
      : allowedCategories[0];
  }
  return trimmed;
}

export function sanitizeBusinessServices(services?: readonly string[]): string[] {
  if (!Array.isArray(services)) return [];
  const clean: string[] = [];
  const seen = new Set<string>();
  for (const raw of services) {
    if (typeof raw !== 'string') continue;
    const trimmed = raw
      .trim()
      .replace(/\s+/g, ' ')
      .slice(0, VALIDATION_LIMITS.BUSINESS_SERVICE_MAX);
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      clean.push(trimmed);
    }
    if (clean.length >= VALIDATION_LIMITS.BUSINESS_MAX_SERVICES) break;
  }
  return clean;
}

export function buildSafeTargetId(name: string, prefix = 'item'): string {
  const baseSlug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 44);
  const randomSuffix = Math.random().toString(36).slice(2, 8);
  const candidate = baseSlug ? `${baseSlug}-${randomSuffix}` : `${prefix}-${randomSuffix}`;
  return candidate.slice(0, VALIDATION_LIMITS.ITEM_ID_MAX);
}

export function mapItemDoc(id: string, data: DocumentData): ReviewItem {
  const reviewCount = typeof data.reviewCount === 'number' ? data.reviewCount : 0;
  const ratingSum = typeof data.ratingSum === 'number' ? data.ratingSum : 0;
  const averageRating =
    typeof data.averageRating === 'number'
      ? data.averageRating
      : reviewCount > 0
      ? Number((ratingSum / reviewCount).toFixed(2))
      : 0;

  const category = sanitizeItemCategory(String(data.category || 'Other'));
  return {
    id,
    name: String(data.name || ''),
    nameLower: String(data.nameLower || String(data.name || '').toLowerCase()),
    category,
    subCategory: sanitizeItemSubCategory(category, String(data.subCategory || '')),
    brand: category === 'Person' ? '' : sanitizeItemBrand(String(data.brand || '')),
    country: sanitizeItemCountry(category, String(data.country || '')),
    description: String(data.description || ''),
    imageUrl: String(data.imageUrl || ''),
    isSponsored: Boolean(data.isSponsored),
    createdByUid: String(data.createdByUid || ''),
    createdByName: String(data.createdByName || 'Community Member'),
    reviewCount,
    ratingSum,
    averageRating,
    isPublic: Boolean(data.isPublic),
    createdAtMs: toMillis(data.createdAt),
    updatedAtMs: toMillis(data.updatedAt),
  };
}

export function mapBusinessProfileDoc(id: string, data: DocumentData): BusinessProfile {
  return {
    id,
    ownerUid: String(data.ownerUid || id),
    displayName: String(data.displayName || 'Business Owner'),
    bio: String(data.bio || ''),
    businessEmail: String(data.businessEmail || ''),
    phone: String(data.phone || ''),
    website: String(data.website || ''),
    isPublic: Boolean(data.isPublic),
    createdAtMs: toMillis(data.createdAt),
    updatedAtMs: toMillis(data.updatedAt),
  };
}

export function mapBusinessDoc(id: string, data: DocumentData): BusinessListing {
  const reviewCount = typeof data.reviewCount === 'number' ? data.reviewCount : 0;
  const ratingSum = typeof data.ratingSum === 'number' ? data.ratingSum : 0;
  const averageRating =
    typeof data.averageRating === 'number'
      ? data.averageRating
      : reviewCount > 0
      ? Number((ratingSum / reviewCount).toFixed(2))
      : 0;

  const status: BusinessStatus = data.status === 'published' ? 'published' : 'draft';
  const listingMode: BusinessListingMode =
    data.listingMode === 'standalone' || !data.profileId ? 'standalone' : 'profile';
  const listingTier: BusinessListingTier =
    data.listingTier === 'paid' || data.listingTier === 'featured'
      ? data.listingTier
      : 'free';

  return {
    id,
    ownerUid: String(data.ownerUid || ''),
    ownerName:
      listingMode === 'standalone'
        ? 'Independent Listing'
        : String(data.ownerName || 'Business Owner'),
    profileId: listingMode === 'standalone' ? '' : String(data.profileId || data.ownerUid || ''),
    listingMode,
    name: String(data.name || ''),
    nameLower: String(data.nameLower || String(data.name || '').toLowerCase()),
    category: sanitizeBusinessCategory(String(data.category || 'Other Service')),
    services: sanitizeBusinessServices(
      Array.isArray(data.services)
        ? data.services.filter((s): s is string => typeof s === 'string')
        : []
    ),
    description: String(data.description || ''),
    address: String(data.address || ''),
    city: String(data.city || ''),
    lat: typeof data.lat === 'number' ? data.lat : 0,
    lng: typeof data.lng === 'number' ? data.lng : 0,
    phone: String(data.phone || ''),
    email: String(data.email || ''),
    website: String(data.website || ''),
    additionalWebsites: Array.isArray(data.additionalWebsites)
      ? data.additionalWebsites.filter((w): w is string => typeof w === 'string')
      : [],
    whatsappAddress: String(data.whatsappAddress || ''),
    hasOwnerContact: Boolean(data.hasOwnerContact),
    hours: String(data.hours || ''),
    photos: Array.isArray(data.photos)
      ? data.photos.filter((p): p is string => typeof p === 'string')
      : [],
    videos: Array.isArray(data.videos)
      ? data.videos.filter((v): v is string => typeof v === 'string')
      : [],
    status,
    listingTier,
    isPaid: Boolean(data.isPaid),
    isPromoted: Boolean(data.isPromoted),
    reviewCount,
    ratingSum,
    averageRating,
    createdAtMs: toMillis(data.createdAt),
    updatedAtMs: toMillis(data.updatedAt),
  };
}

export function mapBusinessOwnerContactDoc(
  id: string,
  data: DocumentData
): BusinessOwnerContact {
  return {
    businessId: String(data.businessId || id),
    ownerUid: String(data.ownerUid || ''),
    ownerName: String(data.ownerName || ''),
    ownerEmail: String(data.ownerEmail || ''),
    ownerPhone: String(data.ownerPhone || ''),
    ownerSocialUrl: String(data.ownerSocialUrl || ''),
    createdAtMs: toMillis(data.createdAt),
    updatedAtMs: toMillis(data.updatedAt),
  };
}

export function mapReviewDoc(id: string, data: DocumentData): ItemReview {
  const targetType: ReviewTargetType = data.targetType === 'business' ? 'business' : 'item';
  const targetId = String(data.targetId || data.itemId || '');
  return {
    id,
    targetType,
    targetId,
    itemId: String(data.itemId || targetId),
    itemName: String(data.itemName || ''),
    itemCategory: String(data.itemCategory || 'Other'),
    userId: String(data.userId || ''),
    reviewerName: String(data.reviewerName || 'Community Reviewer'),
    rating: typeof data.rating === 'number' ? data.rating : 7,
    text: String(data.text || ''),
    isPublic: Boolean(data.isPublic),
    createdAtMs: toMillis(data.createdAt),
    updatedAtMs: toMillis(data.updatedAt),
  };
}

export async function createCommunityItem(params: {
  user: User;
  name: string;
  category: ItemCategory;
  subCategory?: string;
  brand?: string;
  country?: string;
  description?: string;
  imageUrl?: string;
  isSponsored?: boolean;
  allowedCategories?: readonly string[];
  subCategoriesMap?: Record<string, readonly string[]>;
  allowedBrands?: readonly string[];
}): Promise<{ status: 'created'; itemId: string } | { status: 'existing'; item: ReviewItem }> {
  const trimmedName = params.name.trim().slice(0, VALIDATION_LIMITS.ITEM_NAME_MAX);
  if (trimmedName.length < VALIDATION_LIMITS.ITEM_NAME_MIN) {
    throw new Error('Item name cannot be empty.');
  }

  const normalized = normalizeLookupName(trimmedName);

  // Duplicate protection against shared Firestore items before creating
  try {
    const publicSnap = await getDocs(
      query(collection(db, 'items'), where('isPublic', '==', true))
    );
    for (const docSnap of publicSnap.docs) {
      const mapped = mapItemDoc(docSnap.id, docSnap.data());
      if (normalizeLookupName(mapped.name) === normalized || mapped.nameLower === normalized) {
        return { status: 'existing', item: mapped };
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'items');
  }

  const trimmedDescription = (params.description || '')
    .trim()
    .slice(0, VALIDATION_LIMITS.ITEM_DESCRIPTION_MAX);
  if (countWords(trimmedDescription) > VALIDATION_LIMITS.ITEM_DESCRIPTION_MAX_WORDS) {
    throw new Error(
      `Description must be ${VALIDATION_LIMITS.ITEM_DESCRIPTION_MAX_WORDS} words or fewer.`
    );
  }
  const cleanImageUrl = sanitizeExternalUrl(params.imageUrl || '').slice(
    0,
    VALIDATION_LIMITS.MEDIA_URL_MAX
  );
  const category = sanitizeItemCategory(params.category, params.allowedCategories);
  const cleanSubCategory = sanitizeItemSubCategory(
    category,
    params.subCategory,
    params.subCategoriesMap
  );
  const cleanBrand =
    category === 'Person'
      ? ''
      : sanitizeItemBrand(params.brand, params.allowedBrands);
  const cleanCountry = sanitizeItemCountry(category, params.country);
  if (category === 'Person' && cleanCountry.length < VALIDATION_LIMITS.COUNTRY_MIN) {
    throw new Error('Please select a country for this person.');
  }
  const itemId = buildSafeTargetId(trimmedName, 'item');
  const path = `items/${itemId}`;

  try {
    await setDoc(doc(db, 'items', itemId), {
      name: trimmedName,
      nameLower: normalized,
      category,
      subCategory: cleanSubCategory,
      brand: cleanBrand,
      country: cleanCountry,
      description: trimmedDescription,
      imageUrl: cleanImageUrl,
      isSponsored: Boolean(params.isSponsored),
      createdByUid: params.user.uid,
      createdByName: normalizeDisplayName(params.user),
      reviewCount: 0,
      ratingSum: 0,
      averageRating: 0,
      isPublic: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { status: 'created', itemId };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function resolveItemCategory(
  input?: string,
  fallback: ItemCategory = 'Product',
  allowedCategories: readonly string[] = ITEM_CATEGORIES
): ItemCategory {
  const raw = (input || '').trim().slice(0, VALIDATION_LIMITS.CATEGORY_MAX);
  if (!raw) return fallback;
  const lower = raw.toLowerCase();
  const exact = allowedCategories.find((cat) => cat.toLowerCase() === lower);
  if (exact) return exact;
  if (
    lower === 'products' ||
    lower === 'gadget' ||
    lower === 'gadgets' ||
    lower === 'electronics' ||
    lower === 'mobile' ||
    lower === 'laptop' ||
    lower === 'home' ||
    lower === 'kitchen'
  ) {
    return allowedCategories.includes('Product') ? 'Product' : fallback;
  }
  if (lower === 'app' || lower === 'apps' || lower === 'tech' || lower === 'software') {
    return allowedCategories.includes('Tech & App') ? 'Tech & App' : fallback;
  }
  if (lower === 'movie' || lower === 'movies' || lower === 'show' || lower === 'series') {
    return allowedCategories.includes('Movie & Show') ? 'Movie & Show' : fallback;
  }
  if (lower === 'food' || lower === 'drink' || lower === 'beverage') {
    return allowedCategories.includes('Food & Drink') ? 'Food & Drink' : fallback;
  }
  if (lower === 'books' && allowedCategories.includes('Book')) return 'Book';
  if (lower === 'places' && allowedCategories.includes('Place')) return 'Place';
  if (lower === 'people' && allowedCategories.includes('Person')) return 'Person';
  if ((lower === 'concepts' || lower === 'idea') && allowedCategories.includes('Concept')) {
    return 'Concept';
  }
  return fallback;
}

export function resolveItemSubCategory(
  category: ItemCategory,
  input?: string,
  fallback = '',
  subCategoriesMap: Record<string, readonly string[]> = ITEM_SUBCATEGORIES
): string {
  const raw = (input || '').trim().slice(0, VALIDATION_LIMITS.SUBCATEGORY_MAX);
  if (!raw) return fallback;
  const allowed = subCategoriesMap[category] || [];
  const lower = raw.toLowerCase();
  const exact = allowed.find((sub) => sub.toLowerCase() === lower);
  if (exact) return exact;

  if (category === 'Product') {
    if (
      lower.includes('mobile') ||
      lower.includes('phone') ||
      lower.includes('tablet') ||
      lower.includes('tab')
    ) {
      return 'Mobile & Tab';
    }
    if (lower.includes('laptop') || lower.includes('notebook') || lower.includes('macbook')) {
      return 'Laptop';
    }
    if (
      lower.includes('computer') ||
      lower.includes('pc') ||
      lower.includes('monitor') ||
      lower.includes('keyboard') ||
      lower.includes('mouse')
    ) {
      return 'Computer Equipment';
    }
    if (lower.includes('kitchen') || lower.includes('cook')) {
      return 'Kitchen Products';
    }
    if (lower.includes('appliance')) {
      return 'Home Appliances';
    }
    if (lower.includes('home') || lower.includes('furniture')) {
      return 'Home Products';
    }
    if (
      lower.includes('audio') ||
      lower.includes('headphone') ||
      lower.includes('earbud') ||
      lower.includes('watch') ||
      lower.includes('wearable')
    ) {
      return 'Audio & Wearables';
    }
    if (lower.includes('camera') || lower.includes('photo')) {
      return 'Camera & Photo';
    }
    if (lower.includes('gaming') || lower.includes('console')) {
      return 'Gaming & Console';
    }
    if (lower.includes('fashion') || lower.includes('cloth') || lower.includes('shoe')) {
      return 'Fashion & Accessories';
    }
    if (lower.includes('beauty') || lower.includes('skin') || lower.includes('care')) {
      return 'Beauty & Personal Care';
    }
    if (lower.includes('sport') || lower.includes('fitness')) {
      return 'Sports & Fitness';
    }
    if (lower.includes('tool') || lower.includes('hardware')) {
      return 'Tools & Hardware';
    }
  }

  if (category === 'Person') {
    const matchedGroup = PERSON_SUBCATEGORY_GROUPS.find(
      (g) => g.label.toLowerCase() === lower
    );
    if (matchedGroup) {
      const firstAllowed = matchedGroup.items.find((item) =>
        allowed.some((a) => a.toLowerCase() === item.toLowerCase())
      );
      if (firstAllowed) return firstAllowed;
    }
    const partialMatch = allowed.find(
      (sub) => sub.toLowerCase().includes(lower) || lower.includes(sub.toLowerCase())
    );
    if (partialMatch) return partialMatch;
  }

  return '';
}

export interface ParsedJsonItemRow {
  index: number;
  name: string;
  nameLower: string;
  category: ItemCategory;
  subCategory: string;
  brand: string;
  country: string;
  description: string;
  imageUrl: string;
  wordCount: number;
  error: string | null;
}

export interface BulkJsonParseResult {
  rows: ParsedJsonItemRow[];
  parseError: string | null;
}

export const MAX_JSON_ITEMS_PER_IMPORT = 100;

export function parseBulkItemsJson(
  rawJson: string,
  defaults?: {
    category?: ItemCategory;
    subCategory?: string;
    brand?: string;
    country?: string;
    allowedCategories?: readonly string[];
    subCategoriesMap?: Record<string, readonly string[]>;
    allowedBrands?: readonly string[];
  }
): BulkJsonParseResult {
  const trimmed = rawJson.trim();
  if (!trimmed) {
    return { rows: [], parseError: null };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch (err) {
    return {
      rows: [],
      parseError:
        err instanceof Error
          ? `Invalid JSON syntax: ${err.message}`
          : 'Invalid JSON syntax. Please check commas, quotes, and brackets.',
    };
  }

  let rawList: unknown[];
  if (Array.isArray(parsed)) {
    rawList = parsed;
  } else if (parsed && typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>;
    if (Array.isArray(obj.items)) {
      rawList = obj.items;
    } else if (Array.isArray(obj.products)) {
      rawList = obj.products;
    } else if (Array.isArray(obj.data)) {
      rawList = obj.data;
    } else {
      rawList = [obj];
    }
  } else {
    return {
      rows: [],
      parseError:
        'JSON must be an item object {...}, an array of items [...], or { "items": [...] }.',
    };
  }

  if (rawList.length === 0) {
    return { rows: [], parseError: 'The JSON array is empty.' };
  }

  if (rawList.length > MAX_JSON_ITEMS_PER_IMPORT) {
    return {
      rows: [],
      parseError: `Please import up to ${MAX_JSON_ITEMS_PER_IMPORT} items per batch (found ${rawList.length}).`,
    };
  }

  const defaultCat = defaults?.category || 'Product';
  const defaultSub = defaults?.subCategory || '';
  const defaultBrand = sanitizeItemBrand(defaults?.brand, defaults?.allowedBrands);

  const rows: ParsedJsonItemRow[] = rawList.map((entry, idx) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      return {
        index: idx + 1,
        name: '',
        nameLower: '',
        category: defaultCat,
        subCategory: '',
        brand: '',
        country: '',
        description: '',
        imageUrl: '',
        wordCount: 0,
        error: 'Each item entry must be a JSON object.',
      };
    }

    const record = entry as Record<string, unknown>;
    const rawName =
      typeof record.name === 'string'
        ? record.name
        : typeof record.title === 'string'
        ? record.title
        : typeof record.itemName === 'string'
        ? record.itemName
        : '';

    const cleanName = rawName.trim().slice(0, VALIDATION_LIMITS.ITEM_NAME_MAX);
    const nameLower = normalizeLookupName(cleanName);

    const allowedCats = defaults?.allowedCategories || ITEM_CATEGORIES;
    const subMap = defaults?.subCategoriesMap || ITEM_SUBCATEGORIES;

    const rawCategory =
      typeof record.category === 'string' ? record.category : undefined;
    const category = resolveItemCategory(rawCategory, defaultCat, allowedCats);

    const rawSubCategory =
      typeof record.subCategory === 'string'
        ? record.subCategory
        : typeof record.subcategory === 'string'
        ? record.subcategory
        : typeof record.sub_category === 'string'
        ? record.sub_category
        : undefined;

    const subCategory = resolveItemSubCategory(
      category,
      rawSubCategory,
      category === defaultCat ? sanitizeItemSubCategory(category, defaultSub, subMap) : '',
      subMap
    );

    const rawBrand =
      typeof record.brand === 'string'
        ? record.brand
        : typeof record.manufacturer === 'string'
        ? record.manufacturer
        : typeof record.make === 'string'
        ? record.make
        : '';
    const trimmedJsonBrand = rawBrand.trim().slice(0, VALIDATION_LIMITS.BRAND_MAX);
    const canonicalBrandMatch = trimmedJsonBrand
      ? (defaults?.allowedBrands || DEFAULT_BRANDS).find(
          (b) => b.toLowerCase() === trimmedJsonBrand.toLowerCase()
        )
      : undefined;
    const brand =
      category === 'Person'
        ? ''
        : canonicalBrandMatch || trimmedJsonBrand || defaultBrand;

    const rawCountry =
      typeof record.country === 'string'
        ? record.country
        : typeof record.nationality === 'string'
        ? record.nationality
        : typeof record.origin === 'string'
        ? record.origin
        : '';
    const defaultCountry =
      category === 'Person' ? sanitizeItemCountry('Person', defaults?.country) : '';
    const country = sanitizeItemCountry(
      category,
      rawCountry || (category === defaultCat ? defaultCountry : '')
    );

    const rawDescription =
      typeof record.description === 'string'
        ? record.description
        : typeof record.desc === 'string'
        ? record.desc
        : typeof record.overview === 'string'
        ? record.overview
        : '';
    const description = rawDescription
      .trim()
      .slice(0, VALIDATION_LIMITS.ITEM_DESCRIPTION_MAX);
    const wordCount = countWords(description);

    const rawImage =
      typeof record.imageUrl === 'string'
        ? record.imageUrl
        : typeof record.image === 'string'
        ? record.image
        : typeof record.img === 'string'
        ? record.img
        : '';
    const imageUrl = sanitizeExternalUrl(rawImage).slice(
      0,
      VALIDATION_LIMITS.MEDIA_URL_MAX
    );

    let error: string | null = null;
    if (!cleanName || cleanName.length < VALIDATION_LIMITS.ITEM_NAME_MIN) {
      error = 'Missing "name" (or "title").';
    } else if (
      category === 'Person' &&
      country.length < VALIDATION_LIMITS.COUNTRY_MIN
    ) {
      error = 'Person entries require a "country" (e.g. "Bangladesh", "United States").';
    } else if (wordCount > VALIDATION_LIMITS.ITEM_DESCRIPTION_MAX_WORDS) {
      error = `Description exceeds ${VALIDATION_LIMITS.ITEM_DESCRIPTION_MAX_WORDS} words (${wordCount}).`;
    }

    return {
      index: idx + 1,
      name: cleanName,
      nameLower,
      category,
      subCategory,
      brand,
      country,
      description,
      imageUrl,
      wordCount,
      error,
    };
  });

  return { rows, parseError: null };
}

export interface BulkImportRowResult {
  index: number;
  name: string;
  status: 'created' | 'duplicate' | 'invalid';
  itemId?: string;
  reason?: string;
}

export interface BulkImportSummary {
  createdCount: number;
  duplicateCount: number;
  invalidCount: number;
  createdIds: string[];
  results: BulkImportRowResult[];
}

export async function bulkCreateCommunityItems(params: {
  user: User;
  rows: ParsedJsonItemRow[];
  allowedCategories?: readonly string[];
  subCategoriesMap?: Record<string, readonly string[]>;
}): Promise<BulkImportSummary> {
  const isVerifiedAdmin = Boolean(
    params.user.emailVerified &&
      params.user.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase()
  );
  if (!isVerifiedAdmin) {
    throw new Error('Only the site admin can run bulk JSON imports.');
  }
  if (params.rows.length === 0) {
    throw new Error('No JSON items to import.');
  }
  if (params.rows.length > MAX_JSON_ITEMS_PER_IMPORT) {
    throw new Error(`Maximum ${MAX_JSON_ITEMS_PER_IMPORT} items can be imported at once.`);
  }

  const knownNames = new Set<string>();
  try {
    const publicSnap = await getDocs(
      query(collection(db, 'items'), where('isPublic', '==', true))
    );
    for (const docSnap of publicSnap.docs) {
      const data = docSnap.data();
      const lower = normalizeLookupName(String(data.nameLower || data.name || ''));
      if (lower) knownNames.add(lower);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'items');
  }

  const results: BulkImportRowResult[] = [];
  const toCreate: { row: ParsedJsonItemRow; itemId: string }[] = [];
  const usedIds = new Set<string>();

  for (const row of params.rows) {
    if (row.error || !row.name || !row.nameLower) {
      results.push({
        index: row.index,
        name: row.name || `Item #${row.index}`,
        status: 'invalid',
        reason: row.error || 'Invalid item payload.',
      });
      continue;
    }

    if (knownNames.has(row.nameLower)) {
      results.push({
        index: row.index,
        name: row.name,
        status: 'duplicate',
        reason: 'Already exists in Evereview or duplicated in JSON.',
      });
      continue;
    }

    knownNames.add(row.nameLower);

    let itemId = buildSafeTargetId(row.name, 'item');
    while (usedIds.has(itemId)) {
      itemId = buildSafeTargetId(row.name, 'item');
    }
    usedIds.add(itemId);

    toCreate.push({ row, itemId });
    results.push({
      index: row.index,
      name: row.name,
      status: 'created',
      itemId,
    });
  }

  const creatorName = normalizeDisplayName(params.user);
  const CHUNK_SIZE = 40;

  for (let i = 0; i < toCreate.length; i += CHUNK_SIZE) {
    const chunk = toCreate.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const { row, itemId } of chunk) {
      const cleanCat = sanitizeItemCategory(row.category, params.allowedCategories);
      const cleanSub = sanitizeItemSubCategory(
        cleanCat,
        row.subCategory,
        params.subCategoriesMap
      );
      const cleanCountry = sanitizeItemCountry(cleanCat, row.country);
      batch.set(doc(db, 'items', itemId), {
        name: row.name,
        nameLower: row.nameLower,
        category: cleanCat,
        subCategory: cleanSub,
        brand: cleanCat === 'Person' ? '' : sanitizeItemBrand(row.brand),
        country: cleanCountry,
        description: row.description,
        imageUrl: row.imageUrl,
        isSponsored: false,
        createdByUid: params.user.uid,
        createdByName: creatorName,
        reviewCount: 0,
        ratingSum: 0,
        averageRating: 0,
        isPublic: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'items');
    }
  }

  return {
    createdCount: toCreate.length,
    duplicateCount: results.filter((r) => r.status === 'duplicate').length,
    invalidCount: results.filter((r) => r.status === 'invalid').length,
    createdIds: toCreate.map((entry) => entry.itemId),
    results,
  };
}

export async function updateItemDetails(params: {
  itemId: string;
  category: ItemCategory;
  subCategory?: string;
  brand?: string;
  country?: string;
  description: string;
  imageUrl?: string;
  allowedCategories?: readonly string[];
  subCategoriesMap?: Record<string, readonly string[]>;
  allowedBrands?: readonly string[];
}): Promise<void> {
  const path = `items/${params.itemId}`;
  const trimmedDescription = params.description
    .trim()
    .slice(0, VALIDATION_LIMITS.ITEM_DESCRIPTION_MAX);
  if (countWords(trimmedDescription) > VALIDATION_LIMITS.ITEM_DESCRIPTION_MAX_WORDS) {
    throw new Error(
      `Description must be ${VALIDATION_LIMITS.ITEM_DESCRIPTION_MAX_WORDS} words or fewer.`
    );
  }
  const cleanImageUrl = sanitizeExternalUrl(params.imageUrl || '').slice(
    0,
    VALIDATION_LIMITS.MEDIA_URL_MAX
  );
  const cleanCategory = sanitizeItemCategory(params.category, params.allowedCategories);
  const cleanSubCategory = sanitizeItemSubCategory(
    cleanCategory,
    params.subCategory,
    params.subCategoriesMap
  );
  const cleanBrand =
    cleanCategory === 'Person'
      ? ''
      : sanitizeItemBrand(params.brand, params.allowedBrands);
  const cleanCountry = sanitizeItemCountry(cleanCategory, params.country);
  if (cleanCategory === 'Person' && cleanCountry.length < VALIDATION_LIMITS.COUNTRY_MIN) {
    throw new Error('Please select a country for this person.');
  }

  try {
    await updateDoc(doc(db, 'items', params.itemId), {
      category: cleanCategory,
      subCategory: cleanSubCategory,
      brand: cleanBrand,
      country: cleanCountry,
      description: trimmedDescription,
      imageUrl: cleanImageUrl,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminDeleteUnreviewedItem(itemId: string): Promise<void> {
  const path = `items/${itemId}`;
  try {
    await deleteDoc(doc(db, 'items', itemId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function adminSetItemSponsored(params: {
  itemId: string;
  isSponsored: boolean;
}): Promise<void> {
  const path = `items/${params.itemId}`;
  try {
    await updateDoc(doc(db, 'items', params.itemId), {
      isSponsored: Boolean(params.isSponsored),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function upsertBusinessProfile(params: {
  user: User;
  displayName: string;
  bio: string;
  businessEmail: string;
  phone: string;
  website: string;
  existsAlready: boolean;
}): Promise<void> {
  const profileId = params.user.uid;
  const path = `businessProfiles/${profileId}`;
  const cleanName =
    params.displayName.trim().slice(0, VALIDATION_LIMITS.DISPLAY_NAME_MAX) ||
    normalizeDisplayName(params.user);
  const cleanBio = params.bio.trim().slice(0, VALIDATION_LIMITS.PROFILE_BIO_MAX);
  const cleanEmail = params.businessEmail
    .trim()
    .slice(0, VALIDATION_LIMITS.BUSINESS_EMAIL_MAX);
  const cleanPhone = params.phone.trim().slice(0, VALIDATION_LIMITS.BUSINESS_PHONE_MAX);
  const cleanWebsite = sanitizeExternalUrl(params.website).slice(
    0,
    VALIDATION_LIMITS.BUSINESS_WEBSITE_MAX
  );

  try {
    if (params.existsAlready) {
      await updateDoc(doc(db, 'businessProfiles', profileId), {
        displayName: cleanName,
        bio: cleanBio,
        businessEmail: cleanEmail,
        phone: cleanPhone,
        website: cleanWebsite,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'businessProfiles', profileId), {
        ownerUid: params.user.uid,
        displayName: cleanName,
        bio: cleanBio,
        businessEmail: cleanEmail,
        phone: cleanPhone,
        website: cleanWebsite,
        isPublic: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(
      error,
      params.existsAlready ? OperationType.UPDATE : OperationType.CREATE,
      path
    );
  }
}

function sanitizeMediaArray(urls: string[], maxCount: number): string[] {
  const clean: string[] = [];
  for (const url of urls) {
    const safe = sanitizeExternalUrl(url).slice(0, VALIDATION_LIMITS.MEDIA_URL_MAX);
    if (safe && !clean.includes(safe)) {
      clean.push(safe);
    }
    if (clean.length >= maxCount) break;
  }
  return clean;
}

function sanitizeAdditionalWebsites(entries: string[]): string[] {
  const clean: string[] = [];
  for (const raw of entries) {
    const parsed = parsePlatformWebsiteEntry(raw);
    if (!parsed) continue;
    const encoded = `${parsed.platform.slice(0, 28)}::${parsed.url}`.slice(
      0,
      VALIDATION_LIMITS.BUSINESS_EXTRA_WEBSITE_MAX
    );
    if (!clean.includes(encoded)) {
      clean.push(encoded);
    }
    if (clean.length >= VALIDATION_LIMITS.BUSINESS_MAX_EXTRA_WEBSITES) break;
  }
  return clean;
}

export interface OwnerContactInput {
  ownerName: string;
  ownerEmail: string;
  ownerPhone: string;
  ownerSocialUrl: string;
}

function cleanOwnerContactInput(input?: OwnerContactInput) {
  const ownerName = (input?.ownerName || '')
    .trim()
    .slice(0, VALIDATION_LIMITS.DISPLAY_NAME_MAX);
  const ownerEmail = (input?.ownerEmail || '')
    .trim()
    .slice(0, VALIDATION_LIMITS.BUSINESS_EMAIL_MAX);
  const ownerPhone = (input?.ownerPhone || '')
    .trim()
    .slice(0, VALIDATION_LIMITS.BUSINESS_PHONE_MAX);
  const ownerSocialUrl = sanitizeExternalUrl(input?.ownerSocialUrl || '').slice(
    0,
    VALIDATION_LIMITS.BUSINESS_SOCIAL_MAX
  );
  const hasAny = Boolean(ownerName || ownerEmail || ownerPhone || ownerSocialUrl);
  return { ownerName, ownerEmail, ownerPhone, ownerSocialUrl, hasAny };
}

async function syncBusinessOwnerContact(params: {
  businessId: string;
  ownerUid: string;
  contact: ReturnType<typeof cleanOwnerContactInput>;
}): Promise<void> {
  const contactRef = doc(db, 'businessOwnerContacts', params.businessId);
  const path = `businessOwnerContacts/${params.businessId}`;

  if (!params.contact.hasAny) {
    try {
      const existing = await getDoc(contactRef);
      if (existing.exists()) {
        await deleteDoc(contactRef);
      }
    } catch {
      // Ignore if contact document did not exist
    }
    return;
  }

  try {
    const existing = await getDoc(contactRef);
    if (existing.exists()) {
      await updateDoc(contactRef, {
        ownerName: params.contact.ownerName,
        ownerEmail: params.contact.ownerEmail,
        ownerPhone: params.contact.ownerPhone,
        ownerSocialUrl: params.contact.ownerSocialUrl,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(contactRef, {
        businessId: params.businessId,
        ownerUid: params.ownerUid,
        ownerName: params.contact.ownerName,
        ownerEmail: params.contact.ownerEmail,
        ownerPhone: params.contact.ownerPhone,
        ownerSocialUrl: params.contact.ownerSocialUrl,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export type BusinessDuplicateReason = 'email' | 'phone' | 'whatsapp';

export interface BusinessDuplicateMatch {
  business: BusinessListing;
  matchedFields: BusinessDuplicateReason[];
  matchedValues: string[];
}

export class BusinessDuplicateError extends Error {
  matches: BusinessDuplicateMatch[];

  constructor(matches: BusinessDuplicateMatch[]) {
    const primary = matches[0];
    const reasonLabel = primary
      ? primary.matchedFields
          .map((f) =>
            f === 'email'
              ? 'email'
              : f === 'whatsapp'
              ? 'WhatsApp number'
              : 'phone number'
          )
          .join(' & ')
      : 'contact details';
    super(
      primary
        ? `A business page with this ${reasonLabel} already exists: "${primary.business.name}".`
        : 'A business page with these contact details already exists.'
    );
    this.name = 'BusinessDuplicateError';
    this.matches = matches;
  }
}

export function normalizeBusinessEmail(raw?: string): string {
  const clean = (raw || '').trim().toLowerCase();
  if (!clean || !clean.includes('@') || clean.length < 5) return '';
  return clean;
}

export function extractPhoneDigits(raw?: string): string {
  const input = (raw || '').trim();
  if (!input) return '';

  let source = input;
  const waMeMatch = input.match(/wa\.me\/(\+?\d[\d\s-]{5,})/i);
  if (waMeMatch?.[1]) {
    source = waMeMatch[1];
  } else {
    const queryPhoneMatch = input.match(/[?&]phone=(\+?\d[\d\s-]{5,})/i);
    if (queryPhoneMatch?.[1]) {
      source = queryPhoneMatch[1];
    }
  }

  let digits = source.replace(/\D+/g, '');
  if (digits.startsWith('00') && digits.length > 9) {
    digits = digits.slice(2);
  }
  return digits.length >= 7 ? digits : '';
}

export function doPhoneNumbersMatch(aRaw?: string, bRaw?: string): boolean {
  const a = extractPhoneDigits(aRaw);
  const b = extractPhoneDigits(bRaw);
  if (!a || !b) return false;
  if (a === b) return true;
  if (a.length >= 10 && b.length >= 10) {
    return a.slice(-10) === b.slice(-10);
  }
  const aNoZero = a.replace(/^0+/, '');
  const bNoZero = b.replace(/^0+/, '');
  return aNoZero.length >= 7 && aNoZero === bNoZero;
}

export function matchDuplicateBusinessesFromList(params: {
  candidates: readonly BusinessListing[];
  email?: string;
  phone?: string;
  whatsappAddress?: string;
  excludeBusinessId?: string;
}): BusinessDuplicateMatch[] {
  const targetEmail = normalizeBusinessEmail(params.email);
  const hasPhone = Boolean(extractPhoneDigits(params.phone));
  const hasWhatsapp = Boolean(extractPhoneDigits(params.whatsappAddress));

  if (!targetEmail && !hasPhone && !hasWhatsapp) {
    return [];
  }

  const matches: BusinessDuplicateMatch[] = [];
  for (const biz of params.candidates) {
    if (params.excludeBusinessId && biz.id === params.excludeBusinessId) {
      continue;
    }

    const matchedFields: BusinessDuplicateReason[] = [];
    const matchedValues: string[] = [];

    if (targetEmail) {
      const existingEmail = normalizeBusinessEmail(biz.email);
      if (existingEmail && existingEmail === targetEmail) {
        matchedFields.push('email');
        matchedValues.push(biz.email.trim());
      }
    }

    if (hasPhone) {
      if (doPhoneNumbersMatch(params.phone, biz.phone)) {
        matchedFields.push('phone');
        if (biz.phone.trim()) matchedValues.push(biz.phone.trim());
      } else if (doPhoneNumbersMatch(params.phone, biz.whatsappAddress)) {
        matchedFields.push('phone');
        if (biz.whatsappAddress.trim()) matchedValues.push(biz.whatsappAddress.trim());
      }
    }

    if (hasWhatsapp) {
      if (doPhoneNumbersMatch(params.whatsappAddress, biz.whatsappAddress)) {
        matchedFields.push('whatsapp');
        if (biz.whatsappAddress.trim() && !matchedValues.includes(biz.whatsappAddress.trim())) {
          matchedValues.push(biz.whatsappAddress.trim());
        }
      } else if (doPhoneNumbersMatch(params.whatsappAddress, biz.phone)) {
        matchedFields.push('whatsapp');
        if (biz.phone.trim() && !matchedValues.includes(biz.phone.trim())) {
          matchedValues.push(biz.phone.trim());
        }
      }
    }

    if (matchedFields.length > 0) {
      matches.push({ business: biz, matchedFields, matchedValues });
    }
  }

  matches.sort((a, b) => {
    if (b.matchedFields.length !== a.matchedFields.length) {
      return b.matchedFields.length - a.matchedFields.length;
    }
    if (a.business.status !== b.business.status) {
      return a.business.status === 'published' ? -1 : 1;
    }
    return b.business.updatedAtMs - a.business.updatedAtMs;
  });

  return matches;
}

export async function findDuplicateBusinesses(params: {
  ownerUid?: string;
  email?: string;
  phone?: string;
  whatsappAddress?: string;
  excludeBusinessId?: string;
  knownBusinesses?: readonly BusinessListing[];
}): Promise<BusinessDuplicateMatch[]> {
  const targetEmail = normalizeBusinessEmail(params.email);
  const targetPhoneDigits = extractPhoneDigits(params.phone);
  const targetWhatsappDigits = extractPhoneDigits(params.whatsappAddress);

  if (!targetEmail && !targetPhoneDigits && !targetWhatsappDigits) {
    return [];
  }

  const candidateMap = new Map<string, BusinessListing>();
  if (params.knownBusinesses) {
    for (const biz of params.knownBusinesses) {
      candidateMap.set(biz.id, biz);
    }
  }

  const fetchPromises: Promise<void>[] = [
    getDocs(
      query(
        collection(db, 'businesses'),
        where('status', '==', 'published'),
        limit(500)
      )
    ).then((snap) => {
      for (const d of snap.docs) {
        candidateMap.set(d.id, mapBusinessDoc(d.id, d.data()));
      }
    }),
  ];

  if (params.ownerUid) {
    fetchPromises.push(
      getDocs(
        query(
          collection(db, 'businesses'),
          where('ownerUid', '==', params.ownerUid),
          limit(200)
        )
      ).then((snap) => {
        for (const d of snap.docs) {
          candidateMap.set(d.id, mapBusinessDoc(d.id, d.data()));
        }
      })
    );
  }

  try {
    await Promise.all(fetchPromises);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'businesses');
  }

  return matchDuplicateBusinessesFromList({
    candidates: Array.from(candidateMap.values()),
    email: params.email,
    phone: params.phone,
    whatsappAddress: params.whatsappAddress,
    excludeBusinessId: params.excludeBusinessId,
  });
}

export async function createBusinessListing(params: {
  user: User;
  ownerDisplayName?: string;
  listingMode: BusinessListingMode;
  name: string;
  category: BusinessCategory;
  allowedBusinessCategories?: readonly string[];
  services?: string[];
  description: string;
  address: string;
  city: string;
  lat: number;
  lng: number;
  phone: string;
  email: string;
  website: string;
  additionalWebsites?: string[];
  whatsappAddress?: string;
  ownerContact?: OwnerContactInput;
  hours: string;
  photos: string[];
  videos: string[];
  status: BusinessStatus;
  skipDuplicateCheck?: boolean;
}): Promise<string> {
  const trimmedName = params.name.trim().slice(0, VALIDATION_LIMITS.ITEM_NAME_MAX);
  if (!trimmedName) throw new Error('Business name is required.');
  const trimmedAddress = params.address.trim().slice(0, VALIDATION_LIMITS.BUSINESS_ADDRESS_MAX);
  if (!trimmedAddress) throw new Error('Business address is required.');

  if (!params.skipDuplicateCheck) {
    const duplicates = await findDuplicateBusinesses({
      ownerUid: params.user.uid,
      email: params.email,
      phone: params.phone,
      whatsappAddress: params.whatsappAddress,
    });
    if (duplicates.length > 0) {
      throw new BusinessDuplicateError(duplicates);
    }
  }

  const businessId = buildSafeTargetId(trimmedName, 'biz');
  const path = `businesses/${businessId}`;

  const safeLat = Math.max(-90, Math.min(90, Number(params.lat) || 0));
  const safeLng = Math.max(-180, Math.min(180, Number(params.lng) || 0));
  const isStandalone = params.listingMode === 'standalone';
  const resolvedOwnerName = isStandalone
    ? 'Independent Listing'
    : (params.ownerDisplayName || normalizeDisplayName(params.user)).slice(
        0,
        VALIDATION_LIMITS.DISPLAY_NAME_MAX
      );
  const cleanedContact = cleanOwnerContactInput(params.ownerContact);

  try {
    await setDoc(doc(db, 'businesses', businessId), {
      ownerUid: params.user.uid,
      ownerName: resolvedOwnerName,
      profileId: isStandalone ? '' : params.user.uid,
      listingMode: isStandalone ? 'standalone' : 'profile',
      name: trimmedName,
      nameLower: normalizeLookupName(trimmedName),
      category: sanitizeBusinessCategory(
        params.category,
        params.allowedBusinessCategories
      ),
      services: sanitizeBusinessServices(params.services),
      description: params.description
        .trim()
        .slice(0, VALIDATION_LIMITS.BUSINESS_DESCRIPTION_MAX),
      address: trimmedAddress,
      city: params.city.trim().slice(0, VALIDATION_LIMITS.BUSINESS_CITY_MAX),
      lat: safeLat,
      lng: safeLng,
      phone: params.phone.trim().slice(0, VALIDATION_LIMITS.BUSINESS_PHONE_MAX),
      email: params.email.trim().slice(0, VALIDATION_LIMITS.BUSINESS_EMAIL_MAX),
      website: sanitizeExternalUrl(params.website).slice(
        0,
        VALIDATION_LIMITS.BUSINESS_WEBSITE_MAX
      ),
      additionalWebsites: sanitizeAdditionalWebsites(params.additionalWebsites || []),
      whatsappAddress: (params.whatsappAddress || '')
        .trim()
        .slice(0, VALIDATION_LIMITS.BUSINESS_WHATSAPP_MAX),
      hasOwnerContact: cleanedContact.hasAny,
      hours: params.hours.trim().slice(0, VALIDATION_LIMITS.BUSINESS_HOURS_MAX),
      photos: sanitizeMediaArray(params.photos, VALIDATION_LIMITS.BUSINESS_MAX_PHOTOS),
      videos: sanitizeMediaArray(params.videos, VALIDATION_LIMITS.BUSINESS_MAX_VIDEOS),
      status: params.status === 'published' ? 'published' : 'draft',
      listingTier: 'free',
      isPaid: false,
      isPromoted: false,
      reviewCount: 0,
      ratingSum: 0,
      averageRating: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }

  if (cleanedContact.hasAny) {
    await syncBusinessOwnerContact({
      businessId,
      ownerUid: params.user.uid,
      contact: cleanedContact,
    });
  }

  return businessId;
}

export async function updateBusinessListing(params: {
  businessId: string;
  user: User;
  ownerDisplayName?: string;
  listingMode: BusinessListingMode;
  name: string;
  category: BusinessCategory;
  allowedBusinessCategories?: readonly string[];
  services?: string[];
  description: string;
  address: string;
  city: string;
  lat: number;
  lng: number;
  phone: string;
  email: string;
  website: string;
  additionalWebsites?: string[];
  whatsappAddress?: string;
  ownerContact?: OwnerContactInput;
  hours: string;
  photos: string[];
  videos: string[];
  status: BusinessStatus;
  skipDuplicateCheck?: boolean;
}): Promise<void> {
  const path = `businesses/${params.businessId}`;
  const trimmedName = params.name.trim().slice(0, VALIDATION_LIMITS.ITEM_NAME_MAX);
  const trimmedAddress = params.address.trim().slice(0, VALIDATION_LIMITS.BUSINESS_ADDRESS_MAX);
  if (!trimmedName || !trimmedAddress) {
    throw new Error('Business name and address are required.');
  }

  if (!params.skipDuplicateCheck) {
    const duplicates = await findDuplicateBusinesses({
      ownerUid: params.user.uid,
      email: params.email,
      phone: params.phone,
      whatsappAddress: params.whatsappAddress,
      excludeBusinessId: params.businessId,
    });
    if (duplicates.length > 0) {
      throw new BusinessDuplicateError(duplicates);
    }
  }

  const safeLat = Math.max(-90, Math.min(90, Number(params.lat) || 0));
  const safeLng = Math.max(-180, Math.min(180, Number(params.lng) || 0));
  const isStandalone = params.listingMode === 'standalone';
  const resolvedOwnerName = isStandalone
    ? 'Independent Listing'
    : (params.ownerDisplayName || normalizeDisplayName(params.user)).slice(
        0,
        VALIDATION_LIMITS.DISPLAY_NAME_MAX
      );
  const cleanedContact = cleanOwnerContactInput(params.ownerContact);

  try {
    await updateDoc(doc(db, 'businesses', params.businessId), {
      ownerName: resolvedOwnerName,
      profileId: isStandalone ? '' : params.user.uid,
      listingMode: isStandalone ? 'standalone' : 'profile',
      name: trimmedName,
      nameLower: normalizeLookupName(trimmedName),
      category: sanitizeBusinessCategory(
        params.category,
        params.allowedBusinessCategories
      ),
      services: sanitizeBusinessServices(params.services),
      description: params.description
        .trim()
        .slice(0, VALIDATION_LIMITS.BUSINESS_DESCRIPTION_MAX),
      address: trimmedAddress,
      city: params.city.trim().slice(0, VALIDATION_LIMITS.BUSINESS_CITY_MAX),
      lat: safeLat,
      lng: safeLng,
      phone: params.phone.trim().slice(0, VALIDATION_LIMITS.BUSINESS_PHONE_MAX),
      email: params.email.trim().slice(0, VALIDATION_LIMITS.BUSINESS_EMAIL_MAX),
      website: sanitizeExternalUrl(params.website).slice(
        0,
        VALIDATION_LIMITS.BUSINESS_WEBSITE_MAX
      ),
      additionalWebsites: sanitizeAdditionalWebsites(params.additionalWebsites || []),
      whatsappAddress: (params.whatsappAddress || '')
        .trim()
        .slice(0, VALIDATION_LIMITS.BUSINESS_WHATSAPP_MAX),
      hasOwnerContact: cleanedContact.hasAny,
      hours: params.hours.trim().slice(0, VALIDATION_LIMITS.BUSINESS_HOURS_MAX),
      photos: sanitizeMediaArray(params.photos, VALIDATION_LIMITS.BUSINESS_MAX_PHOTOS),
      videos: sanitizeMediaArray(params.videos, VALIDATION_LIMITS.BUSINESS_MAX_VIDEOS),
      status: params.status === 'published' ? 'published' : 'draft',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }

  await syncBusinessOwnerContact({
    businessId: params.businessId,
    ownerUid: params.user.uid,
    contact: cleanedContact,
  });
}

export async function setBusinessPublishStatus(params: {
  businessId: string;
  status: BusinessStatus;
}): Promise<void> {
  const path = `businesses/${params.businessId}`;
  try {
    await updateDoc(doc(db, 'businesses', params.businessId), {
      status: params.status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function pinBusinessPrimaryPhoto(params: {
  businessId: string;
  currentPhotos: readonly string[];
  targetPhotoUrl: string;
}): Promise<string[]> {
  const cleanTarget = sanitizeExternalUrl(params.targetPhotoUrl).slice(
    0,
    VALIDATION_LIMITS.MEDIA_URL_MAX
  );
  if (!cleanTarget) {
    throw new Error('Invalid photo URL.');
  }
  const sanitizedExisting = sanitizeMediaArray(
    [...params.currentPhotos],
    VALIDATION_LIMITS.BUSINESS_MAX_PHOTOS
  );
  const nextPhotos = [
    cleanTarget,
    ...sanitizedExisting.filter((url) => url !== cleanTarget),
  ].slice(0, VALIDATION_LIMITS.BUSINESS_MAX_PHOTOS);

  const path = `businesses/${params.businessId}`;
  try {
    await updateDoc(doc(db, 'businesses', params.businessId), {
      photos: nextPhotos,
      updatedAt: serverTimestamp(),
    });
    return nextPhotos;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteBusinessPhoto(params: {
  businessId: string;
  currentPhotos: readonly string[];
  targetPhotoUrl: string;
}): Promise<string[]> {
  const cleanTarget = sanitizeExternalUrl(params.targetPhotoUrl).slice(
    0,
    VALIDATION_LIMITS.MEDIA_URL_MAX
  );
  const remainingRaw = params.currentPhotos.filter(
    (url) => url !== params.targetPhotoUrl && (!cleanTarget || url !== cleanTarget)
  );
  const nextPhotos = sanitizeMediaArray(
    remainingRaw,
    VALIDATION_LIMITS.BUSINESS_MAX_PHOTOS
  ).filter((url) => url !== params.targetPhotoUrl && (!cleanTarget || url !== cleanTarget));

  const path = `businesses/${params.businessId}`;
  try {
    await updateDoc(doc(db, 'businesses', params.businessId), {
      photos: nextPhotos,
      updatedAt: serverTimestamp(),
    });
    return nextPhotos;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteUnreviewedBusiness(businessId: string): Promise<void> {
  try {
    const contactRef = doc(db, 'businessOwnerContacts', businessId);
    const contactSnap = await getDoc(contactRef);
    if (contactSnap.exists()) {
      await deleteDoc(contactRef);
    }
  } catch {
    // Ignore if no owner contact doc exists
  }

  const path = `businesses/${businessId}`;
  try {
    await deleteDoc(doc(db, 'businesses', businessId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function submitOrUpdateReview(params: {
  user: User;
  targetType: ReviewTargetType;
  targetId: string;
  rating: number;
  text: string;
}): Promise<'created' | 'updated'> {
  const safeRating = Math.min(
    VALIDATION_LIMITS.RATING_MAX,
    Math.max(VALIDATION_LIMITS.RATING_MIN, Math.round(params.rating))
  );
  const safeText = params.text.trim().slice(0, VALIDATION_LIMITS.REVIEW_TEXT_MAX);
  const reviewerName = normalizeDisplayName(params.user);
  const reviewId = `${params.targetId}_${params.user.uid}`;
  const parentCollection = params.targetType === 'business' ? 'businesses' : 'items';
  const targetRef = doc(db, parentCollection, params.targetId);
  const reviewRef = doc(db, 'reviews', reviewId);

  try {
    const mode = await runTransaction(db, async (transaction) => {
      const targetSnap = await transaction.get(targetRef);
      if (!targetSnap.exists()) {
        throw new Error(
          params.targetType === 'business'
            ? 'This business no longer exists.'
            : 'This item no longer exists.'
        );
      }

      const targetData = targetSnap.data();
      if (params.targetType === 'business' && targetData.status !== 'published') {
        throw new Error('This business must be published before it can receive reviews.');
      }

      const currentCount = typeof targetData.reviewCount === 'number' ? targetData.reviewCount : 0;
      const currentSum = typeof targetData.ratingSum === 'number' ? targetData.ratingSum : 0;

      const existingReviewSnap = await transaction.get(reviewRef);

      if (existingReviewSnap.exists()) {
        const oldRating =
          typeof existingReviewSnap.data().rating === 'number'
            ? existingReviewSnap.data().rating
            : safeRating;
        const newSum = Math.max(0, currentSum - oldRating + safeRating);
        const newAvg =
          currentCount > 0 ? Number((newSum / currentCount).toFixed(2)) : safeRating;

        transaction.update(reviewRef, {
          rating: safeRating,
          text: safeText,
          reviewerName,
          updatedAt: serverTimestamp(),
        });

        transaction.update(targetRef, {
          ratingSum: newSum,
          averageRating: newAvg,
          updatedAt: serverTimestamp(),
        });

        return 'updated' as const;
      } else {
        const newCount = currentCount + 1;
        const newSum = currentSum + safeRating;
        const newAvg = Number((newSum / newCount).toFixed(2));

        transaction.set(reviewRef, {
          targetType: params.targetType,
          targetId: params.targetId,
          itemId: params.targetId,
          itemName: String(targetData.name || '').slice(0, VALIDATION_LIMITS.ITEM_NAME_MAX),
          itemCategory:
            params.targetType === 'business'
              ? sanitizeBusinessCategory(String(targetData.category || 'Other Service'))
              : sanitizeItemCategory(String(targetData.category || 'Other')),
          userId: params.user.uid,
          reviewerName,
          rating: safeRating,
          text: safeText,
          isPublic: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        transaction.update(targetRef, {
          reviewCount: newCount,
          ratingSum: newSum,
          averageRating: newAvg,
          updatedAt: serverTimestamp(),
        });

        return 'created' as const;
      }
    });

    return mode;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `reviews/${reviewId}`);
  }
}

export async function deleteOwnReview(params: {
  user: User;
  targetType: ReviewTargetType;
  targetId: string;
}): Promise<void> {
  const reviewId = `${params.targetId}_${params.user.uid}`;
  const parentCollection = params.targetType === 'business' ? 'businesses' : 'items';
  const targetRef = doc(db, parentCollection, params.targetId);
  const reviewRef = doc(db, 'reviews', reviewId);

  try {
    await runTransaction(db, async (transaction) => {
      const targetSnap = await transaction.get(targetRef);
      const reviewSnap = await transaction.get(reviewRef);

      if (!targetSnap.exists() || !reviewSnap.exists()) {
        return;
      }

      const targetData = targetSnap.data();
      const oldRating =
        typeof reviewSnap.data().rating === 'number' ? reviewSnap.data().rating : 0;
      const currentCount = typeof targetData.reviewCount === 'number' ? targetData.reviewCount : 1;
      const currentSum = typeof targetData.ratingSum === 'number' ? targetData.ratingSum : oldRating;

      const newCount = Math.max(0, currentCount - 1);
      const newSum = Math.max(0, currentSum - oldRating);
      const newAvg = newCount > 0 ? Number((newSum / newCount).toFixed(2)) : 0;

      transaction.delete(reviewRef);
      transaction.update(targetRef, {
        reviewCount: newCount,
        ratingSum: newSum,
        averageRating: newAvg,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `reviews/${reviewId}`);
  }
}

function sanitizeAdPlacement(input: string): AdPlacement {
  if ((AD_PLACEMENTS as readonly string[]).includes(input)) {
    return input as AdPlacement;
  }
  return 'hero';
}

function sanitizeDonationCurrency(input: string): DonationCurrency {
  if ((DONATION_CURRENCIES as readonly string[]).includes(input)) {
    return input as DonationCurrency;
  }
  return 'USD';
}

export const DEFAULT_DONATION_CONFIG: DonationConfig = {
  enabled: true,
  headline: 'Support Evereview — Free & Community-Powered',
  description:
    'Evereview has no paid pricing plans. Listings, 1–7 star reviews, and community-sponsored placements stay free for everyone. If you find Evereview useful, you can support hosting and development with a voluntary donation.',
  primaryLinkLabel: '',
  primaryLinkUrl: '',
  secondaryLinkLabel: '',
  secondaryLinkUrl: '',
  directNote: '',
  suggestedAmounts: [3, 5, 10, 25],
  updatedByUid: '',
  updatedAtMs: 0,
};

export function mapSiteAdDoc(id: string, data: DocumentData): SiteAd {
  const linkedTargetType: AdLinkedTargetType =
    data.linkedTargetType === 'item' || data.linkedTargetType === 'business'
      ? data.linkedTargetType
      : 'custom';
  const status: AdStatus = data.status === 'paused' ? 'paused' : 'active';
  const priorityRaw = typeof data.priority === 'number' ? data.priority : 10;
  return {
    id,
    title: String(data.title || ''),
    eyebrow: String(data.eyebrow || 'Sponsored'),
    description: String(data.description || ''),
    imageUrl: String(data.imageUrl || ''),
    ctaLabel: String(data.ctaLabel || 'Learn More'),
    targetUrl: String(data.targetUrl || '/'),
    placement: sanitizeAdPlacement(String(data.placement || 'hero')),
    badgeText: String(data.badgeText || ''),
    status,
    priority: Math.max(1, Math.min(100, Math.round(priorityRaw))),
    linkedTargetType,
    linkedTargetId: String(data.linkedTargetId || ''),
    createdByUid: String(data.createdByUid || ''),
    createdAtMs: toMillis(data.createdAt),
    updatedAtMs: toMillis(data.updatedAt),
  };
}

export function mapAdRequestDoc(id: string, data: DocumentData): AdRequest {
  const status: AdRequestStatus =
    data.status === 'approved' || data.status === 'declined' ? data.status : 'pending';
  return {
    id,
    requesterUid: String(data.requesterUid || ''),
    requesterName: String(data.requesterName || 'Community Member'),
    title: String(data.title || ''),
    placement: sanitizeAdPlacement(String(data.placement || 'hero')),
    targetUrl: String(data.targetUrl || ''),
    imageUrl: String(data.imageUrl || ''),
    notes: String(data.notes || ''),
    status,
    createdAtMs: toMillis(data.createdAt),
    updatedAtMs: toMillis(data.updatedAt),
  };
}

export function mapDonationConfigDoc(data: DocumentData): DonationConfig {
  const amounts = Array.isArray(data.suggestedAmounts)
    ? data.suggestedAmounts
        .map((v) => Number(v))
        .filter((n) => Number.isFinite(n) && n > 0 && n <= 100000)
        .slice(0, 6)
    : DEFAULT_DONATION_CONFIG.suggestedAmounts;

  return {
    enabled: typeof data.enabled === 'boolean' ? data.enabled : true,
    headline: String(data.headline || DEFAULT_DONATION_CONFIG.headline),
    description: String(data.description || DEFAULT_DONATION_CONFIG.description),
    primaryLinkLabel: String(data.primaryLinkLabel || ''),
    primaryLinkUrl: String(data.primaryLinkUrl || ''),
    secondaryLinkLabel: String(data.secondaryLinkLabel || ''),
    secondaryLinkUrl: String(data.secondaryLinkUrl || ''),
    directNote: String(data.directNote || ''),
    suggestedAmounts: amounts.length > 0 ? amounts : DEFAULT_DONATION_CONFIG.suggestedAmounts,
    updatedByUid: String(data.updatedByUid || ''),
    updatedAtMs: toMillis(data.updatedAt),
  };
}

export function mapDonationDoc(id: string, data: DocumentData): DonationRecord {
  return {
    id,
    donorUid: String(data.donorUid || ''),
    donorName: String(data.donorName || 'Anonymous Supporter'),
    amount: typeof data.amount === 'number' ? data.amount : 0,
    currency: sanitizeDonationCurrency(String(data.currency || 'USD')),
    method: String(data.method || 'Direct Pledge'),
    message: String(data.message || ''),
    isPublic: Boolean(data.isPublic),
    createdAtMs: toMillis(data.createdAt),
  };
}

export async function adminSetBusinessPromoted(params: {
  businessId: string;
  isPromoted: boolean;
  listingTier?: BusinessListingTier;
}): Promise<void> {
  const path = `businesses/${params.businessId}`;
  const tier: BusinessListingTier =
    params.listingTier === 'featured' || params.listingTier === 'paid'
      ? params.listingTier
      : params.isPromoted
      ? 'featured'
      : 'free';
  try {
    await updateDoc(doc(db, 'businesses', params.businessId), {
      isPromoted: Boolean(params.isPromoted),
      listingTier: tier,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createSiteAd(params: {
  user: User;
  title: string;
  eyebrow?: string;
  description?: string;
  imageUrl?: string;
  ctaLabel?: string;
  targetUrl: string;
  placement: AdPlacement;
  badgeText?: string;
  status?: AdStatus;
  priority?: number;
  linkedTargetType?: AdLinkedTargetType;
  linkedTargetId?: string;
}): Promise<string> {
  const cleanTitle = params.title.trim().slice(0, VALIDATION_LIMITS.AD_TITLE_MAX);
  if (!cleanTitle) throw new Error('Ad title is required.');

  const dest = sanitizeAdDestinationUrl(params.targetUrl);
  if (!dest.url) {
    throw new Error('Enter a valid destination URL (https://... or /items/...).');
  }

  const adId = buildSafeTargetId(cleanTitle, 'ad');
  const path = `siteAds/${adId}`;

  try {
    await setDoc(doc(db, 'siteAds', adId), {
      title: cleanTitle,
      eyebrow: (params.eyebrow || 'Sponsored').trim().slice(0, VALIDATION_LIMITS.AD_EYEBROW_MAX) || 'Sponsored',
      description: (params.description || '').trim().slice(0, VALIDATION_LIMITS.AD_DESCRIPTION_MAX),
      imageUrl: sanitizeExternalUrl(params.imageUrl || '').slice(0, VALIDATION_LIMITS.MEDIA_URL_MAX),
      ctaLabel: (params.ctaLabel || 'Open Now').trim().slice(0, VALIDATION_LIMITS.AD_CTA_MAX) || 'Open Now',
      targetUrl: dest.url.slice(0, VALIDATION_LIMITS.MEDIA_URL_MAX),
      placement: sanitizeAdPlacement(params.placement),
      badgeText: (params.badgeText || '').trim().slice(0, VALIDATION_LIMITS.AD_BADGE_MAX),
      status: params.status === 'paused' ? 'paused' : 'active',
      priority: Math.max(1, Math.min(100, Math.round(Number(params.priority) || 50))),
      linkedTargetType:
        params.linkedTargetType === 'item' || params.linkedTargetType === 'business'
          ? params.linkedTargetType
          : 'custom',
      linkedTargetId: (params.linkedTargetId || '').trim().slice(0, VALIDATION_LIMITS.ITEM_ID_MAX),
      createdByUid: params.user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return adId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateSiteAd(params: {
  adId: string;
  title: string;
  eyebrow?: string;
  description?: string;
  imageUrl?: string;
  ctaLabel?: string;
  targetUrl: string;
  placement: AdPlacement;
  badgeText?: string;
  status: AdStatus;
  priority: number;
  linkedTargetType?: AdLinkedTargetType;
  linkedTargetId?: string;
}): Promise<void> {
  const cleanTitle = params.title.trim().slice(0, VALIDATION_LIMITS.AD_TITLE_MAX);
  if (!cleanTitle) throw new Error('Ad title is required.');

  const dest = sanitizeAdDestinationUrl(params.targetUrl);
  if (!dest.url) {
    throw new Error('Enter a valid destination URL (https://... or /items/...).');
  }

  const path = `siteAds/${params.adId}`;
  try {
    await updateDoc(doc(db, 'siteAds', params.adId), {
      title: cleanTitle,
      eyebrow: (params.eyebrow || 'Sponsored').trim().slice(0, VALIDATION_LIMITS.AD_EYEBROW_MAX) || 'Sponsored',
      description: (params.description || '').trim().slice(0, VALIDATION_LIMITS.AD_DESCRIPTION_MAX),
      imageUrl: sanitizeExternalUrl(params.imageUrl || '').slice(0, VALIDATION_LIMITS.MEDIA_URL_MAX),
      ctaLabel: (params.ctaLabel || 'Open Now').trim().slice(0, VALIDATION_LIMITS.AD_CTA_MAX) || 'Open Now',
      targetUrl: dest.url.slice(0, VALIDATION_LIMITS.MEDIA_URL_MAX),
      placement: sanitizeAdPlacement(params.placement),
      badgeText: (params.badgeText || '').trim().slice(0, VALIDATION_LIMITS.AD_BADGE_MAX),
      status: params.status === 'paused' ? 'paused' : 'active',
      priority: Math.max(1, Math.min(100, Math.round(Number(params.priority) || 50))),
      linkedTargetType:
        params.linkedTargetType === 'item' || params.linkedTargetType === 'business'
          ? params.linkedTargetType
          : 'custom',
      linkedTargetId: (params.linkedTargetId || '').trim().slice(0, VALIDATION_LIMITS.ITEM_ID_MAX),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function setSiteAdStatus(params: {
  adId: string;
  status: AdStatus;
}): Promise<void> {
  const path = `siteAds/${params.adId}`;
  try {
    await updateDoc(doc(db, 'siteAds', params.adId), {
      status: params.status === 'paused' ? 'paused' : 'active',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteSiteAd(adId: string): Promise<void> {
  const path = `siteAds/${adId}`;
  try {
    await deleteDoc(doc(db, 'siteAds', adId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createAdRequest(params: {
  user: User;
  title: string;
  placement: AdPlacement;
  targetUrl: string;
  imageUrl?: string;
  notes?: string;
}): Promise<string> {
  const cleanTitle = params.title.trim().slice(0, VALIDATION_LIMITS.AD_TITLE_MAX);
  if (!cleanTitle) throw new Error('Title is required for your sponsored request.');

  const dest = sanitizeAdDestinationUrl(params.targetUrl);
  if (!dest.url) {
    throw new Error('Enter a valid URL or internal page path (e.g. https://... or /items/...).');
  }

  const requestId = buildSafeTargetId(cleanTitle, 'req');
  const path = `adRequests/${requestId}`;

  try {
    await setDoc(doc(db, 'adRequests', requestId), {
      requesterUid: params.user.uid,
      requesterName: normalizeDisplayName(params.user),
      title: cleanTitle,
      placement: sanitizeAdPlacement(params.placement),
      targetUrl: dest.url.slice(0, VALIDATION_LIMITS.MEDIA_URL_MAX),
      imageUrl: sanitizeExternalUrl(params.imageUrl || '').slice(0, VALIDATION_LIMITS.MEDIA_URL_MAX),
      notes: (params.notes || '').trim().slice(0, VALIDATION_LIMITS.AD_NOTES_MAX),
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return requestId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateAdRequestStatus(params: {
  requestId: string;
  status: AdRequestStatus;
}): Promise<void> {
  const path = `adRequests/${params.requestId}`;
  try {
    await updateDoc(doc(db, 'adRequests', params.requestId), {
      status: params.status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteAdRequest(requestId: string): Promise<void> {
  const path = `adRequests/${requestId}`;
  try {
    await deleteDoc(doc(db, 'adRequests', requestId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function upsertDonationConfig(params: {
  user: User;
  enabled: boolean;
  headline: string;
  description: string;
  primaryLinkLabel: string;
  primaryLinkUrl: string;
  secondaryLinkLabel: string;
  secondaryLinkUrl: string;
  directNote: string;
  suggestedAmounts: number[];
}): Promise<void> {
  const path = 'siteConfig/donations';
  const cleanHeadline =
    params.headline.trim().slice(0, VALIDATION_LIMITS.DONATION_HEADLINE_MAX) ||
    DEFAULT_DONATION_CONFIG.headline;
  const cleanAmounts = params.suggestedAmounts
    .map((n) => Number(n))
    .filter((n) => Number.isFinite(n) && n > 0 && n <= 100000)
    .slice(0, 6);

  try {
    await setDoc(doc(db, 'siteConfig', 'donations'), {
      enabled: Boolean(params.enabled),
      headline: cleanHeadline,
      description: params.description
        .trim()
        .slice(0, VALIDATION_LIMITS.DONATION_DESCRIPTION_MAX),
      primaryLinkLabel: params.primaryLinkLabel.trim().slice(0, VALIDATION_LIMITS.AD_CTA_MAX),
      primaryLinkUrl: sanitizeExternalUrl(params.primaryLinkUrl).slice(
        0,
        VALIDATION_LIMITS.MEDIA_URL_MAX
      ),
      secondaryLinkLabel: params.secondaryLinkLabel.trim().slice(0, VALIDATION_LIMITS.AD_CTA_MAX),
      secondaryLinkUrl: sanitizeExternalUrl(params.secondaryLinkUrl).slice(
        0,
        VALIDATION_LIMITS.MEDIA_URL_MAX
      ),
      directNote: params.directNote.trim().slice(0, VALIDATION_LIMITS.DONATION_NOTE_MAX),
      suggestedAmounts:
        cleanAmounts.length > 0 ? cleanAmounts : DEFAULT_DONATION_CONFIG.suggestedAmounts,
      updatedByUid: params.user.uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function submitDonationPledge(params: {
  user: User;
  donorName?: string;
  amount: number;
  currency: DonationCurrency;
  method: string;
  message?: string;
  isPublic: boolean;
}): Promise<string> {
  const cleanAmount = Number(params.amount);
  if (!Number.isFinite(cleanAmount) || cleanAmount <= 0 || cleanAmount > 100000) {
    throw new Error('Please enter a valid donation amount between 1 and 100,000.');
  }

  const cleanName =
    (params.donorName || '').trim().slice(0, VALIDATION_LIMITS.DISPLAY_NAME_MAX) ||
    normalizeDisplayName(params.user);
  const donationId = buildSafeTargetId(cleanName, 'don');
  const path = `donations/${donationId}`;

  try {
    await setDoc(doc(db, 'donations', donationId), {
      donorUid: params.user.uid,
      donorName: cleanName,
      amount: Number(cleanAmount.toFixed(2)),
      currency: sanitizeDonationCurrency(params.currency),
      method: (params.method || 'Direct Pledge').trim().slice(0, 40) || 'Direct Pledge',
      message: (params.message || '').trim().slice(0, VALIDATION_LIMITS.DONATION_MESSAGE_MAX),
      isPublic: Boolean(params.isPublic),
      createdAt: serverTimestamp(),
    });
    return donationId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteDonationRecord(donationId: string): Promise<void> {
  const path = `donations/${donationId}`;
  try {
    await deleteDoc(doc(db, 'donations', donationId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function upsertCatalogConfig(params: {
  user: User;
  categories: string[];
  subCategoriesByCategory: Record<string, string[]>;
  brands?: string[];
  businessCategories?: string[];
  businessServicesByCategory?: Record<string, string[]>;
}): Promise<void> {
  const isVerifiedAdmin = Boolean(
    params.user.emailVerified &&
      params.user.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase()
  );
  if (!isVerifiedAdmin) {
    throw new Error(
      'Only the site admin can manage categories, sub-categories, brands, and business categories.'
    );
  }

  const cleanCategories: string[] = [];
  const seenCats = new Set<string>();
  for (const rawCat of params.categories) {
    const clean = rawCat.trim().slice(0, VALIDATION_LIMITS.CATEGORY_MAX);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seenCats.has(key)) {
      seenCats.add(key);
      cleanCategories.push(clean);
    }
    if (cleanCategories.length >= 40) break;
  }

  if (cleanCategories.length === 0) {
    throw new Error('At least one category is required.');
  }

  const cleanSubMap: Record<string, string[]> = {};
  for (const cat of cleanCategories) {
    const rawSubs = params.subCategoriesByCategory[cat] || [];
    const cleanSubs: string[] = [];
    const seenSubs = new Set<string>();
    for (const rawSub of rawSubs) {
      const clean = rawSub.trim().slice(0, VALIDATION_LIMITS.SUBCATEGORY_MAX);
      if (!clean) continue;
      const key = clean.toLowerCase();
      if (!seenSubs.has(key)) {
        seenSubs.add(key);
        cleanSubs.push(clean);
      }
      if (cleanSubs.length >= MAX_SUBCATEGORIES_PER_CATEGORY) break;
    }
    cleanSubMap[cat] = cleanSubs;
  }

  const cleanBrands: string[] = [];
  const seenBrands = new Set<string>();
  const sourceBrands = params.brands ?? DEFAULT_CATALOG_CONFIG.brands;
  for (const rawBrand of sourceBrands) {
    const clean = rawBrand.trim().slice(0, VALIDATION_LIMITS.BRAND_MAX);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seenBrands.has(key)) {
      seenBrands.add(key);
      cleanBrands.push(clean);
    }
    if (cleanBrands.length >= 80) break;
  }

  const cleanBusinessCategories: string[] = [];
  const seenBizCats = new Set<string>();
  const sourceBizCats =
    params.businessCategories ?? DEFAULT_CATALOG_CONFIG.businessCategories;
  for (const rawBizCat of sourceBizCats) {
    const clean = rawBizCat.trim().slice(0, VALIDATION_LIMITS.CATEGORY_MAX);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seenBizCats.has(key)) {
      seenBizCats.add(key);
      cleanBusinessCategories.push(clean);
    }
    if (cleanBusinessCategories.length >= 40) break;
  }

  if (cleanBusinessCategories.length === 0) {
    throw new Error('At least one business category is required.');
  }

  const sourceBizServicesMap =
    params.businessServicesByCategory ??
    DEFAULT_CATALOG_CONFIG.businessServicesByCategory;
  const cleanBizServicesMap: Record<string, string[]> = {};
  for (const bizCat of cleanBusinessCategories) {
    const rawServices =
      sourceBizServicesMap[bizCat] ??
      DEFAULT_CATALOG_CONFIG.businessServicesByCategory[bizCat] ??
      [];
    const cleanServices: string[] = [];
    const seenServices = new Set<string>();
    for (const rawService of rawServices) {
      const clean = rawService
        .trim()
        .slice(0, VALIDATION_LIMITS.BUSINESS_SERVICE_MAX);
      if (!clean) continue;
      const key = clean.toLowerCase();
      if (!seenServices.has(key)) {
        seenServices.add(key);
        cleanServices.push(clean);
      }
      if (cleanServices.length >= MAX_SERVICES_PER_BUSINESS_CATEGORY) break;
    }
    cleanBizServicesMap[bizCat] = cleanServices;
  }

  const path = 'siteConfig/catalog';
  try {
    await setDoc(doc(db, 'siteConfig', 'catalog'), {
      categories: cleanCategories,
      subCategoriesByCategory: cleanSubMap,
      brands: cleanBrands,
      businessCategories: cleanBusinessCategories,
      businessServicesByCategory: cleanBizServicesMap,
      updatedByUid: params.user.uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
