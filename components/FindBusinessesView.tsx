'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Building2,
  Crosshair,
  MapPin,
  Plus,
  Search,
  Wrench,
  X,
} from 'lucide-react';
import { useFirebase } from './FirebaseProvider';
import { SiteHeader } from './SiteHeader';
import { SiteFooter } from './SiteFooter';
import { BusinessCard } from './BusinessCard';
import { BusinessCategoryIcon } from './BusinessCategoryIcon';
import { BusinessesProximityMap } from './BusinessesProximityMap';
import { SponsoredBusinessSlot } from './SponsoredBusinessSlot';
import {
  FloatingPaginationDock,
  type PageSizeOption,
} from './FloatingPaginationDock';
import {
  haversineDistanceKm,
  parseLocationBusinessQuery,
} from '@/lib/geo';
import { type BusinessCategory } from '@/lib/types';

type BusinessSortOption = 'most-reviewed' | 'highest-rated' | 'newest' | 'nearest';

function resolveInitialBusinessCategory(
  raw: string | undefined,
  availableCategories: readonly string[]
): BusinessCategory | 'All' {
  if (!raw) return 'All';
  const clean = raw.trim().toLowerCase();
  const match = availableCategories.find((cat) => cat.toLowerCase() === clean);
  return match || 'All';
}

export function FindBusinessesView({
  initialQuery = '',
  initialCategory = '',
  initialLocation = '',
}: {
  initialQuery?: string;
  initialCategory?: string;
  initialLocation?: string;
}) {
  const {
    isAdmin,
    businesses,
    siteAds,
    businessCategories,
    businessServicesMap,
    loadingData,
    dataError,
  } = useFirebase();

  const resolvedInitialCat = resolveInitialBusinessCategory(
    initialCategory,
    businessCategories
  );

  const [bizSearchInput, setBizSearchInput] = useState(initialQuery);
  const [prevInitQuery, setPrevInitQuery] = useState(initialQuery);
  if (initialQuery !== prevInitQuery) {
    setPrevInitQuery(initialQuery);
    setBizSearchInput(initialQuery);
  }

  const [bizCategory, setBizCategory] = useState<BusinessCategory | 'All'>(
    resolvedInitialCat
  );
  const [bizService, setBizService] = useState<string>('All');
  const [prevInitCat, setPrevInitCat] = useState(resolvedInitialCat);
  if (resolvedInitialCat !== prevInitCat) {
    setPrevInitCat(resolvedInitialCat);
    setBizCategory(resolvedInitialCat);
    setBizService('All');
  }

  const [locationInput, setLocationInput] = useState(initialLocation);
  const [prevInitLoc, setPrevInitLoc] = useState(initialLocation);
  if (initialLocation !== prevInitLoc) {
    setPrevInitLoc(initialLocation);
    setLocationInput(initialLocation);
  }

  const [userSearchPoint, setUserSearchPoint] = useState<{
    lat: number;
    lng: number;
    label: string;
  } | null>(null);
  const [geoBusy, setGeoBusy] = useState(false);
  const [geoStatusMsg, setGeoStatusMsg] = useState<string | null>(null);

  const [sortBy, setSortBy] = useState<BusinessSortOption>('most-reviewed');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<PageSizeOption>(10);

  const parsedBizIntent = useMemo(
    () => parseLocationBusinessQuery(bizSearchInput, businessCategories),
    [bizSearchInput, businessCategories]
  );

  const effectiveBizCategory =
    bizCategory !== 'All' ? bizCategory : parsedBizIntent.category;

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { All: businesses.length };
    for (const cat of businessCategories) counts[cat] = 0;
    for (const b of businesses) {
      counts[b.category] = (counts[b.category] || 0) + 1;
    }
    return counts;
  }, [businesses, businessCategories]);

  const filteredBusinessesWithDistance = useMemo(() => {
    const kw = parsedBizIntent.keyword.toLowerCase();
    const locTxt = locationInput.trim().toLowerCase();

    const activeCategoryServices =
      effectiveBizCategory !== 'All'
        ? businessServicesMap[effectiveBizCategory] || []
        : [];
    const activeServiceFilter =
      bizService !== 'All' &&
      activeCategoryServices.some(
        (s) => s.toLowerCase() === bizService.toLowerCase()
      )
        ? bizService
        : 'All';

    const matched = businesses.filter((b) => {
      if (effectiveBizCategory !== 'All' && b.category !== effectiveBizCategory) {
        return false;
      }
      if (
        activeServiceFilter !== 'All' &&
        !b.services.some(
          (s) => s.toLowerCase() === activeServiceFilter.toLowerCase()
        )
      ) {
        return false;
      }
      if (kw) {
        const hay = `${b.name} ${b.category} ${b.services.join(' ')} ${b.description} ${b.city} ${b.address}`.toLowerCase();
        if (!hay.includes(kw)) return false;
      }
      if (!userSearchPoint && locTxt) {
        const areaHay = `${b.city} ${b.address}`.toLowerCase();
        if (!areaHay.includes(locTxt)) return false;
      }
      return true;
    });

    const withDist = matched.map((business) => {
      let distanceKm: number | undefined;
      if (userSearchPoint && (business.lat !== 0 || business.lng !== 0)) {
        distanceKm = haversineDistanceKm(
          userSearchPoint.lat,
          userSearchPoint.lng,
          business.lat,
          business.lng
        );
      }
      return { business, distanceKm };
    });

    const effectiveSort: BusinessSortOption =
      userSearchPoint && sortBy !== 'highest-rated' && sortBy !== 'newest'
        ? 'nearest'
        : sortBy;

    if (effectiveSort === 'nearest' && userSearchPoint) {
      withDist.sort((a, b) => {
        const da = a.distanceKm ?? Number.POSITIVE_INFINITY;
        const db = b.distanceKm ?? Number.POSITIVE_INFINITY;
        if (da !== db) return da - db;
        return b.business.reviewCount - a.business.reviewCount;
      });
    } else if (effectiveSort === 'highest-rated') {
      withDist.sort((a, b) => {
        if (b.business.averageRating !== a.business.averageRating) {
          return b.business.averageRating - a.business.averageRating;
        }
        return b.business.reviewCount - a.business.reviewCount;
      });
    } else if (effectiveSort === 'newest') {
      withDist.sort((a, b) => b.business.createdAtMs - a.business.createdAtMs);
    } else {
      withDist.sort((a, b) => {
        if (b.business.reviewCount !== a.business.reviewCount) {
          return b.business.reviewCount - a.business.reviewCount;
        }
        return b.business.averageRating - a.business.averageRating;
      });
    }

    return withDist;
  }, [
    businesses,
    effectiveBizCategory,
    bizService,
    businessServicesMap,
    parsedBizIntent.keyword,
    locationInput,
    userSearchPoint,
    sortBy,
  ]);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredBusinessesWithDistance.length / pageSize)
  );
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const pageStartIndex =
    filteredBusinessesWithDistance.length === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const pageEndIndex = Math.min(
    safePage * pageSize,
    filteredBusinessesWithDistance.length
  );

  const paginatedBusinesses = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredBusinessesWithDistance.slice(start, start + pageSize);
  }, [filteredBusinessesWithDistance, safePage, pageSize]);

  const promotedAdBusinesses = useMemo(() => {
    const rankScore = (b: (typeof businesses)[number]) => {
      let score = 0;
      if (b.listingTier === 'featured') score += 4;
      if (b.isPromoted) score += 3;
      if (b.listingTier === 'paid' || b.isPaid) score += 2;
      return score;
    };
    return businesses
      .filter(
        (b) =>
          b.isPromoted ||
          b.isPaid ||
          b.listingTier === 'featured' ||
          b.listingTier === 'paid'
      )
      .sort((a, b) => {
        const diff = rankScore(b) - rankScore(a);
        if (diff !== 0) return diff;
        if (b.averageRating !== a.averageRating) {
          return b.averageRating - a.averageRating;
        }
        return b.reviewCount - a.reviewCount;
      })
      .slice(0, 2);
  }, [businesses]);

  const mapSlot1Ad = useMemo(
    () => siteAds.find((a) => a.placement === 'map_slot_1') ?? null,
    [siteAds]
  );

  const mapSlot2Ad = useMemo(
    () => siteAds.find((a) => a.placement === 'map_slot_2') ?? null,
    [siteAds]
  );

  const handleUseMyGpsForSearch = () => {
    if (typeof window === 'undefined' || !('geolocation' in navigator)) {
      setGeoStatusMsg('Browser geolocation is unavailable. Enter a city or address instead.');
      return;
    }

    setGeoBusy(true);
    setGeoStatusMsg(null);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        let label = 'Your Current Location';
        try {
          const res = await fetch(`/api/geocode?lat=${lat}&lng=${lng}`);
          const data = await res.json().catch(() => ({}));
          if (data?.result?.city || data?.result?.formattedAddress) {
            label = data.result.city || data.result.formattedAddress;
            setLocationInput(label);
          }
        } catch {
          // Keep fallback label
        }
        setUserSearchPoint({ lat, lng, label });
        setSortBy('nearest');
        setCurrentPage(1);
        setGeoStatusMsg(`Sorted by distance from ${label}.`);
        setGeoBusy(false);
      },
      () => {
        setGeoBusy(false);
        setGeoStatusMsg(
          'Location permission denied. Enter a city or address to sort by distance.'
        );
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handleGeocodeSearchLocation = async (areaQuery?: string) => {
    const targetArea = (areaQuery ?? locationInput).trim();
    if (!targetArea) {
      if (parsedBizIntent.wantsNearMe) {
        handleUseMyGpsForSearch();
      } else {
        setUserSearchPoint(null);
        setGeoStatusMsg(null);
      }
      return;
    }

    setGeoBusy(true);
    setGeoStatusMsg(null);
    try {
      const res = await fetch(
        `/api/geocode?address=${encodeURIComponent(targetArea)}`
      );
      const data = await res.json();
      if (!res.ok || !data?.result) {
        setGeoStatusMsg(`Could not pinpoint "${targetArea}". Filtering by text match.`);
        setUserSearchPoint(null);
        return;
      }
      const label = data.result.city || data.result.formattedAddress || targetArea;
      setUserSearchPoint({
        lat: Number(data.result.lat),
        lng: Number(data.result.lng),
        label,
      });
      setSortBy('nearest');
      setCurrentPage(1);
      setGeoStatusMsg(`Businesses sorted by proximity to ${label}.`);
    } catch {
      setGeoStatusMsg('Unable to geocode right now. Filtering by text match.');
      setUserSearchPoint(null);
    } finally {
      setGeoBusy(false);
    }
  };

  const handleBusinessSearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCurrentPage(1);
    const parsed = parseLocationBusinessQuery(bizSearchInput, businessCategories);
    if (parsed.category !== 'All' && bizCategory === 'All') {
      setBizCategory(parsed.category);
    }
    if (parsed.wantsNearMe) {
      handleUseMyGpsForSearch();
      return;
    }
    if (parsed.locationText) {
      setLocationInput(parsed.locationText);
      await handleGeocodeSearchLocation(parsed.locationText);
      return;
    }
    if (locationInput.trim()) {
      await handleGeocodeSearchLocation(locationInput);
    }
  };

  const scrollToDirectory = () => {
    document
      .getElementById('businesses-directory')
      ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handlePageChange = (nextPage: number) => {
    const clamped = Math.min(Math.max(1, nextPage), totalPages);
    setCurrentPage(clamped);
    const dirEl = document.getElementById('businesses-directory');
    if (dirEl) {
      const rect = dirEl.getBoundingClientRect();
      if (rect.top < -40 || rect.top > window.innerHeight * 0.55) {
        dirEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  };

  const handlePageSizeChange = (nextSize: PageSizeOption) => {
    setPageSize(nextSize);
    setCurrentPage(1);
  };

  const handleClearFilters = () => {
    setBizSearchInput('');
    setBizCategory('All');
    setBizService('All');
    setLocationInput('');
    setUserSearchPoint(null);
    setGeoStatusMsg(null);
    if (sortBy === 'nearest') {
      setSortBy('most-reviewed');
    }
    setCurrentPage(1);
  };

  const hasActiveFilters = Boolean(
    bizSearchInput.trim() ||
      bizCategory !== 'All' ||
      bizService !== 'All' ||
      locationInput.trim() ||
      userSearchPoint
  );

  return (
    <div className="min-h-screen flex flex-col">
      <SiteHeader />

      <main className="flex-1">
        {/* DARK HERO & INTERACTIVE FINDER CONTROLS */}
        <section className="contour-dark-bg text-white py-10 sm:py-14 border-b border-white/10">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 space-y-8">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
              <div className="space-y-3 max-w-2xl">
                <Link
                  href="/"
                  className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-300 hover:text-[#EDE722] transition-colors"
                >
                  <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                  <span>Back to Evereview Index</span>
                </Link>

                <div className="space-y-1.5">
                  <div className="text-[11px] font-extrabold uppercase tracking-widest text-[#16B59C]">
                    Local Business Finder · Interactive Leaflet Map
                  </div>
                  <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-extrabold italic uppercase leading-[0.95] tracking-tight [text-wrap:balance]">
                    Find Trusted Local Businesses
                  </h1>
                </div>

                <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-xl">
                  Search plumbers, electricians, restaurants, salons, and local shops by trade category, city, or real-time GPS proximity with 1–7 star community ratings.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3 shrink-0">
                {isAdmin && (
                  <Link
                    href="/ads?tab=business-services"
                    className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2.5 rounded-lg border border-[#EDE722]/60 bg-[#08141E] text-[#EDE722] text-xs font-extrabold uppercase tracking-wider hover:bg-[#13293D] transition-colors whitespace-nowrap"
                  >
                    <Wrench className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Manage Categories &amp; Services</span>
                  </Link>
                )}
                <Link
                  href="/profile?mode=standalone"
                  className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2.5 rounded-lg border border-white/25 bg-[#08141E] text-white text-xs font-extrabold uppercase tracking-wider hover:border-[#16B59C] hover:text-[#16B59C] transition-colors whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" aria-hidden="true" />
                  <span>List Business (No Profile)</span>
                </Link>
                <Link
                  href="/profile"
                  className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 rounded-lg bg-[#EDE722] text-[#08141E] text-xs font-extrabold uppercase tracking-wider hover:bg-[#F5F049] transition-colors whitespace-nowrap"
                >
                  <Building2 className="w-4 h-4" aria-hidden="true" />
                  <span>Open Business Profile</span>
                </Link>
              </div>
            </div>

            {/* Search + GPS Form */}
            <form
              onSubmit={(e) => void handleBusinessSearchSubmit(e)}
              className="bg-[#08141E]/90 rounded-2xl border border-white/15 p-4 sm:p-5 space-y-4 shadow-xl"
            >
              <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                <div className="md:col-span-4 space-y-1">
                  <label
                    htmlFor="page-biz-search-query"
                    className="block text-[11px] font-bold uppercase tracking-wider text-slate-300"
                  >
                    Service or Business Name
                  </label>
                  <div className="relative flex items-center">
                    <Search
                      className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      id="page-biz-search-query"
                      type="text"
                      value={bizSearchInput}
                      onChange={(e) => {
                        setBizSearchInput(e.target.value);
                        setCurrentPage(1);
                      }}
                      placeholder='e.g. "Electrician near me" or "Cafe"'
                      className="w-full min-h-[44px] pl-9 pr-3.5 py-2 rounded-lg border border-white/15 bg-[#102233] text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-[#EDE722]"
                    />
                  </div>
                </div>

                <div className="md:col-span-3 space-y-1">
                  <label
                    htmlFor="page-biz-category-filter"
                    className="block text-[11px] font-bold uppercase tracking-wider text-slate-300"
                  >
                    Trade Category
                  </label>
                  <select
                    id="page-biz-category-filter"
                    value={bizCategory}
                    onChange={(e) => {
                      setBizCategory(e.target.value as BusinessCategory | 'All');
                      setBizService('All');
                      setCurrentPage(1);
                    }}
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-lg border border-white/15 bg-[#102233] text-sm font-medium text-white focus:outline-none focus:border-[#EDE722]"
                  >
                    <option value="All">All Trades ({businesses.length})</option>
                    {businessCategories.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat} ({categoryCounts[cat] || 0})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-5 space-y-1">
                  <label
                    htmlFor="page-biz-location-filter"
                    className="block text-[11px] font-bold uppercase tracking-wider text-slate-300"
                  >
                    City, Area, or GPS Proximity
                  </label>
                  <div className="flex flex-wrap sm:flex-nowrap items-stretch gap-2">
                    <input
                      id="page-biz-location-filter"
                      type="text"
                      value={locationInput}
                      onChange={(e) => {
                        setLocationInput(e.target.value);
                        setCurrentPage(1);
                        if (!e.target.value.trim()) {
                          setUserSearchPoint(null);
                        }
                      }}
                      placeholder="City or address (e.g. Dhaka, London, Austin)"
                      className="flex-1 min-w-[150px] min-h-[44px] px-3.5 py-2 rounded-lg border border-white/15 bg-[#102233] text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-[#EDE722]"
                    />
                    <button
                      type="submit"
                      disabled={geoBusy}
                      className="min-h-[44px] px-4 rounded-lg bg-[#EDE722] text-[#08141E] text-xs font-extrabold uppercase tracking-wider hover:bg-[#F5F049] whitespace-nowrap"
                    >
                      {geoBusy ? '...' : 'Search'}
                    </button>
                    <button
                      type="button"
                      disabled={geoBusy}
                      onClick={handleUseMyGpsForSearch}
                      title="Use my current GPS location"
                      className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-lg bg-[#16B59C] text-[#08141E] text-xs font-extrabold uppercase tracking-wider hover:bg-[#1EC7AC] transition-colors whitespace-nowrap"
                    >
                      <Crosshair className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Near Me</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Quick Trade Filter Strip */}
              <div className="pt-3 border-t border-white/10 flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setBizCategory('All');
                    setBizService('All');
                    setCurrentPage(1);
                  }}
                  className={`min-h-[34px] px-3 py-1 rounded-lg text-[11px] font-extrabold uppercase tracking-wider transition-colors border whitespace-nowrap ${
                    bizCategory === 'All'
                      ? 'bg-[#EDE722] text-[#08141E] border-[#EDE722]'
                      : 'bg-[#102233] text-slate-200 border-white/15 hover:border-white/40'
                  }`}
                >
                  All Trades ({businesses.length})
                </button>
                {businessCategories.map((cat) => {
                  const active = bizCategory === cat;
                  const cnt = categoryCounts[cat] || 0;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => {
                        setBizCategory(active ? 'All' : cat);
                        setBizService('All');
                        setCurrentPage(1);
                      }}
                      className={`inline-flex items-center gap-1.5 min-h-[34px] px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors border whitespace-nowrap ${
                        active
                          ? 'bg-[#16B59C] text-[#08141E] border-[#16B59C]'
                          : 'bg-[#102233] text-slate-200 border-white/15 hover:border-white/40'
                      }`}
                    >
                      <BusinessCategoryIcon category={cat} className="w-3 h-3 shrink-0" />
                      <span>{cat}</span>
                      {cnt > 0 && (
                        <span className="tabular-nums opacity-80">({cnt})</span>
                      )}
                    </button>
                  );
                })}
              </div>

              {effectiveBizCategory !== 'All' &&
                (businessServicesMap[effectiveBizCategory] || []).length > 0 && (
                  <div className="pt-2.5 border-t border-white/10 flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 text-[11px] font-extrabold uppercase tracking-wider text-[#EDE722] mr-1">
                      <Wrench className="w-3 h-3" aria-hidden="true" />
                      <span>{effectiveBizCategory} Services:</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setBizService('All');
                        setCurrentPage(1);
                      }}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-bold border transition-colors ${
                        bizService === 'All'
                          ? 'bg-[#EDE722] text-[#08141E] border-[#EDE722]'
                          : 'bg-[#102233] text-slate-200 border-white/15 hover:border-white/40'
                      }`}
                    >
                      All Services
                    </button>
                    {(businessServicesMap[effectiveBizCategory] || []).map((srv) => {
                      const active = bizService.toLowerCase() === srv.toLowerCase();
                      return (
                        <button
                          key={srv}
                          type="button"
                          onClick={() => {
                            setBizService(active ? 'All' : srv);
                            setCurrentPage(1);
                          }}
                          className={`px-2.5 py-1 rounded-md text-[11px] font-bold border transition-colors ${
                            active
                              ? 'bg-[#16B59C] text-[#08141E] border-[#16B59C]'
                              : 'bg-[#102233] text-slate-200 border-white/15 hover:border-white/40'
                          }`}
                        >
                          {srv}
                        </button>
                      );
                    })}
                  </div>
                )}

              {(geoStatusMsg ||
                userSearchPoint ||
                effectiveBizCategory !== 'All' ||
                bizService !== 'All' ||
                hasActiveFilters) && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10 text-xs">
                  <div className="text-[#16B59C] font-semibold">
                    {geoStatusMsg ||
                      (effectiveBizCategory !== 'All'
                        ? bizService !== 'All'
                          ? `Filtering by ${effectiveBizCategory} · ${bizService}`
                          : `Filtering by ${effectiveBizCategory}`
                        : `Active search filters applied`)}
                  </div>
                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={handleClearFilters}
                      className="inline-flex items-center gap-1 font-bold text-[#EDE722] hover:underline"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Clear Filters</span>
                    </button>
                  )}
                </div>
              )}
            </form>

            {/* Interactive Map + Sponsored Business Slots */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
              <div className="lg:col-span-8">
                <BusinessesProximityMap
                  entries={filteredBusinessesWithDistance}
                  userLocation={userSearchPoint}
                  className="h-[340px] lg:h-full min-h-[380px] w-full rounded-xl overflow-hidden border border-white/15 bg-[#0D1E2E]"
                />
              </div>

              <div className="lg:col-span-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-4">
                <SponsoredBusinessSlot
                  customAd={mapSlot1Ad}
                  business={promotedAdBusinesses[0] ?? null}
                  slotNumber={1}
                />
                <SponsoredBusinessSlot
                  customAd={mapSlot2Ad}
                  business={promotedAdBusinesses[1] ?? null}
                  slotNumber={2}
                />
              </div>
            </div>
          </div>
        </section>

        {/* LIGHT CONTOUR BUSINESSES DIRECTORY GRID */}
        <section id="businesses-directory" className="contour-light-bg py-12 sm:py-16">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#E2E0D4] pb-5">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#0E948C]">
                  <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Published Local Businesses</span>
                </div>
                <h2 className="font-display text-3xl sm:text-4xl font-extrabold italic uppercase text-[#08141E]">
                  Local Directory &amp; Reviews
                </h2>
                <div className="text-xs font-bold uppercase tracking-wider text-[#5A606B] tabular-nums">
                  {filteredBusinessesWithDistance.length > 0 ? (
                    <>
                      Showing {pageStartIndex}–{pageEndIndex} of{' '}
                      {filteredBusinessesWithDistance.length}{' '}
                      {filteredBusinessesWithDistance.length === 1
                        ? 'business'
                        : 'businesses'}
                      {' · '}
                      Page {safePage} / {totalPages}
                    </>
                  ) : (
                    <>Showing 0 businesses</>
                  )}
                </div>
              </div>

              <div className="inline-flex items-center gap-1 p-1 bg-white rounded-lg border border-[#E2E0D4] self-start sm:self-auto">
                {(
                  [
                    ...(userSearchPoint
                      ? [{ id: 'nearest' as const, label: 'Nearest' }]
                      : []),
                    { id: 'most-reviewed' as const, label: 'Most Reviewed' },
                    { id: 'highest-rated' as const, label: 'Top Rated' },
                    { id: 'newest' as const, label: 'Newest' },
                  ] as const
                ).map((option) => {
                  const active =
                    userSearchPoint &&
                    sortBy === 'nearest' &&
                    option.id === 'nearest'
                      ? true
                      : sortBy === option.id;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      onClick={() => {
                        setSortBy(option.id);
                        setCurrentPage(1);
                      }}
                      className={`min-h-[34px] px-3 py-1 rounded-md text-[11px] font-extrabold uppercase tracking-wider transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-[#08141E] text-[#EDE722]'
                          : 'text-[#4B525C] hover:text-[#08141E]'
                      }`}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {dataError && (
              <div
                role="alert"
                className="bg-[#E63928]/10 border border-[#E63928] text-[#9E1C10] rounded-xl p-4 text-sm font-medium"
              >
                Unable to load local businesses right now: {dataError}
              </div>
            )}

            {loadingData ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <div
                    key={n}
                    className="h-52 rounded-2xl bg-white border border-[#E2E0D4] p-5 animate-pulse"
                  />
                ))}
              </div>
            ) : paginatedBusinesses.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {paginatedBusinesses.map(({ business, distanceKm }) => (
                  <BusinessCard
                    key={business.id}
                    business={business}
                    distanceKm={distanceKm}
                  />
                ))}
              </div>
            ) : (
              <div className="bg-white rounded-2xl border border-[#E2E0D4] p-8 sm:p-10 text-center space-y-4">
                <h3 className="font-display text-2xl sm:text-3xl font-extrabold italic uppercase text-[#08141E]">
                  {businesses.length === 0
                    ? 'Pin the First Local Business on Evereview'
                    : 'No Businesses Match Your Current Filters'}
                </h3>
                <p className="text-sm text-[#5A606B] max-w-md mx-auto">
                  {businesses.length === 0
                    ? 'Open a Business Profile or add a standalone listing with photos, hours, and a free Leaflet map pin.'
                    : 'Try clearing your search or category filter, or add a new local business right now.'}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-3">
                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={handleClearFilters}
                      className="min-h-[44px] px-5 py-2.5 rounded-lg border border-[#08141E] text-xs font-bold uppercase tracking-wider text-[#08141E] hover:bg-[#08141E] hover:text-white transition-colors"
                    >
                      Clear Filters
                    </button>
                  )}
                  <Link
                    href="/profile"
                    className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 rounded-lg bg-[#EDE722] text-[#08141E] text-xs font-extrabold uppercase tracking-wider hover:bg-[#F5F049] transition-colors"
                  >
                    <Plus className="w-4 h-4" aria-hidden="true" />
                    <span>Open Business Profile</span>
                  </Link>
                </div>
              </div>
            )}
          </div>
        </section>
      </main>

      <FloatingPaginationDock
        currentPage={safePage}
        totalPages={totalPages}
        totalItems={filteredBusinessesWithDistance.length}
        pageSize={pageSize}
        onPageChange={handlePageChange}
        onPageSizeChange={handlePageSizeChange}
        onScrollToDirectory={scrollToDirectory}
      />

      <SiteFooter />
    </div>
  );
}
