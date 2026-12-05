'use client';

import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Building2,
  Code2,
  Globe,
  LogIn,
  MapPin,
  Megaphone,
  Plus,
  Search,
  SlidersHorizontal,
  Star,
  Tag,
  UserCheck,
  X,
} from 'lucide-react';
import { useFirebase } from './FirebaseProvider';
import { SiteHeader } from './SiteHeader';
import { SiteFooter } from './SiteFooter';
import { ItemCard } from './ItemCard';
import { BusinessCard } from './BusinessCard';
import { SponsoredAdFeedCard } from './SponsoredAdFeedCard';
import { AddItemPanel, type AddItemMode } from './AddItemPanel';
import {
  FloatingPaginationDock,
  type PageSizeOption,
} from './FloatingPaginationDock';
import { CategoryIcon } from './CategoryIcon';
import { BusinessCategoryIcon } from './BusinessCategoryIcon';
import { normalizeLookupName } from '@/lib/reviews-service';
import { sanitizeAdDestinationUrl } from '@/lib/geo';
import {
  buildUnifiedLiveIndex,
  type LiveIndexScope,
  type LiveIndexSortOption,
} from '@/lib/live-index';
import {
  FEATURED_PRODUCT_SUBCATEGORIES,
  getBusinessCategoryTheme,
  getCategoryTheme,
  getPersonSubCategoryGroups,
  type ItemCategory,
} from '@/lib/types';

function resolveInitialScope(raw?: string): LiveIndexScope {
  if (raw === 'items' || raw === 'businesses') return raw;
  return 'all';
}

function resolveInitialSort(raw?: string): LiveIndexSortOption {
  if (raw === 'highest-rated' || raw === 'newest') return raw;
  return 'most-reviewed';
}

export function LiveIndexView({
  initialQuery = '',
  initialCategory = '',
  initialSubCategory = '',
  initialBrand = '',
  initialScope = '',
  initialSort = '',
}: {
  initialQuery?: string;
  initialCategory?: string;
  initialSubCategory?: string;
  initialBrand?: string;
  initialScope?: string;
  initialSort?: string;
}) {
  const router = useRouter();
  const searchWrapRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const {
    user,
    isAdmin,
    signInWithGoogle,
    authBusy,
    items,
    businesses,
    myBusinessProfile,
    siteAds,
    categories,
    subCategoriesMap,
    brands,
    loadingData,
    dataError,
  } = useFirebase();

  const allKnownBrands = useMemo(() => {
    const list: string[] = [];
    const seen = new Set<string>();
    for (const b of brands) {
      const clean = b.trim();
      if (!clean) continue;
      const lower = clean.toLowerCase();
      if (!seen.has(lower)) {
        seen.add(lower);
        list.push(clean);
      }
    }
    for (const it of items) {
      const clean = (it.brand || '').trim();
      if (!clean) continue;
      const lower = clean.toLowerCase();
      if (!seen.has(lower)) {
        seen.add(lower);
        list.push(clean);
      }
    }
    return list;
  }, [brands, items]);

  const resolvedInitialCat: ItemCategory | 'All' = categories.includes(initialCategory)
    ? initialCategory
    : 'All';
  const resolvedInitialSub =
    resolvedInitialCat !== 'All' &&
    (subCategoriesMap[resolvedInitialCat] || []).includes(initialSubCategory)
      ? initialSubCategory
      : 'All';
  const resolvedInitialBrand = (() => {
    const raw = initialBrand.trim();
    if (!raw) return 'All';
    const match = allKnownBrands.find((b) => b.toLowerCase() === raw.toLowerCase());
    return match || raw;
  })();
  const resolvedInitialScope = resolveInitialScope(initialScope);
  const resolvedInitialSort = resolveInitialSort(initialSort);

  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<PageSizeOption>(10);
  const [indexScope, setIndexScope] = useState<LiveIndexScope>(resolvedInitialScope);
  const [sortBy, setSortBy] = useState<LiveIndexSortOption>(resolvedInitialSort);
  const [liveDropdownOpen, setLiveDropdownOpen] = useState(false);

  const [searchQuery, setSearchQuery] = useState(initialQuery);
  const [prevInitQuery, setPrevInitQuery] = useState(initialQuery);
  if (initialQuery !== prevInitQuery) {
    setPrevInitQuery(initialQuery);
    setSearchQuery(initialQuery);
    setCurrentPage(1);
  }

  const [selectedCategory, setSelectedCategory] = useState<ItemCategory | 'All'>(
    resolvedInitialCat
  );
  const [selectedSubCategory, setSelectedSubCategory] = useState<string>(resolvedInitialSub);
  const [selectedPersonGroup, setSelectedPersonGroup] = useState<string>('All');
  const [selectedPersonCountry, setSelectedPersonCountry] = useState<string>('All');
  const [selectedBrand, setSelectedBrand] = useState<string>(resolvedInitialBrand);
  const [prevRouteKey, setPrevRouteKey] = useState(
    `${resolvedInitialCat}::${resolvedInitialSub}::${resolvedInitialBrand}::${resolvedInitialScope}::${resolvedInitialSort}`
  );
  const currentRouteKey = `${resolvedInitialCat}::${resolvedInitialSub}::${resolvedInitialBrand}::${resolvedInitialScope}::${resolvedInitialSort}`;
  if (currentRouteKey !== prevRouteKey) {
    setPrevRouteKey(currentRouteKey);
    setSelectedCategory(resolvedInitialCat);
    setSelectedSubCategory(resolvedInitialSub);
    setSelectedPersonGroup('All');
    setSelectedPersonCountry('All');
    setSelectedBrand(resolvedInitialBrand);
    setIndexScope(resolvedInitialScope);
    setSortBy(resolvedInitialSort);
    setCurrentPage(1);
  }

  const [showAddForm, setShowAddForm] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [addPanelMode, setAddPanelMode] = useState<AddItemMode>('single');

  useEffect(() => {
    if (!liveDropdownOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLiveDropdownOpen(false);
    };
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      if (searchWrapRef.current && !searchWrapRef.current.contains(e.target as Node)) {
        setLiveDropdownOpen(false);
      }
    };
    document.addEventListener('keydown', handleKey);
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    return () => {
      document.removeEventListener('keydown', handleKey);
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
    };
  }, [liveDropdownOpen]);

  const normalizedQuery = normalizeLookupName(searchQuery);

  const exactMatch = useMemo(() => {
    if (!normalizedQuery) return null;
    return (
      items.find(
        (item) =>
          item.nameLower === normalizedQuery ||
          normalizeLookupName(item.name) === normalizedQuery
      ) ?? null
    );
  }, [items, normalizedQuery]);

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { All: items.length };
    for (const cat of categories) counts[cat] = 0;
    for (const item of items) {
      counts[item.category] = (counts[item.category] || 0) + 1;
    }
    return counts;
  }, [items, categories]);

  const featuredAllCat: ItemCategory = categories.includes('Product')
    ? 'Product'
    : categories[0] || 'Product';

  const subCategoryCounts = useMemo(() => {
    const targetCat: ItemCategory =
      selectedCategory === 'All' ? featuredAllCat : selectedCategory;
    const counts: Record<string, number> = {};
    for (const sub of subCategoriesMap[targetCat] || []) {
      counts[sub] = 0;
    }
    for (const item of items) {
      if (item.category === targetCat && item.subCategory) {
        counts[item.subCategory] = (counts[item.subCategory] || 0) + 1;
      }
    }
    return counts;
  }, [items, selectedCategory, featuredAllCat, subCategoriesMap]);

  const quickFeaturedSubCategories = useMemo(() => {
    const liveSubs = subCategoriesMap[featuredAllCat] || [];
    if (featuredAllCat === 'Product') {
      const preferred = FEATURED_PRODUCT_SUBCATEGORIES.filter((s) => liveSubs.includes(s));
      const extras = liveSubs.filter(
        (s) => !(FEATURED_PRODUCT_SUBCATEGORIES as readonly string[]).includes(s)
      );
      return [...preferred, ...extras].slice(0, 8);
    }
    return liveSubs.slice(0, 8);
  }, [featuredAllCat, subCategoriesMap]);

  const brandCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const b of allKnownBrands) counts[b] = 0;
    for (const item of items) {
      if (selectedCategory !== 'All' && item.category !== selectedCategory) continue;
      if (selectedSubCategory !== 'All' && item.subCategory !== selectedSubCategory) continue;
      if (!item.brand) continue;
      const canonical =
        allKnownBrands.find((b) => b.toLowerCase() === item.brand.toLowerCase()) ||
        item.brand;
      counts[canonical] = (counts[canonical] || 0) + 1;
    }
    return counts;
  }, [items, allKnownBrands, selectedCategory, selectedSubCategory]);

  const orderedBrandsForFilter = useMemo(() => {
    return [...allKnownBrands].sort((a, b) => {
      const diff = (brandCounts[b] || 0) - (brandCounts[a] || 0);
      if (diff !== 0) return diff;
      return allKnownBrands.indexOf(a) - allKnownBrands.indexOf(b);
    });
  }, [allKnownBrands, brandCounts]);

  const personSubGroups = useMemo(
    () => getPersonSubCategoryGroups(subCategoriesMap['Person'] || []),
    [subCategoriesMap]
  );

  const personGroupCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const grp of personSubGroups) counts[grp.label] = 0;
    for (const item of items) {
      if (item.category !== 'Person' || !item.subCategory) continue;
      const lowerSub = item.subCategory.toLowerCase();
      for (const grp of personSubGroups) {
        if (grp.items.some((s) => s.toLowerCase() === lowerSub)) {
          counts[grp.label] = (counts[grp.label] || 0) + 1;
        }
      }
    }
    return counts;
  }, [items, personSubGroups]);

  const activePersonGroupObj = useMemo(() => {
    if (selectedCategory !== 'Person') return null;
    if (selectedPersonGroup !== 'All') {
      return personSubGroups.find((g) => g.label === selectedPersonGroup) || null;
    }
    if (selectedSubCategory !== 'All') {
      return (
        personSubGroups.find((g) =>
          g.items.some((s) => s.toLowerCase() === selectedSubCategory.toLowerCase())
        ) || null
      );
    }
    return null;
  }, [selectedCategory, selectedPersonGroup, selectedSubCategory, personSubGroups]);

  const personCountriesList = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const item of items) {
      if (item.category === 'Person' && item.country) {
        counts[item.country] = (counts[item.country] || 0) + 1;
      }
    }
    return Object.entries(counts)
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([country, count]) => ({ country, count }));
  }, [items]);

  const filteredItems = useMemo(() => {
    if (indexScope === 'businesses') return [];

    const activeGroupLowerSet =
      selectedCategory === 'Person' &&
      selectedSubCategory === 'All' &&
      selectedPersonGroup !== 'All'
        ? new Set(
            (
              personSubGroups.find((g) => g.label === selectedPersonGroup)?.items || []
            ).map((s) => s.toLowerCase())
          )
        : null;

    return items.filter((item) => {
      if (selectedCategory !== 'All' && item.category !== selectedCategory) return false;
      if (selectedSubCategory !== 'All' && item.subCategory !== selectedSubCategory) {
        return false;
      }
      if (
        activeGroupLowerSet &&
        !activeGroupLowerSet.has((item.subCategory || '').toLowerCase())
      ) {
        return false;
      }
      if (
        selectedCategory === 'Person' &&
        selectedPersonCountry !== 'All' &&
        item.country.toLowerCase() !== selectedPersonCountry.toLowerCase()
      ) {
        return false;
      }
      if (
        selectedBrand !== 'All' &&
        item.brand.toLowerCase() !== selectedBrand.toLowerCase()
      ) {
        return false;
      }
      if (!normalizedQuery) return true;
      return (
        item.nameLower.includes(normalizedQuery) ||
        item.brand.toLowerCase().includes(normalizedQuery) ||
        item.country.toLowerCase().includes(normalizedQuery) ||
        item.category.toLowerCase().includes(normalizedQuery) ||
        item.subCategory.toLowerCase().includes(normalizedQuery) ||
        item.description.toLowerCase().includes(normalizedQuery) ||
        item.createdByName.toLowerCase().includes(normalizedQuery)
      );
    });
  }, [
    items,
    indexScope,
    selectedCategory,
    selectedSubCategory,
    selectedPersonGroup,
    selectedPersonCountry,
    personSubGroups,
    selectedBrand,
    normalizedQuery,
  ]);

  const filteredBusinessesForIndex = useMemo(() => {
    if (indexScope === 'items') return [];
    if (
      indexScope === 'all' &&
      !normalizedQuery &&
      (selectedCategory !== 'All' || selectedBrand !== 'All')
    ) {
      return [];
    }

    return businesses.filter((b) => {
      if (!normalizedQuery) return true;
      const hay = `${b.name} ${b.ownerName} ${b.category} ${b.services.join(' ')} ${b.city} ${b.address} ${b.description} ${b.website} ${b.additionalWebsites.join(' ')}`.toLowerCase();
      return hay.includes(normalizedQuery);
    });
  }, [businesses, indexScope, normalizedQuery, selectedCategory, selectedBrand]);

  const {
    topSponsoredEntries,
    combinedLiveEntries,
    instantLiveEntries,
    matchingOwnProfile,
  } = useMemo(
    () =>
      buildUnifiedLiveIndex({
        items,
        businesses,
        siteAds,
        filteredItems,
        filteredBusinesses: filteredBusinessesForIndex,
        myBusinessProfile,
        normalizedQuery,
        sortBy,
        indexScope,
      }),
    [
      items,
      businesses,
      siteAds,
      filteredItems,
      filteredBusinessesForIndex,
      myBusinessProfile,
      normalizedQuery,
      sortBy,
      indexScope,
    ]
  );

  const totalReviewsCount = useMemo(
    () =>
      items.reduce((sum, item) => sum + item.reviewCount, 0) +
      businesses.reduce((sum, biz) => sum + biz.reviewCount, 0),
    [items, businesses]
  );

  const totalPages = Math.max(1, Math.ceil(combinedLiveEntries.length / pageSize));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const pageStartIndex =
    combinedLiveEntries.length === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const pageEndIndex = Math.min(safePage * pageSize, combinedLiveEntries.length);

  const paginatedLiveEntries = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return combinedLiveEntries.slice(start, start + pageSize);
  }, [combinedLiveEntries, safePage, pageSize]);

  const scrollToResults = () => {
    document
      .getElementById('live-index-results')
      ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const navigateToResultsPage = (overrideQuery?: string) => {
    const params = new URLSearchParams();
    const q = (overrideQuery ?? searchQuery).trim();
    if (q) params.set('q', q);
    if (indexScope !== 'all') params.set('scope', indexScope);
    if (sortBy !== 'most-reviewed') params.set('sort', sortBy);
    if (selectedCategory !== 'All') params.set('cat', selectedCategory);
    if (selectedSubCategory !== 'All') params.set('sub', selectedSubCategory);
    if (selectedBrand !== 'All') params.set('brand', selectedBrand);
    setLiveDropdownOpen(false);
    const qs = params.toString();
    router.push(qs ? `/live-index/results?${qs}` : '/live-index/results');
  };

  const handleSearchFormSubmit = (e: FormEvent) => {
    e.preventDefault();
    navigateToResultsPage();
  };

  const handlePageChange = (nextPage: number) => {
    const clamped = Math.min(Math.max(1, nextPage), totalPages);
    setCurrentPage(clamped);
    const el = document.getElementById('live-index-results');
    if (el) {
      const rect = el.getBoundingClientRect();
      if (rect.top < -40 || rect.top > window.innerHeight * 0.55) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  };

  const handlePageSizeChange = (nextSize: PageSizeOption) => {
    setPageSize(nextSize);
    setCurrentPage(1);
  };

  const shouldOfferAddOnSpot =
    showAddForm ||
    (normalizedQuery.length >= 2 &&
      !exactMatch &&
      filteredBusinessesForIndex.length === 0);

  return (
    <div className="min-h-screen flex flex-col">
      <SiteHeader />

      {/* Top Dark Live Index Header & Instant Search */}
      <section className="contour-dark-bg text-white py-8 sm:py-12 border-b border-white/10">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-slate-300 hover:text-[#EDE722] transition-colors"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              <span>Back to Home</span>
            </Link>

            <div className="text-xs font-bold text-slate-300 tabular-nums">
              {items.length} Items · {businesses.length} Businesses · {totalReviewsCount} Ratings
            </div>
          </div>

          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="space-y-2 max-w-2xl">
              <div className="text-xs font-extrabold uppercase tracking-widest text-[#16B59C]">
                Unified Community Directory
              </div>
              <h1 className="font-display text-4xl sm:text-6xl font-extrabold italic uppercase leading-[0.94] tracking-tight [text-wrap:balance]">
                Live Index
              </h1>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                Search all items, brands, businesses, and profiles live as you type — 10 results per page with top 2–3 Sponsored picks first just like Google.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setAddPanelMode('single');
                  setShowAddForm((prev) => !prev);
                }}
                className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-lg bg-[#EDE722] text-[#08141E] text-xs font-extrabold uppercase tracking-wider hover:bg-[#F5F049] transition-colors whitespace-nowrap"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>{showAddForm ? 'Hide Add Form' : 'Add Item'}</span>
              </button>
              <Link
                href="/businesses"
                className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-lg bg-[#102233] border border-white/20 text-white text-xs font-bold uppercase tracking-wider hover:border-[#16B59C] hover:text-[#16B59C] transition-colors whitespace-nowrap"
              >
                <MapPin className="w-4 h-4 text-[#16B59C]" aria-hidden="true" />
                <span>Business Map</span>
              </Link>
            </div>
          </div>

          {/* Primary Instant Live Search Box + Scope Switcher */}
          <div className="space-y-3">
            <div ref={searchWrapRef} className="relative max-w-3xl">
              <form
                onSubmit={handleSearchFormSubmit}
                className="flex items-stretch gap-2 bg-white rounded-xl p-1.5 shadow-xl"
              >
                <div className="flex-1 flex items-center gap-3 px-3 min-w-0">
                  <Search className="w-5 h-5 text-[#0E948C] shrink-0" aria-hidden="true" />
                  <input
                    ref={searchInputRef}
                    id="live-index-page-search"
                    type="search"
                    value={searchQuery}
                    onFocus={() => {
                      if (searchQuery.trim().length > 0) setLiveDropdownOpen(true);
                    }}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSearchQuery(val);
                      setCurrentPage(1);
                      setLiveDropdownOpen(val.trim().length > 0);
                    }}
                    aria-label="Search all items, businesses, and business profiles live"
                    placeholder="Type to search live: items, brands, phones, businesses, or profiles..."
                    className="w-full min-h-[44px] bg-transparent text-sm sm:text-base font-medium text-[#08141E] placeholder:text-[#6B7280] focus:outline-none"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        setLiveDropdownOpen(false);
                        setCurrentPage(1);
                      }}
                      aria-label="Clear Live Index search"
                      className="min-w-[36px] min-h-[36px] rounded-md flex items-center justify-center text-[#5A606B] hover:text-[#08141E]"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
                <button
                  type="submit"
                  className="min-h-[44px] px-4 sm:px-5 rounded-lg bg-[#08141E] text-[#EDE722] text-xs font-extrabold uppercase tracking-wider hover:bg-[#13293D] transition-colors whitespace-nowrap shrink-0 flex items-center gap-2"
                >
                  <span>Results</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </form>

              {/* Instant Live Results Dropdown */}
              <AnimatePresence>
                {liveDropdownOpen && normalizedQuery.length > 0 && (
                  <motion.div
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 6 }}
                    transition={{ duration: 0.14 }}
                    role="region"
                    aria-live="polite"
                    aria-label="Instant live search results"
                    className="absolute left-0 right-0 top-full mt-2 z-50 bg-white text-[#08141E] rounded-2xl border-2 border-[#08141E] shadow-2xl overflow-hidden"
                  >
                    <div className="px-4 py-2.5 bg-[#08141E] text-white flex items-center justify-between gap-2 text-[11px] font-extrabold uppercase tracking-wider">
                      <span className="truncate text-[#EDE722]">
                        Live Search · {instantLiveEntries.length + (matchingOwnProfile ? 1 : 0)}{' '}
                        Instant Matches
                      </span>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => navigateToResultsPage()}
                          className="text-[#16B59C] hover:underline whitespace-nowrap"
                        >
                          Open Results Page →
                        </button>
                        <button
                          type="button"
                          onClick={() => setLiveDropdownOpen(false)}
                          aria-label="Close live results"
                          className="w-6 h-6 rounded bg-white/10 hover:bg-white/20 flex items-center justify-center"
                        >
                          <X className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    <div className="max-h-[60vh] overflow-y-auto divide-y divide-[#F0EFE7]">
                      {matchingOwnProfile && (
                        <Link
                          href="/profile"
                          onClick={() => setLiveDropdownOpen(false)}
                          className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-[#FAF9F5] transition-colors"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="w-9 h-9 rounded-lg bg-[#08141E] text-[#EDE722] flex items-center justify-center shrink-0">
                              <UserCheck className="w-4 h-4" aria-hidden="true" />
                            </span>
                            <div className="min-w-0">
                              <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#0E948C]">
                                Your Business Profile
                              </div>
                              <div className="font-bold text-sm text-[#08141E] truncate">
                                {matchingOwnProfile.displayName}
                              </div>
                            </div>
                          </div>
                          <ArrowRight className="w-4 h-4 text-[#08141E] shrink-0" aria-hidden="true" />
                        </Link>
                      )}

                      {instantLiveEntries.length > 0 ? (
                        instantLiveEntries.map((entry) => {
                          if (entry.kind === 'ad') {
                            const dest = sanitizeAdDestinationUrl(entry.ad.targetUrl);
                            const href = dest.url || '/ads';
                            return (
                              <Link
                                key={entry.uid}
                                href={href}
                                onClick={() => setLiveDropdownOpen(false)}
                                className="flex items-center justify-between gap-3 px-4 py-3 bg-[#FFFDF2] hover:bg-[#FEF9D7] transition-colors"
                              >
                                <div className="flex items-center gap-3 min-w-0">
                                  <span className="w-9 h-9 rounded-lg bg-[#08141E] text-[#EDE722] flex items-center justify-center shrink-0">
                                    <Megaphone className="w-4 h-4" aria-hidden="true" />
                                  </span>
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider">
                                      <span className="px-1.5 py-0.5 rounded bg-[#08141E] text-[#EDE722]">
                                        Sponsored
                                      </span>
                                      <span className="text-[#0E948C] truncate">
                                        {entry.ad.eyebrow || 'Featured'}
                                      </span>
                                    </div>
                                    <div className="font-bold text-sm text-[#08141E] truncate">
                                      {entry.ad.title}
                                    </div>
                                  </div>
                                </div>
                                <ArrowRight className="w-4 h-4 text-[#08141E] shrink-0" aria-hidden="true" />
                              </Link>
                            );
                          }

                          if (entry.kind === 'business') {
                            const b = entry.business;
                            return (
                              <Link
                                key={entry.uid}
                                href={`/businesses/${b.id}`}
                                onClick={() => setLiveDropdownOpen(false)}
                                className={`flex items-center justify-between gap-3 px-4 py-3 transition-colors ${
                                  entry.isSponsored
                                    ? 'bg-[#FFFDF2] hover:bg-[#FEF9D7]'
                                    : 'hover:bg-[#FAF9F5]'
                                }`}
                              >
                                <div className="flex items-center gap-3 min-w-0">
                                  <span
                                    className={`w-9 h-9 rounded-lg bg-gradient-to-br ${getBusinessCategoryTheme(b.category).gradient} text-white flex items-center justify-center shrink-0`}
                                  >
                                    <BusinessCategoryIcon category={b.category} className="w-4 h-4" />
                                  </span>
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider truncate">
                                      {entry.isSponsored ? (
                                        <span className="px-1.5 py-0.5 rounded bg-[#08141E] text-[#EDE722] shrink-0">
                                          Sponsored
                                        </span>
                                      ) : (
                                        <span className="text-[#0E948C] shrink-0">Business</span>
                                      )}
                                      <span className="text-[#5A606B] truncate">
                                        {b.category}
                                        {b.city ? ` · ${b.city}` : ''}
                                        {b.listingMode === 'profile' && b.ownerName
                                          ? ` · ${b.ownerName}`
                                          : ''}
                                      </span>
                                    </div>
                                    <div className="font-bold text-sm text-[#08141E] truncate">
                                      {b.name}
                                    </div>
                                  </div>
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                  <span className="text-xs font-extrabold tabular-nums text-[#08141E]">
                                    {b.reviewCount > 0 ? `${b.averageRating.toFixed(1)}/7` : 'New'}
                                  </span>
                                  <ArrowRight className="w-4 h-4 text-[#5A606B]" aria-hidden="true" />
                                </div>
                              </Link>
                            );
                          }

                          const it = entry.item;
                          const theme = getCategoryTheme(it.category);
                          return (
                            <Link
                              key={entry.uid}
                              href={`/items/${it.id}`}
                              onClick={() => setLiveDropdownOpen(false)}
                              className={`flex items-center justify-between gap-3 px-4 py-3 transition-colors ${
                                entry.isSponsored
                                  ? 'bg-[#FFFDF2] hover:bg-[#FEF9D7]'
                                  : 'hover:bg-[#FAF9F5]'
                              }`}
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <span
                                  className={`w-9 h-9 rounded-lg bg-gradient-to-br ${theme.gradient} text-white flex items-center justify-center shrink-0`}
                                >
                                  <CategoryIcon category={it.category} className="w-4 h-4" />
                                </span>
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider truncate">
                                    {entry.isSponsored ? (
                                      <span className="px-1.5 py-0.5 rounded bg-[#08141E] text-[#EDE722] shrink-0">
                                        Sponsored
                                      </span>
                                    ) : (
                                      <span className="text-[#1A5CFF] shrink-0">Item</span>
                                    )}
                                    <span className="text-[#5A606B] truncate">
                                      {it.brand ? `${it.brand} · ` : ''}
                                      {it.category === 'Person' && it.country
                                        ? `${it.country} · `
                                        : ''}
                                      {it.category}
                                      {it.subCategory ? ` › ${it.subCategory}` : ''}
                                    </span>
                                  </div>
                                  <div className="font-bold text-sm text-[#08141E] truncate">
                                    {it.name}
                                  </div>
                                </div>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                <span className="text-xs font-extrabold tabular-nums text-[#08141E]">
                                  {it.reviewCount > 0 ? `${it.averageRating.toFixed(1)}/7` : 'New'}
                                </span>
                                <ArrowRight className="w-4 h-4 text-[#5A606B]" aria-hidden="true" />
                              </div>
                            </Link>
                          );
                        })
                      ) : !matchingOwnProfile ? (
                        <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="text-xs text-[#4B525C]">
                            No items or business profiles match &ldquo;{searchQuery.trim()}&rdquo; yet.
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setLiveDropdownOpen(false);
                              setAddPanelMode('single');
                              setShowAddForm(true);
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#EDE722] text-[#08141E] text-xs font-extrabold uppercase tracking-wider whitespace-nowrap self-start sm:self-auto"
                          >
                            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Add &ldquo;{searchQuery.trim()}&rdquo;</span>
                          </button>
                        </div>
                      ) : null}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Scope Filter Tabs + Filters Toggle in Hero */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div
                role="tablist"
                aria-label="Live Index scope"
                className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#102233] rounded-xl border border-white/15"
              >
                {(
                  [
                    { id: 'all', label: `All (${items.length + businesses.length})` },
                    { id: 'items', label: `Items (${items.length})` },
                    {
                      id: 'businesses',
                      label: `Businesses & Profiles (${businesses.length})`,
                    },
                  ] as const
                ).map((tab) => {
                  const active = indexScope === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => {
                        setIndexScope(tab.id);
                        setCurrentPage(1);
                      }}
                      className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-[11px] font-extrabold uppercase tracking-wider transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-[#EDE722] text-[#08141E]'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => setShowFilters((prev) => !prev)}
                aria-expanded={showFilters}
                className={`inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 rounded-xl text-xs font-extrabold uppercase tracking-wider border transition-colors whitespace-nowrap shrink-0 ${
                  showFilters ||
                  selectedCategory !== 'All' ||
                  selectedSubCategory !== 'All' ||
                  selectedPersonGroup !== 'All' ||
                  selectedPersonCountry !== 'All' ||
                  selectedBrand !== 'All' ||
                  sortBy !== 'most-reviewed'
                    ? 'bg-[#EDE722] text-[#08141E] border-[#EDE722]'
                    : 'bg-[#102233] text-white border-white/20 hover:border-[#EDE722] hover:text-[#EDE722]'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{showFilters ? 'Hide Filters' : 'Filters'}</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Main Live Index Directory */}
      <main id="live-index-results" className="flex-1 contour-light-bg py-8 sm:py-12">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 space-y-6">
          {/* Collapsible Category, Sub-Category, Person Group & Brand Filter Card (Hidden by Default) */}
          {showFilters && (
          <div
            className="bg-white rounded-2xl border border-[#E2E0D4] p-4 sm:p-5 space-y-4"
            aria-label="Filter Live Index"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <span className="font-extrabold uppercase tracking-wider text-[#0E948C]">
                  Browse Categories
                </span>
                <span className="text-[#5A606B] font-semibold tabular-nums">
                  {items.length} items · {businesses.length} businesses
                </span>
                {isAdmin && (
                  <Link
                    href="/ads?tab=categories"
                    className="px-2.5 py-0.5 rounded bg-[#08141E] text-[#EDE722] text-[10px] font-extrabold uppercase tracking-wider hover:bg-[#13293D] transition-colors"
                  >
                    Manage Categories &amp; Brands
                  </Link>
                )}
              </div>

              <div className="inline-flex items-center gap-1 p-1 bg-[#F4F3EC] rounded-lg border border-[#E2E0D4] self-start sm:self-auto">
                {(
                  [
                    { id: 'most-reviewed', label: 'Most Reviewed' },
                    { id: 'highest-rated', label: 'Top Rated' },
                    { id: 'newest', label: 'Newest' },
                  ] as const
                ).map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => {
                      setSortBy(option.id);
                      setCurrentPage(1);
                    }}
                    className={`min-h-[32px] px-3 py-1 rounded-md text-[11px] font-extrabold uppercase tracking-wider transition-colors whitespace-nowrap ${
                      sortBy === option.id
                        ? 'bg-[#08141E] text-[#EDE722]'
                        : 'text-[#4B525C] hover:text-[#08141E]'
                    }`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-start gap-3 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => {
                  setAddPanelMode('single');
                  setShowAddForm(true);
                }}
                className="flex flex-col items-center gap-1.5 w-[74px] shrink-0 group"
              >
                <span className="w-16 h-16 rounded-xl bg-[#08141E] border-2 border-[#EDE722] text-[#EDE722] flex flex-col items-center justify-center group-hover:scale-[1.03] transition-transform">
                  <Plus className="w-5 h-5" aria-hidden="true" />
                  <span className="text-[9px] font-extrabold uppercase mt-0.5">Add</span>
                </span>
                <span className="text-[11px] font-bold text-[#08141E] truncate w-full text-center">
                  New Item
                </span>
              </button>

              {isAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    setAddPanelMode('json');
                    setShowAddForm(true);
                  }}
                  className="flex flex-col items-center gap-1.5 w-[74px] shrink-0 group"
                >
                  <span className="w-16 h-16 rounded-xl bg-[#0E948C] border-2 border-[#08141E] text-white flex flex-col items-center justify-center group-hover:scale-[1.03] transition-transform">
                    <Code2 className="w-5 h-5" aria-hidden="true" />
                    <span className="text-[9px] font-extrabold uppercase mt-0.5">JSON</span>
                  </span>
                  <span className="text-[11px] font-bold text-[#08141E] truncate w-full text-center">
                    Import JSON
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  if (indexScope === 'businesses') setIndexScope('all');
                  setSelectedCategory('All');
                  setSelectedSubCategory('All');
                  setSelectedPersonGroup('All');
                  setCurrentPage(1);
                }}
                className="flex flex-col items-center gap-1.5 w-[74px] shrink-0 group"
              >
                <span
                  className={`w-16 h-16 rounded-xl flex flex-col items-center justify-center border-2 transition-all ${
                    selectedCategory === 'All'
                      ? 'bg-[#EDE722] border-[#08141E] text-[#08141E] scale-[1.03]'
                      : 'bg-[#F4F3EC] border-[#D6D3C4] text-[#08141E] group-hover:border-[#08141E]'
                  }`}
                >
                  <span className="font-display text-lg font-extrabold italic leading-none">
                    ALL
                  </span>
                  <span className="text-[10px] font-bold tabular-nums mt-0.5">
                    {categoryCounts.All || 0}
                  </span>
                </span>
                <span className="text-[11px] font-bold text-[#08141E] truncate w-full text-center">
                  All Items
                </span>
              </button>

              {categories.map((cat) => {
                const theme = getCategoryTheme(cat);
                const active = selectedCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => {
                      if (indexScope === 'businesses') setIndexScope('all');
                      setSelectedCategory(cat);
                      setSelectedSubCategory('All');
                      setSelectedPersonGroup('All');
                      setSelectedPersonCountry('All');
                      setCurrentPage(1);
                    }}
                    className="flex flex-col items-center gap-1.5 w-[78px] shrink-0 group"
                  >
                    <span
                      className={`w-16 h-16 rounded-xl bg-gradient-to-br ${theme.gradient} text-white flex flex-col items-center justify-center border-2 transition-all ${
                        active
                          ? 'border-[#08141E] ring-2 ring-[#EDE722] scale-[1.03]'
                          : 'border-transparent group-hover:border-[#08141E]'
                      }`}
                    >
                      <CategoryIcon category={cat} className="w-5 h-5" />
                      <span className="text-[10px] font-extrabold tabular-nums mt-1 opacity-90">
                        {categoryCounts[cat] || 0}
                      </span>
                    </span>
                    <span
                      className={`text-[11px] truncate w-full text-center ${
                        active ? 'font-extrabold text-[#08141E]' : 'font-semibold text-[#4B525C]'
                      }`}
                    >
                      {cat}
                    </span>
                  </button>
                );
              })}
            </div>

            {selectedCategory === 'Person' ? (
              <div className="pt-3 border-t border-[#F0EFE7] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[10px] font-extrabold uppercase tracking-widest text-[#0E948C]">
                    Person Categories ({personSubGroups.length} Fields ·{' '}
                    {(subCategoriesMap['Person'] || []).length} Roles):
                  </span>
                  <select
                    aria-label="Jump directly to any person profession"
                    value={selectedSubCategory}
                    onChange={(e) => {
                      const nextSub = e.target.value;
                      setSelectedSubCategory(nextSub);
                      if (nextSub === 'All') {
                        setSelectedPersonGroup('All');
                      } else {
                        const matchedGrp = personSubGroups.find((g) =>
                          g.items.includes(nextSub)
                        );
                        if (matchedGrp) setSelectedPersonGroup(matchedGrp.label);
                      }
                      setCurrentPage(1);
                    }}
                    className="min-h-[34px] px-2.5 py-1 rounded-lg border border-[#D6D3C4] bg-[#FAF9F5] text-[11px] font-bold text-[#08141E] focus:outline-none focus:border-[#08141E]"
                  >
                    <option value="All">All Person Roles ({categoryCounts['Person'] || 0})</option>
                    {personSubGroups.map((grp) => (
                      <optgroup key={grp.label} label={grp.label}>
                        {grp.items.map((sub) => {
                          const cnt = subCategoryCounts[sub] || 0;
                          return (
                            <option key={`${grp.label}-${sub}`} value={sub}>
                              {sub}
                              {cnt > 0 ? ` (${cnt})` : ''}
                            </option>
                          );
                        })}
                      </optgroup>
                    ))}
                  </select>
                  {personCountriesList.length > 0 && (
                    <select
                      aria-label="Filter person results by country"
                      value={selectedPersonCountry}
                      onChange={(e) => {
                        setSelectedPersonCountry(e.target.value);
                        setCurrentPage(1);
                      }}
                      className="min-h-[34px] px-2.5 py-1 rounded-lg border border-[#D6D3C4] bg-[#FAF9F5] text-[11px] font-bold text-[#08141E] focus:outline-none focus:border-[#08141E]"
                    >
                      <option value="All">
                        All Countries ({categoryCounts['Person'] || 0})
                      </option>
                      {personCountriesList.map((entry) => (
                        <option key={entry.country} value={entry.country}>
                          {entry.country} ({entry.count})
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedPersonGroup('All');
                      setSelectedSubCategory('All');
                      setCurrentPage(1);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-[11px] font-extrabold transition-colors border ${
                      selectedPersonGroup === 'All' && selectedSubCategory === 'All'
                        ? 'bg-[#08141E] text-[#EDE722] border-[#08141E]'
                        : 'bg-[#FAF9F5] text-[#26323F] border-[#E2E0D4] hover:border-[#08141E]'
                    }`}
                  >
                    All Person ({categoryCounts['Person'] || 0})
                  </button>
                  {personSubGroups.map((grp, idx) => {
                    const active = activePersonGroupObj?.label === grp.label;
                    const cnt = personGroupCounts[grp.label] || 0;
                    return (
                      <button
                        key={grp.label}
                        type="button"
                        onClick={() => {
                          if (active && selectedSubCategory === 'All') {
                            setSelectedPersonGroup('All');
                          } else {
                            setSelectedPersonGroup(grp.label);
                            setSelectedSubCategory('All');
                          }
                          setCurrentPage(1);
                        }}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-colors border ${
                          active
                            ? 'bg-[#08141E] text-[#EDE722] border-[#08141E]'
                            : 'bg-[#FAF9F5] text-[#26323F] border-[#E2E0D4] hover:border-[#08141E]'
                        }`}
                      >
                        {idx + 1}. {grp.label}
                        {cnt > 0 ? ` (${cnt})` : ''}
                      </button>
                    );
                  })}
                </div>

                {activePersonGroupObj && (
                  <div className="rounded-xl bg-[#FAF9F5] border border-[#E2E0D4] p-3 flex flex-wrap items-center gap-1.5">
                    <span className="text-[10px] font-extrabold uppercase tracking-widest text-[#08141E] mr-1">
                      {activePersonGroupObj.label}:
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedPersonGroup(activePersonGroupObj.label);
                        setSelectedSubCategory('All');
                        setCurrentPage(1);
                      }}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-extrabold transition-colors border ${
                        selectedSubCategory === 'All'
                          ? 'bg-[#0E948C] text-white border-[#0E948C]'
                          : 'bg-white text-[#26323F] border-[#D6D3C4] hover:border-[#08141E]'
                      }`}
                    >
                      All {activePersonGroupObj.label} (
                      {personGroupCounts[activePersonGroupObj.label] || 0})
                    </button>
                    {activePersonGroupObj.items.map((sub) => {
                      const active = selectedSubCategory === sub;
                      const cnt = subCategoryCounts[sub] || 0;
                      return (
                        <button
                          key={`${activePersonGroupObj.label}-${sub}`}
                          type="button"
                          onClick={() => {
                            setSelectedPersonGroup(activePersonGroupObj.label);
                            setSelectedSubCategory(active ? 'All' : sub);
                            setCurrentPage(1);
                          }}
                          className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors border ${
                            active
                              ? 'bg-[#08141E] text-[#EDE722] border-[#08141E]'
                              : 'bg-white text-[#26323F] border-[#D6D3C4] hover:border-[#08141E]'
                          }`}
                        >
                          {sub}
                          {cnt > 0 ? ` (${cnt})` : ''}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : (
              <div className="pt-3 border-t border-[#F0EFE7] flex flex-wrap items-center gap-2">
                <span className="text-[10px] font-extrabold uppercase tracking-widest text-[#0E948C] mr-1">
                  {selectedCategory === 'All'
                    ? `${featuredAllCat} Sub-Categories:`
                    : `${selectedCategory} Sub-Categories:`}
                </span>

                {selectedCategory !== 'All' ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedSubCategory('All');
                        setCurrentPage(1);
                      }}
                      className={`px-3 py-1.5 rounded-lg text-[11px] font-extrabold transition-colors border ${
                        selectedSubCategory === 'All'
                          ? 'bg-[#08141E] text-[#EDE722] border-[#08141E]'
                          : 'bg-[#FAF9F5] text-[#26323F] border-[#E2E0D4] hover:border-[#08141E]'
                      }`}
                    >
                      All {selectedCategory} ({categoryCounts[selectedCategory] || 0})
                    </button>
                    {(subCategoriesMap[selectedCategory] || []).map((sub) => {
                      const active = selectedSubCategory === sub;
                      const cnt = subCategoryCounts[sub] || 0;
                      return (
                        <button
                          key={sub}
                          type="button"
                          onClick={() => {
                            setSelectedSubCategory(active ? 'All' : sub);
                            setCurrentPage(1);
                          }}
                          className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-colors border ${
                            active
                              ? 'bg-[#08141E] text-[#EDE722] border-[#08141E]'
                              : 'bg-[#FAF9F5] text-[#26323F] border-[#E2E0D4] hover:border-[#08141E]'
                          }`}
                        >
                          {sub}
                          {cnt > 0 ? ` (${cnt})` : ''}
                        </button>
                      );
                    })}
                  </>
                ) : (
                  <>
                    {quickFeaturedSubCategories.map((sub) => {
                      const cnt = subCategoryCounts[sub] || 0;
                      return (
                        <button
                          key={sub}
                          type="button"
                          onClick={() => {
                            if (indexScope === 'businesses') setIndexScope('all');
                            setSelectedCategory(featuredAllCat);
                            setSelectedSubCategory(sub);
                            setSelectedPersonGroup('All');
                            setCurrentPage(1);
                          }}
                          className="px-3 py-1.5 rounded-lg text-[11px] font-bold bg-[#FAF9F5] text-[#26323F] border border-[#E2E0D4] hover:border-[#08141E] hover:bg-[#EDE722]/30 transition-colors"
                        >
                          {sub}
                          {cnt > 0 ? ` (${cnt})` : ''}
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      onClick={() => {
                        if (indexScope === 'businesses') setIndexScope('all');
                        setSelectedCategory(featuredAllCat);
                        setSelectedSubCategory('All');
                        setSelectedPersonGroup('All');
                        setCurrentPage(1);
                      }}
                      className="px-2.5 py-1.5 text-[11px] font-extrabold text-[#0E948C] hover:underline"
                    >
                      All {featuredAllCat} Sub-Categories →
                    </button>
                  </>
                )}
              </div>
            )}

            {allKnownBrands.length > 0 && (
              <div className="pt-3 border-t border-[#F0EFE7] flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5 flex-1 min-w-0">
                  <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-widest text-[#08141E] mr-1">
                    <Tag className="w-3 h-3 text-[#0E948C]" aria-hidden="true" />
                    <span>Brand:</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedBrand('All');
                      setCurrentPage(1);
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold transition-colors border ${
                      selectedBrand === 'All'
                        ? 'bg-[#08141E] text-[#EDE722] border-[#08141E]'
                        : 'bg-[#FAF9F5] text-[#26323F] border-[#E2E0D4] hover:border-[#08141E]'
                    }`}
                  >
                    All Brands
                  </button>
                  {orderedBrandsForFilter.slice(0, 10).map((brandName) => {
                    const active = selectedBrand.toLowerCase() === brandName.toLowerCase();
                    const cnt = brandCounts[brandName] || 0;
                    return (
                      <button
                        key={brandName}
                        type="button"
                        onClick={() => {
                          if (indexScope === 'businesses') setIndexScope('all');
                          setSelectedBrand(active ? 'All' : brandName);
                          setCurrentPage(1);
                        }}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors border ${
                          active
                            ? 'bg-[#08141E] text-[#EDE722] border-[#08141E]'
                            : 'bg-[#FAF9F5] text-[#26323F] border-[#E2E0D4] hover:border-[#08141E]'
                        }`}
                      >
                        {brandName}
                        {cnt > 0 ? ` (${cnt})` : ''}
                      </button>
                    );
                  })}
                </div>

                <div className="shrink-0">
                  <select
                    aria-label="Select a specific brand"
                    value={selectedBrand}
                    onChange={(e) => {
                      if (indexScope === 'businesses') setIndexScope('all');
                      setSelectedBrand(e.target.value);
                      setCurrentPage(1);
                    }}
                    className="min-h-[34px] px-2.5 py-1 rounded-lg border border-[#D6D3C4] bg-[#FAF9F5] text-[11px] font-bold text-[#08141E] focus:outline-none focus:border-[#08141E]"
                  >
                    <option value="All">All Brands ({allKnownBrands.length})</option>
                    {allKnownBrands.map((brandName) => {
                      const cnt = brandCounts[brandName] || 0;
                      return (
                        <option key={brandName} value={brandName}>
                          {brandName}
                          {cnt > 0 ? ` (${cnt})` : ''}
                        </option>
                      );
                    })}
                  </select>
                </div>
              </div>
            )}
          </div>
          )}

          {/* Sign-in / Account Strip */}
          <div className="bg-white rounded-xl border border-[#E2E0D4] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="w-8 h-8 rounded-full bg-[#EDE722] text-[#08141E] flex items-center justify-center shrink-0">
                <Star className="w-4 h-4 fill-current" aria-hidden="true" />
              </span>
              <p className="text-xs sm:text-sm font-medium text-[#26323F]">
                {user
                  ? `Signed in as ${user.displayName || 'Community Reviewer'}. Rate any item or business 1–7 stars.`
                  : 'Sign in with Google to add items, rate 1–7 stars, or open your free Business Profile.'}
              </p>
            </div>
            {user ? (
              <Link
                href="/profile"
                className="inline-flex items-center justify-center gap-2 min-h-[38px] px-4 py-1.5 rounded-lg bg-[#08141E] text-white text-xs font-bold uppercase tracking-wider hover:bg-[#13293D] transition-colors whitespace-nowrap shrink-0"
              >
                <Building2 className="w-3.5 h-3.5 text-[#EDE722]" aria-hidden="true" />
                <span>My Business Profile</span>
              </Link>
            ) : (
              <button
                type="button"
                disabled={authBusy}
                onClick={() => void signInWithGoogle()}
                className="inline-flex items-center justify-center gap-2 min-h-[38px] px-4 py-1.5 rounded-lg bg-[#08141E] text-white text-xs font-bold uppercase tracking-wider hover:bg-[#13293D] transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                <LogIn className="w-3.5 h-3.5 text-[#EDE722]" aria-hidden="true" />
                <span>{authBusy ? 'Signing in...' : 'Sign in'}</span>
              </button>
            )}
          </div>

          {/* Exact Match Banner */}
          {exactMatch && (
            <div className="bg-white rounded-2xl border-2 border-[#08141E] p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <AlertCircle className="w-5 h-5 text-[#0E948C] shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="space-y-0.5">
                    <div className="text-xs font-extrabold uppercase tracking-wider text-[#0E948C]">
                      Already Added — Showing Existing Item
                    </div>
                    <p className="text-sm text-[#3B424C]">
                      &ldquo;{exactMatch.name}&rdquo; is already published in the shared index. Open it below to view or submit a 1–7 star rating.
                    </p>
                  </div>
                </div>
                <Link
                  href={`/items/${exactMatch.id}`}
                  className="inline-flex items-center justify-center gap-2 min-h-[42px] px-5 py-2 rounded-lg bg-[#EDE722] text-[#08141E] text-xs font-extrabold uppercase tracking-wider hover:bg-[#F5F049] whitespace-nowrap shrink-0"
                >
                  <span>Open Existing Page</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
              <div className="max-w-md">
                <ItemCard item={exactMatch} />
              </div>
            </div>
          )}

          {/* Add Item / Admin JSON Form */}
          {shouldOfferAddOnSpot && (
            <AddItemPanel
              initialName={searchQuery.trim()}
              initialCategory={selectedCategory === 'All' ? featuredAllCat : selectedCategory}
              initialSubCategory={selectedSubCategory === 'All' ? '' : selectedSubCategory}
              initialBrand={selectedBrand === 'All' ? '' : selectedBrand}
              initialCountry={
                selectedCategory === 'Person' && selectedPersonCountry !== 'All'
                  ? selectedPersonCountry
                  : ''
              }
              initialMode={isAdmin ? addPanelMode : 'single'}
              existingExactMatch={exactMatch}
              onClose={() => {
                setShowAddForm(false);
                if (normalizedQuery && !exactMatch) {
                  setSearchQuery('');
                  setCurrentPage(1);
                }
              }}
              title={
                normalizedQuery && !exactMatch
                  ? `Can't find "${searchQuery.trim()}"? Add it now`
                  : 'Add Anything to Evereview'
              }
            />
          )}

          {/* Active Results Counter */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs font-bold uppercase tracking-wider text-[#5A606B] tabular-nums">
              {combinedLiveEntries.length > 0 ? (
                <>
                  Showing {pageStartIndex}–{pageEndIndex} of {combinedLiveEntries.length}{' '}
                  {combinedLiveEntries.length === 1 ? 'result' : 'results'}
                </>
              ) : (
                <>Showing 0 results</>
              )}
              {safePage === 1 && topSponsoredEntries.length > 0 && (
                <span className="text-[#08141E] ml-2">
                  · {topSponsoredEntries.length} Sponsored +{' '}
                  {Math.max(0, paginatedLiveEntries.length - topSponsoredEntries.length)} Organic
                </span>
              )}
              {selectedBrand !== 'All' ? ` from ${selectedBrand}` : ''}
              {selectedCategory !== 'All' ? ` in ${selectedCategory}` : ''}
              {selectedCategory === 'Person' &&
              selectedPersonGroup !== 'All' &&
              selectedSubCategory === 'All'
                ? ` › ${selectedPersonGroup}`
                : ''}
              {selectedSubCategory !== 'All' ? ` › ${selectedSubCategory}` : ''}
              {normalizedQuery ? ` matching "${searchQuery.trim()}"` : ''}
              {combinedLiveEntries.length > 0 && (
                <span className="text-[#0E948C] ml-2">
                  · Page {safePage} / {totalPages}
                </span>
              )}
            </div>

            <div className="flex items-center gap-3">
              {combinedLiveEntries.length > 0 && (
                <span className="hidden sm:inline-block text-[11px] font-semibold text-[#5A606B]">
                  Right-side dock: {pageSize} results/page
                </span>
              )}
              {(indexScope !== 'all' ||
                selectedCategory !== 'All' ||
                selectedSubCategory !== 'All' ||
                selectedPersonGroup !== 'All' ||
                selectedBrand !== 'All' ||
                normalizedQuery) && (
                <button
                  type="button"
                  onClick={() => {
                    setIndexScope('all');
                    setSelectedCategory('All');
                    setSelectedSubCategory('All');
                    setSelectedPersonGroup('All');
                    setSelectedBrand('All');
                    setSearchQuery('');
                    setLiveDropdownOpen(false);
                    setCurrentPage(1);
                  }}
                  className="text-xs font-extrabold text-[#0E948C] hover:underline"
                >
                  Clear Filters
                </button>
              )}
            </div>
          </div>

          {dataError && (
            <div
              role="alert"
              className="bg-[#E63928]/10 border border-[#E63928] text-[#9E1C10] rounded-xl p-4 text-sm font-medium"
            >
              Unable to load shared reviews right now: {dataError}
            </div>
          )}

          {/* Unified Google-Style Live Feed */}
          {loadingData ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <div
                  key={n}
                  className="h-48 rounded-2xl bg-white border border-[#E2E0D4] p-5 animate-pulse"
                />
              ))}
            </div>
          ) : combinedLiveEntries.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {paginatedLiveEntries.map((entry, idx) => {
                const globalPos = (safePage - 1) * pageSize + idx;
                const isTopSponsoredSlot =
                  entry.isSponsored && globalPos < topSponsoredEntries.length;

                if (entry.kind === 'ad') {
                  return <SponsoredAdFeedCard key={entry.uid} ad={entry.ad} />;
                }

                if (entry.kind === 'business') {
                  return (
                    <BusinessCard
                      key={entry.uid}
                      business={entry.business}
                      sponsoredLabel={isTopSponsoredSlot ? 'Sponsored' : undefined}
                    />
                  );
                }

                const rankIndex =
                  !isTopSponsoredSlot &&
                  sortBy === 'most-reviewed' &&
                  !normalizedQuery &&
                  selectedCategory === 'All' &&
                  selectedSubCategory === 'All' &&
                  selectedPersonGroup === 'All' &&
                  selectedBrand === 'All'
                    ? globalPos - topSponsoredEntries.length + 1
                    : undefined;

                return (
                  <ItemCard
                    key={entry.uid}
                    item={entry.item}
                    rank={rankIndex}
                    sponsoredLabel={isTopSponsoredSlot ? 'Sponsored' : undefined}
                  />
                );
              })}
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-[#E2E0D4] p-8 text-center space-y-4">
              <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#0E948C]">
                <Globe className="w-4 h-4" aria-hidden="true" />
                <span>Live Index</span>
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-extrabold italic uppercase text-[#08141E]">
                No Matching Results Found
              </h2>
              <p className="text-sm text-[#5A606B] max-w-md mx-auto">
                Try clearing your filters, switching between All / Items / Businesses, or adding a new item above.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setIndexScope('all');
                    setSearchQuery('');
                    setSelectedCategory('All');
                    setSelectedSubCategory('All');
                    setSelectedPersonGroup('All');
                    setSelectedBrand('All');
                    setCurrentPage(1);
                  }}
                  className="min-h-[44px] px-5 py-2.5 rounded-lg border border-[#08141E] text-xs font-bold uppercase tracking-wider text-[#08141E] hover:bg-[#08141E] hover:text-white transition-colors"
                >
                  Reset Filters
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAddPanelMode('single');
                    setShowAddForm(true);
                  }}
                  className="min-h-[44px] px-5 py-2.5 rounded-lg bg-[#EDE722] text-[#08141E] text-xs font-extrabold uppercase tracking-wider hover:bg-[#F5F049] transition-colors"
                >
                  Add New Item
                </button>
              </div>
            </div>
          )}
        </div>
      </main>

      <FloatingPaginationDock
        currentPage={safePage}
        totalPages={totalPages}
        totalItems={combinedLiveEntries.length}
        pageSize={pageSize}
        onPageChange={handlePageChange}
        onPageSizeChange={handlePageSizeChange}
        onScrollToDirectory={scrollToResults}
      />

      <SiteFooter />
    </div>
  );
}
