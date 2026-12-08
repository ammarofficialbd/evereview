'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Check,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Globe,
  Image as ImageIcon,
  Loader2,
  MapPin,
  Plus,
  ShieldCheck,
  Sparkles,
  Wrench,
  X,
} from 'lucide-react';
import { useFirebase } from './FirebaseProvider';
import { BusinessMapPicker } from './BusinessMapPicker';
import { BusinessDuplicateAlert } from './BusinessDuplicateAlert';
import {
  BusinessDuplicateError,
  createBusinessListing,
  findDuplicateBusinesses,
  type BusinessDuplicateMatch,
} from '@/lib/reviews-service';
import {
  detectWebsitePlatform,
  parsePlatformWebsiteEntry,
  sanitizeExternalUrl,
} from '@/lib/geo';
import {
  BUSINESS_CATEGORIES,
  VALIDATION_LIMITS,
  WEBSITE_PLATFORMS,
  type BusinessCategory,
  type BusinessListingMode,
  type BusinessStatus,
} from '@/lib/types';
import type { ScrapedBusinessData } from '@/lib/gmaps-scraper';

function ScrapedPhotoCard({
  url,
  onRemove,
}: {
  url: string;
  onRemove: () => void;
}) {
  const [failed, setFailed] = useState(false);

  return (
    <div className="relative rounded-lg border border-[#DFDDD0] bg-[#FAF9F5] overflow-hidden h-24">
      {!failed ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={url}
          alt="Scraped business photo"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover"
        />
      ) : (
        <div className="w-full h-full flex flex-col items-center justify-center p-2 text-center text-[11px] text-[#5A606B]">
          <ImageIcon className="w-4 h-4 mb-1" />
          <span className="truncate w-full">Photo URL saved</span>
        </div>
      )}
      <button
        type="button"
        onClick={onRemove}
        aria-label="Remove scraped photo"
        className="absolute top-1.5 right-1.5 w-6 h-6 rounded-md bg-[#0B1219]/85 text-white flex items-center justify-center hover:bg-[#E63928]"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}

export function AdminGmapsScraperPanel({
  onSaved,
}: {
  onSaved?: (businessId: string) => void;
}) {
  const {
    user,
    isAdmin,
    businesses,
    myBusinesses,
    businessCategories,
    businessServicesMap,
  } = useFirebase();

  const [mapsUrl, setMapsUrl] = useState('');
  const [scraping, setScraping] = useState(false);
  const [scrapeError, setScrapeError] = useState<string | null>(null);
  const [scrapeMeta, setScrapeMeta] = useState<{
    rawCategory: string;
    googleRating: string;
    googleReviewCount: string;
    resolvedMapsUrl: string;
    warnings: string[];
  } | null>(null);

  // Editable form state populated after scraping
  const [hasScrapedData, setHasScrapedData] = useState(false);
  const [listingMode, setListingMode] = useState<BusinessListingMode>('standalone');
  const [name, setName] = useState('');
  const [category, setCategory] = useState<BusinessCategory>(
    businessCategories[0] || BUSINESS_CATEGORIES[0]
  );
  const [services, setServices] = useState<string[]>([]);
  const [customServiceInput, setCustomServiceInput] = useState('');
  const [description, setDescription] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [lat, setLat] = useState(0);
  const [lng, setLng] = useState(0);
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [website, setWebsite] = useState('');
  const [whatsappAddress, setWhatsappAddress] = useState('');
  const [hours, setHours] = useState('');
  const [additionalWebsites, setAdditionalWebsites] = useState<string[]>([]);
  const [extraPlatform, setExtraPlatform] = useState<string>(WEBSITE_PLATFORMS[0]);
  const [extraWebsiteUrl, setExtraWebsiteUrl] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [photoInput, setPhotoInput] = useState('');

  const [saving, setSaving] = useState(false);
  const [checkingDuplicates, setCheckingDuplicates] = useState(false);
  const [duplicateMatches, setDuplicateMatches] = useState<BusinessDuplicateMatch[]>([]);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savedBusiness, setSavedBusiness] = useState<{
    id: string;
    name: string;
    status: BusinessStatus;
  } | null>(null);

  const categoryServiceOptions = useMemo(() => {
    return businessServicesMap[category] || [];
  }, [businessServicesMap, category]);

  const effectiveCategories = useMemo(() => {
    return businessCategories.includes(category)
      ? businessCategories
      : [...businessCategories, category];
  }, [businessCategories, category]);

  if (!user || !isAdmin) {
    return null;
  }

  const runDuplicateCheck = async (target: {
    email: string;
    phone: string;
    whatsappAddress: string;
  }): Promise<BusinessDuplicateMatch[]> => {
    setCheckingDuplicates(true);
    try {
      const matches = await findDuplicateBusinesses({
        ownerUid: user.uid,
        email: target.email,
        phone: target.phone,
        whatsappAddress: target.whatsappAddress,
        knownBusinesses: [...myBusinesses, ...businesses],
      });
      setDuplicateMatches(matches);
      return matches;
    } catch {
      return [];
    } finally {
      setCheckingDuplicates(false);
    }
  };

  const applyScrapedData = (scraped: ScrapedBusinessData) => {
    setHasScrapedData(true);
    setSavedBusiness(null);
    setSaveError(null);
    setDuplicateMatches([]);

    setName(scraped.name);
    const nextCat =
      scraped.suggestedCategory || businessCategories[0] || 'Other Service';
    setCategory(nextCat);
    setServices(scraped.services || []);
    setDescription(scraped.description || '');
    setAddress(scraped.address || '');
    setCity(scraped.city || '');
    setLat(Number.isFinite(scraped.lat) ? scraped.lat : 0);
    setLng(Number.isFinite(scraped.lng) ? scraped.lng : 0);
    setPhone(scraped.phone || '');
    setEmail(scraped.email || '');
    setWebsite(scraped.website || '');
    setWhatsappAddress(scraped.whatsappAddress || '');
    setHours(scraped.hours || '');
    setAdditionalWebsites(scraped.additionalWebsites || []);
    setPhotos(scraped.photos || []);

    setScrapeMeta({
      rawCategory: scraped.rawCategory,
      googleRating: scraped.googleRating,
      googleReviewCount: scraped.googleReviewCount,
      resolvedMapsUrl: scraped.resolvedMapsUrl,
      warnings: scraped.scrapeWarnings || [],
    });

    void runDuplicateCheck({
      email: scraped.email || '',
      phone: scraped.phone || '',
      whatsappAddress: scraped.whatsappAddress || '',
    });
  };

  const handleScrape = async (e: React.FormEvent) => {
    e.preventDefault();
    const rawTrimmed = mapsUrl.trim();
    const rawMatch = rawTrimmed.match(/https?:\/\/[^\s"'<>]+/i)?.[0] || rawTrimmed;
    const extracted = rawMatch.replace(/[),.;]+$/, '');
    if (!extracted) {
      setScrapeError('Paste a Google Maps share link or place URL first.');
      return;
    }

    setScraping(true);
    setScrapeError(null);
    setSavedBusiness(null);

    try {
      const idToken = await user.getIdToken();
      const res = await fetch('/api/admin/scrape-gmaps', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          url: extracted,
          availableCategories: businessCategories,
          availableServicesByCategory: businessServicesMap,
        }),
      });

      const rawText = await res.text();
      let payload: {
        ok?: boolean;
        error?: string;
        scraped?: ScrapedBusinessData;
      } = {};
      try {
        payload = JSON.parse(rawText) as typeof payload;
      } catch {
        // Non-JSON response (e.g. 502/504 gateway timeout)
      }

      if (!res.ok || !payload?.scraped) {
        if (res.status === 502 || res.status === 504) {
          throw new Error(
            'The scraper timed out while fetching that page. Please retry in a few seconds.'
          );
        }
        throw new Error(
          payload?.error || `Unable to scrape that Google Maps link (HTTP ${res.status}).`
        );
      }

      applyScrapedData(payload.scraped);
    } catch (err) {
      setScrapeError(
        err instanceof Error
          ? err.message
          : 'Failed to scrape Google Maps link.'
      );
    } finally {
      setScraping(false);
    }
  };

  const toggleService = (srv: string) => {
    const clean = srv.trim().slice(0, VALIDATION_LIMITS.BUSINESS_SERVICE_MAX);
    if (!clean) return;
    setServices((prev) => {
      const exists = prev.some((s) => s.toLowerCase() === clean.toLowerCase());
      if (exists) {
        return prev.filter((s) => s.toLowerCase() !== clean.toLowerCase());
      }
      if (prev.length >= VALIDATION_LIMITS.BUSINESS_MAX_SERVICES) {
        return prev;
      }
      return [...prev, clean];
    });
  };

  const handleAddCustomService = () => {
    const clean = customServiceInput
      .trim()
      .slice(0, VALIDATION_LIMITS.BUSINESS_SERVICE_MAX);
    if (!clean) return;
    if (!services.some((s) => s.toLowerCase() === clean.toLowerCase())) {
      if (services.length >= VALIDATION_LIMITS.BUSINESS_MAX_SERVICES) {
        setSaveError(
          `Up to ${VALIDATION_LIMITS.BUSINESS_MAX_SERVICES} services allowed per business.`
        );
        return;
      }
      setServices((prev) => [...prev, clean]);
    }
    setCustomServiceInput('');
  };

  const handleAddExtraWebsite = () => {
    const safeUrl = sanitizeExternalUrl(extraWebsiteUrl);
    if (!safeUrl) {
      setSaveError('Enter a valid https:// URL for the social or website link.');
      return;
    }
    if (additionalWebsites.length >= VALIDATION_LIMITS.BUSINESS_MAX_EXTRA_WEBSITES) {
      setSaveError(
        `Up to ${VALIDATION_LIMITS.BUSINESS_MAX_EXTRA_WEBSITES} social/extra links allowed.`
      );
      return;
    }
    const label =
      extraPlatform === 'Custom Website'
        ? detectWebsitePlatform(safeUrl)
        : extraPlatform;
    const encoded = `${label}::${safeUrl}`.slice(
      0,
      VALIDATION_LIMITS.BUSINESS_EXTRA_WEBSITE_MAX
    );
    if (!additionalWebsites.includes(encoded)) {
      setAdditionalWebsites((prev) => [...prev, encoded]);
    }
    setExtraWebsiteUrl('');
    setSaveError(null);
  };

  const handleAddPhotoUrl = () => {
    const safe = sanitizeExternalUrl(photoInput);
    if (!safe) {
      setSaveError('Enter a valid https:// photo URL.');
      return;
    }
    if (photos.length >= VALIDATION_LIMITS.BUSINESS_MAX_PHOTOS) {
      setSaveError(`Up to ${VALIDATION_LIMITS.BUSINESS_MAX_PHOTOS} photos allowed.`);
      return;
    }
    if (!photos.includes(safe)) {
      setPhotos((prev) => [...prev, safe]);
    }
    setPhotoInput('');
    setSaveError(null);
  };

  const handleSaveBusiness = async (targetStatus: BusinessStatus) => {
    setSaveError(null);
    setDuplicateMatches([]);
    if (!name.trim()) {
      setSaveError('Business name is required.');
      return;
    }
    if (!address.trim()) {
      setSaveError('Street address is required.');
      return;
    }

    setSaving(true);
    try {
      const duplicates = await findDuplicateBusinesses({
        ownerUid: user.uid,
        email,
        phone,
        whatsappAddress,
        knownBusinesses: [...myBusinesses, ...businesses],
      });
      if (duplicates.length > 0) {
        setDuplicateMatches(duplicates);
        setSaveError(new BusinessDuplicateError(duplicates).message);
        return;
      }

      const businessId = await createBusinessListing({
        user,
        listingMode,
        name,
        category,
        allowedBusinessCategories: businessCategories,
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
        whatsappAddress,
        hours,
        photos,
        videos: [],
        status: targetStatus,
        skipDuplicateCheck: true,
      });

      setSavedBusiness({ id: businessId, name: name.trim(), status: targetStatus });
      if (onSaved) onSaved(businessId);
    } catch (err) {
      if (err instanceof BusinessDuplicateError) {
        setDuplicateMatches(err.matches);
      }
      setSaveError(
        err instanceof Error ? err.message : 'Unable to save scraped business.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-white rounded-2xl border-2 border-[#08141E] p-5 sm:p-7 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#F0EFE7] pb-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#08141E] text-[#EDE722] text-[10px] font-extrabold uppercase tracking-widest">
            <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Admin Only · Headless Chromium Scraper</span>
          </div>
          <h2 className="font-display text-2xl sm:text-3xl font-extrabold italic uppercase text-[#08141E] flex items-center gap-2">
            <MapPin className="w-6 h-6 text-[#0E948C]" aria-hidden="true" />
            <span>Auto-Import Business from Google Maps</span>
          </h2>
          <p className="text-xs text-[#5A606B] max-w-2xl leading-relaxed">
            Paste any Google Maps share link (e.g.{' '}
            <code className="px-1.5 py-0.5 rounded bg-[#FAF9F5] border border-[#E2E0D4] text-[#08141E]">
              https://maps.app.goo.gl/...
            </code>
            ). Headless Chromium extracts name, category, services, address, map coordinates, phone, opening hours, photos, plus emails and social links from the business website.
          </p>
        </div>
      </div>

      {/* Scrape Input Form */}
      <form
        onSubmit={(e) => void handleScrape(e)}
        className="flex flex-col sm:flex-row items-stretch gap-3"
      >
        <input
          type="text"
          required
          value={mapsUrl}
          onChange={(e) => setMapsUrl(e.target.value)}
          placeholder="https://maps.app.goo.gl/J4k9F1u7e2G7TXSr7"
          aria-label="Google Maps business link"
          className="flex-1 min-h-[46px] px-4 py-2.5 rounded-xl border-2 border-[#D6D3C4] bg-[#FAF9F5] text-sm font-medium text-[#08141E] focus:outline-none focus:border-[#08141E] focus:bg-white"
        />
        <button
          type="submit"
          disabled={scraping}
          className="inline-flex items-center justify-center gap-2 min-h-[46px] px-6 py-2.5 rounded-xl bg-[#08141E] text-[#EDE722] text-xs font-extrabold uppercase tracking-wider hover:bg-[#13293F] transition-colors whitespace-nowrap disabled:opacity-60"
        >
          {scraping ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              <span>Scraping with Chromium...</span>
            </>
          ) : (
            <>
              <Download className="w-4 h-4" aria-hidden="true" />
              <span>Scrape Google Maps</span>
            </>
          )}
        </button>
      </form>

      {scrapeError && (
        <div
          role="alert"
          className="rounded-xl bg-[#E63928]/10 border border-[#E63928]/40 px-4 py-3 text-xs font-semibold text-[#9E1C10]"
        >
          {scrapeError}
        </div>
      )}

      {savedBusiness && (
        <div
          role="status"
          className="rounded-xl bg-[#148F55]/10 border-2 border-[#148F55]/40 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="space-y-0.5">
            <div className="text-xs font-extrabold uppercase tracking-wider text-[#0B5A34]">
              Saved to Business Directory ({savedBusiness.status})
            </div>
            <div className="text-sm font-bold text-[#08141E]">
              &ldquo;{savedBusiness.name}&rdquo; has been created cleanly.
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Link
              href={`/businesses/${savedBusiness.id}`}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-4 py-2 rounded-lg bg-[#08141E] text-[#EDE722] text-xs font-extrabold uppercase tracking-wider"
            >
              <span>Open Business Page</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
            <button
              type="button"
              onClick={() => {
                setMapsUrl('');
                setHasScrapedData(false);
                setSavedBusiness(null);
                setScrapeMeta(null);
                setDuplicateMatches([]);
              }}
              className="min-h-[38px] px-3.5 py-2 rounded-lg border border-[#0B5A34]/30 bg-white text-xs font-bold text-[#0B5A34] hover:border-[#0B5A34]"
            >
              Scrape Another
            </button>
          </div>
        </div>
      )}

      {/* Review & Save Form */}
      {hasScrapedData && (
        <div className="space-y-6 pt-2 border-t border-[#E2E0D4]">
          {scrapeMeta && (
            <div className="rounded-xl bg-[#FAF9F5] border border-[#E2E0D4] p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex flex-wrap items-center gap-2 text-[#26323F]">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#DDF4F1] text-[#0B6D67] font-extrabold uppercase text-[10px]">
                  <Sparkles className="w-3 h-3" />
                  <span>Scraped Ready</span>
                </span>
                {scrapeMeta.rawCategory && (
                  <span>
                    Maps Category: <strong>{scrapeMeta.rawCategory}</strong>
                  </span>
                )}
                {scrapeMeta.googleRating && (
                  <span>
                    · Google Rating: <strong>{scrapeMeta.googleRating}</strong>{' '}
                    {scrapeMeta.googleReviewCount ? `(${scrapeMeta.googleReviewCount})` : ''}
                  </span>
                )}
              </div>
              {scrapeMeta.resolvedMapsUrl && (
                <a
                  href={scrapeMeta.resolvedMapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-bold text-[#0E948C] hover:underline"
                >
                  <span>Source Pin</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
          )}

          {scrapeMeta?.warnings.map((w) => (
            <div
              key={w}
              className="rounded-lg bg-[#FEF9C3] border border-[#EAB308]/40 px-3.5 py-2 text-xs text-[#713F12]"
            >
              {w}
            </div>
          ))}

          {checkingDuplicates && (
            <div className="flex items-center gap-2 rounded-lg bg-[#FAF9F5] border border-[#E2E0D4] px-3.5 py-2 text-xs font-semibold text-[#3B424C]">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0E948C]" aria-hidden="true" />
              <span>Checking if this email or phone number already exists...</span>
            </div>
          )}

          <BusinessDuplicateAlert matches={duplicateMatches} />

          {/* Listing Mode Selector */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setListingMode('standalone')}
              className={`text-left rounded-xl border-2 p-3 transition-colors ${
                listingMode === 'standalone'
                  ? 'border-[#08141E] bg-[#FAF9F5]'
                  : 'border-[#E2E0D4] bg-white'
              }`}
            >
              <div className="text-xs font-extrabold uppercase tracking-wider text-[#08141E]">
                Standalone (Recommended for Directories)
              </div>
              <p className="text-[11px] text-[#5A606B] mt-0.5">
                Creates an independent business page without linking your personal profile.
              </p>
            </button>
            <button
              type="button"
              onClick={() => setListingMode('profile')}
              className={`text-left rounded-xl border-2 p-3 transition-colors ${
                listingMode === 'profile'
                  ? 'border-[#08141E] bg-[#FAF9F5]'
                  : 'border-[#E2E0D4] bg-white'
              }`}
            >
              <div className="text-xs font-extrabold uppercase tracking-wider text-[#08141E]">
                Link to Admin Business Profile
              </div>
              <p className="text-[11px] text-[#5A606B] mt-0.5">
                Groups this listing under your Business Profile page.
              </p>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
            <div className="sm:col-span-7 space-y-1.5">
              <label className="block text-xs font-bold uppercase tracking-wider text-[#3B424C]">
                Business Name *
              </label>
              <input
                type="text"
                required
                maxLength={VALIDATION_LIMITS.ITEM_NAME_MAX}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-[#D6D3C4] bg-[#FAF9F5] text-sm font-medium text-[#08141E]"
              />
            </div>

            <div className="sm:col-span-5 space-y-1.5">
              <label className="block text-xs font-bold uppercase tracking-wider text-[#3B424C]">
                Directory Category *
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-[#D6D3C4] bg-[#FAF9F5] text-sm font-medium text-[#08141E]"
              >
                {effectiveCategories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Services */}
          <div className="rounded-xl border border-[#DFDDD0] bg-[#FAF9F5] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#3B424C]">
                <Wrench className="w-4 h-4 text-[#0E948C]" aria-hidden="true" />
                <span>Services ({category})</span>
              </div>
              <span className="text-[11px] font-bold text-[#5A606B] tabular-nums">
                {services.length}/{VALIDATION_LIMITS.BUSINESS_MAX_SERVICES}
              </span>
            </div>

            {categoryServiceOptions.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {categoryServiceOptions.map((srv) => {
                  const selected = services.some(
                    (s) => s.toLowerCase() === srv.toLowerCase()
                  );
                  return (
                    <button
                      key={srv}
                      type="button"
                      onClick={() => toggleService(srv)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold border transition-colors ${
                        selected
                          ? 'bg-[#08141E] text-[#EDE722] border-[#08141E]'
                          : 'bg-white text-[#26323F] border-[#D6D3C4] hover:border-[#08141E]'
                      }`}
                    >
                      {selected ? (
                        <Check className="w-3 h-3 shrink-0" />
                      ) : (
                        <Plus className="w-3 h-3 text-[#0E948C] shrink-0" />
                      )}
                      <span>{srv}</span>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="flex items-stretch gap-2">
              <input
                type="text"
                maxLength={VALIDATION_LIMITS.BUSINESS_SERVICE_MAX}
                value={customServiceInput}
                onChange={(e) => setCustomServiceInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddCustomService();
                  }
                }}
                placeholder="Add custom service tag..."
                className="flex-1 min-h-[38px] px-3 py-1.5 rounded-lg border border-[#D6D3C4] bg-white text-xs text-[#08141E]"
              />
              <button
                type="button"
                onClick={handleAddCustomService}
                className="px-3 py-1.5 rounded-lg bg-[#EDE722] text-[#08141E] text-xs font-extrabold uppercase tracking-wider shrink-0"
              >
                Add Service
              </button>
            </div>

            {services.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-2 border-t border-[#E5E3D8]">
                {services.map((srv) => (
                  <span
                    key={srv}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white border border-[#D6D3C4] text-[11px] font-bold text-[#08141E]"
                  >
                    <span>{srv}</span>
                    <button
                      type="button"
                      onClick={() => toggleService(srv)}
                      aria-label={`Remove ${srv}`}
                      className="text-[#E63928] hover:text-[#08141E]"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Description */}
          <div className="space-y-1.5">
            <label className="block text-xs font-bold uppercase tracking-wider text-[#3B424C]">
              Business Description
            </label>
            <textarea
              rows={3}
              maxLength={VALIDATION_LIMITS.BUSINESS_DESCRIPTION_MAX}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Business overview, specialties, certifications..."
              className="w-full px-3 py-2 rounded-lg border border-[#D6D3C4] bg-[#FAF9F5] text-sm text-[#08141E]"
            />
          </div>

          {/* Address + Verified Leaflet Pin */}
          <div className="pt-2 border-t border-[#F0EFE7]">
            <BusinessMapPicker
              address={address}
              city={city}
              lat={lat}
              lng={lng}
              onChange={(next) => {
                setAddress(next.address);
                setCity(next.city);
                setLat(next.lat);
                setLng(next.lng);
              }}
            />
          </div>

          {/* Contact Details */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="block text-xs font-bold uppercase tracking-wider text-[#3B424C]">
                Phone
              </label>
              <input
                type="tel"
                maxLength={VALIDATION_LIMITS.BUSINESS_PHONE_MAX}
                value={phone}
                onChange={(e) => {
                  setPhone(e.target.value);
                  setDuplicateMatches([]);
                }}
                className="w-full min-h-[40px] px-3 py-2 rounded-lg border border-[#D6D3C4] bg-[#FAF9F5] text-sm text-[#08141E]"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-bold uppercase tracking-wider text-[#3B424C]">
                Email
              </label>
              <input
                type="email"
                maxLength={VALIDATION_LIMITS.BUSINESS_EMAIL_MAX}
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setDuplicateMatches([]);
                }}
                placeholder="Not exposed publicly on Maps (enter manually if known)"
                className="w-full min-h-[40px] px-3 py-2 rounded-lg border border-[#D6D3C4] bg-[#FAF9F5] text-sm text-[#08141E]"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-bold uppercase tracking-wider text-[#3B424C]">
                Primary Website
              </label>
              <input
                type="url"
                maxLength={VALIDATION_LIMITS.BUSINESS_WEBSITE_MAX}
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
                className="w-full min-h-[40px] px-3 py-2 rounded-lg border border-[#D6D3C4] bg-[#FAF9F5] text-sm text-[#08141E]"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-bold uppercase tracking-wider text-[#3B424C]">
                WhatsApp
              </label>
              <input
                type="text"
                maxLength={VALIDATION_LIMITS.BUSINESS_WHATSAPP_MAX}
                value={whatsappAddress}
                onChange={(e) => {
                  setWhatsappAddress(e.target.value);
                  setDuplicateMatches([]);
                }}
                className="w-full min-h-[40px] px-3 py-2 rounded-lg border border-[#D6D3C4] bg-[#FAF9F5] text-sm text-[#08141E]"
              />
            </div>

            <div className="sm:col-span-2 space-y-1">
              <label className="block text-xs font-bold uppercase tracking-wider text-[#3B424C]">
                Opening Hours
              </label>
              <input
                type="text"
                maxLength={VALIDATION_LIMITS.BUSINESS_HOURS_MAX}
                value={hours}
                onChange={(e) => setHours(e.target.value)}
                className="w-full min-h-[40px] px-3 py-2 rounded-lg border border-[#D6D3C4] bg-[#FAF9F5] text-sm text-[#08141E]"
              />
            </div>
          </div>

          {/* Social & Additional Website Links */}
          <div className="space-y-3 pt-2 border-t border-[#F0EFE7]">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#3B424C]">
              <Globe className="w-4 h-4 text-[#1A5CFF]" aria-hidden="true" />
              <span>Social &amp; Additional Links ({additionalWebsites.length}/{VALIDATION_LIMITS.BUSINESS_MAX_EXTRA_WEBSITES})</span>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <select
                value={extraPlatform}
                onChange={(e) => setExtraPlatform(e.target.value)}
                className="sm:w-44 min-h-[40px] px-3 py-2 rounded-lg border border-[#D6D3C4] bg-[#FAF9F5] text-xs font-bold text-[#08141E]"
              >
                {WEBSITE_PLATFORMS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
              <input
                type="url"
                value={extraWebsiteUrl}
                onChange={(e) => setExtraWebsiteUrl(e.target.value)}
                placeholder="https://facebook.com/..."
                className="flex-1 min-h-[40px] px-3 py-2 rounded-lg border border-[#D6D3C4] bg-[#FAF9F5] text-xs text-[#08141E]"
              />
              <button
                type="button"
                onClick={handleAddExtraWebsite}
                className="min-h-[40px] px-4 rounded-lg bg-[#08141E] text-[#EDE722] text-xs font-extrabold uppercase tracking-wider shrink-0"
              >
                Add Link
              </button>
            </div>

            {additionalWebsites.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {additionalWebsites.map((entry) => {
                  const parsed = parsePlatformWebsiteEntry(entry);
                  if (!parsed) return null;
                  return (
                    <div
                      key={entry}
                      className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#FAF9F5] border border-[#DFDDD0] text-xs max-w-full"
                    >
                      <span className="px-1.5 py-0.5 rounded bg-[#08141E] text-[#EDE722] text-[10px] font-extrabold uppercase shrink-0">
                        {parsed.platform}
                      </span>
                      <span className="truncate max-w-[240px] text-[#08141E] font-medium">
                        {parsed.url.replace(/^https?:\/\//, '')}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setAdditionalWebsites((prev) =>
                            prev.filter((w) => w !== entry)
                          )
                        }
                        aria-label={`Remove ${parsed.platform}`}
                        className="text-[#5A606B] hover:text-[#E63928]"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Scraped Photos */}
          <div className="space-y-3 pt-2 border-t border-[#F0EFE7]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-[#3B424C]">
                Scraped Business Photos ({photos.length}/{VALIDATION_LIMITS.BUSINESS_MAX_PHOTOS})
              </span>
            </div>

            <div className="flex gap-2">
              <input
                type="url"
                value={photoInput}
                onChange={(e) => setPhotoInput(e.target.value)}
                placeholder="https://example.com/photo.jpg"
                className="flex-1 min-h-[40px] px-3 py-2 rounded-lg border border-[#D6D3C4] bg-[#FAF9F5] text-xs text-[#08141E]"
              />
              <button
                type="button"
                onClick={handleAddPhotoUrl}
                className="min-h-[40px] px-4 rounded-lg bg-[#08141E] text-white text-xs font-bold uppercase tracking-wider shrink-0"
              >
                Add Photo
              </button>
            </div>

            {photos.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {photos.map((url) => (
                  <ScrapedPhotoCard
                    key={url}
                    url={url}
                    onRemove={() =>
                      setPhotos((prev) => prev.filter((p) => p !== url))
                    }
                  />
                ))}
              </div>
            )}
          </div>

          <BusinessDuplicateAlert matches={duplicateMatches} />

          {saveError && duplicateMatches.length === 0 && (
            <div
              role="alert"
              className="rounded-lg bg-[#E63928]/10 border border-[#E63928]/30 px-4 py-2.5 text-xs font-semibold text-[#9E1C10]"
            >
              {saveError}
            </div>
          )}

          {/* Save Actions */}
          <div className="pt-3 border-t border-[#E2E0D4] flex flex-wrap items-center justify-end gap-3">
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSaveBusiness('draft')}
              className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2.5 rounded-lg border border-[#08141E] text-[#08141E] text-xs font-bold uppercase tracking-wider hover:bg-[#FAF9F5] disabled:opacity-60"
            >
              <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Save as Draft</span>
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSaveBusiness('published')}
              className="inline-flex items-center gap-1.5 min-h-[44px] px-5 py-2.5 rounded-lg bg-[#EDE722] text-[#08141E] text-xs font-extrabold uppercase tracking-wider hover:bg-[#F5F049] disabled:opacity-60"
            >
              <Eye className="w-4 h-4" aria-hidden="true" />
              <span>{saving ? 'Saving Business...' : 'Save & Publish Business Page'}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
