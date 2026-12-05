'use client';

import { useMemo, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  Globe,
  MapPin,
  Megaphone,
  Phone,
  Plus,
  Search,
  Sparkles,
  UserCheck,
  X,
} from 'lucide-react';
import { useFirebase } from './FirebaseProvider';
import { SiteHeader } from './SiteHeader';
import { SiteFooter } from './SiteFooter';
import { AddItemPanel } from './AddItemPanel';
import {
  FloatingPaginationDock,
  type PageSizeOption,
} from './FloatingPaginationDock';
import { SponsoredAdFeedCard } from './SponsoredAdFeedCard';
import { CategoryIcon } from './CategoryIcon';
import { BusinessCategoryIcon } from './BusinessCategoryIcon';
import { StarDisplay } from './StarRating';
import { normalizeLookupName } from '@/lib/reviews-service';
import { sanitizeAdDestinationUrl, sanitizeExternalUrl } from '@/lib/geo';
import {
  buildGoogleStyleSearchResults,
  type LiveIndexScope,
  type LiveIndexSortOption,
  type UnifiedFeedEntry,
} from '@/lib/live-index';
import {
  getBusinessCategoryTheme,
  getCategoryTheme,
  type BusinessListing,
} from '@/lib/types';

function resolveInitialScope(raw?: string): LiveIndexScope {
  if (raw === 'items' || raw === 'businesses') return raw;
  return 'all';
}

function resolveInitialSort(raw?: string): LiveIndexSortOption {
  if (raw === 'highest-rated' || raw === 'newest') return raw;
  return 'most-reviewed';
}

function SerpThumbnail({ src, alt }: { src: string; alt: string }) {
  const [failed, setFailed] = useState(false);
  const safeSrc = sanitizeExternalUrl(src);
  if (!safeSrc || failed) return null;

  return (
    <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-xl overflow-hidden border border-[#E2E0D4] bg-[#FAF9F5] shrink-0">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={safeSrc}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="w-full h-full object-cover"
      />
    </div>
  );
}

function BusinessKnowledgePanelCard({ business }: { business: BusinessListing }) {
  const [coverFailed, setCoverFailed] = useState(false);
  const bTheme = getBusinessCategoryTheme(business.category);
  const safeCover = sanitizeExternalUrl(business.photos?.[0] || '');
  const safeWebsite = sanitizeExternalUrl(business.website || '');
  const showCover = Boolean(safeCover) && !coverFailed;

  return (
    <aside
      aria-label={`Business page: ${business.name}`}
      className="bg-white rounded-2xl border-2 border-[#08141E] overflow-hidden shadow-xs"
    >
      {/* Top Cover / Brand Banner */}
      <div
        className={`relative h-36 bg-gradient-to-br ${bTheme.gradient} text-white overflow-hidden`}
      >
        {showCover ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={safeCover}
              alt={business.name}
              referrerPolicy="no-referrer"
              onError={() => setCoverFailed(true)}
              className="w-full h-full object-cover"
            />
            <div
              className="absolute inset-0 bg-gradient-to-t from-[#08141E]/85 via-[#08141E]/25 to-transparent"
              aria-hidden="true"
            />
          </>
        ) : (
          <div className="w-full h-full flex items-center justify-center opacity-25">
            <BusinessCategoryIcon category={business.category} className="w-16 h-16" />
          </div>
        )}

        <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#08141E]/90 text-[#EDE722] text-[10px] font-extrabold uppercase tracking-wider">
            <Building2 className="w-3 h-3" aria-hidden="true" />
            <span>Business Page</span>
          </span>
          {(business.isPromoted ||
            business.isPaid ||
            business.listingTier === 'featured' ||
            business.listingTier === 'paid') && (
            <span className="px-2 py-0.5 rounded bg-[#EDE722] text-[#08141E] text-[10px] font-extrabold uppercase tracking-wider">
              Sponsored
            </span>
          )}
        </div>

        <div className="absolute bottom-3 left-4 right-4 flex items-center gap-2 text-xs font-bold text-white/95">
          <span className="truncate">
            {business.category}
            {business.city ? ` · ${business.city}` : ''}
          </span>
        </div>
      </div>

      {/* Business Core Details */}
      <div className="p-5 space-y-4">
        <div className="space-y-1.5">
          <Link
            href={`/businesses/${business.id}`}
            className="block font-display text-2xl font-extrabold italic uppercase leading-tight text-[#08141E] hover:text-[#0F5288] transition-colors"
          >
            {business.name}
          </Link>

          <div className="flex flex-wrap items-center gap-2 text-xs text-[#4B525C]">
            <StarDisplay rating={business.averageRating} size="sm" />
            <span className="font-extrabold text-[#08141E] tabular-nums">
              {business.reviewCount > 0 ? `${business.averageRating.toFixed(1)}/7` : 'New'}
            </span>
            <span>
              ({business.reviewCount} {business.reviewCount === 1 ? 'review' : 'reviews'})
            </span>
          </div>
        </div>

        {business.services.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {business.services.slice(0, 5).map((service) => (
              <span
                key={service}
                className="px-2 py-0.5 rounded bg-[#F4F3EC] border border-[#E2E0D4] text-[10px] font-bold text-[#26323F]"
              >
                {service}
              </span>
            ))}
            {business.services.length > 5 && (
              <span className="px-2 py-0.5 rounded bg-[#08141E] text-[#EDE722] text-[10px] font-extrabold tabular-nums">
                +{business.services.length - 5}
              </span>
            )}
          </div>
        )}

        {business.description && (
          <p className="text-sm text-[#3B424C] leading-relaxed line-clamp-3">
            {business.description}
          </p>
        )}

        <div className="space-y-2 pt-2 border-t border-[#F0EFE7] text-xs text-[#26323F]">
          {(business.address || business.city) && (
            <div className="flex items-start gap-2">
              <MapPin className="w-4 h-4 text-[#0E948C] shrink-0 mt-0.5" aria-hidden="true" />
              <span>{business.address || business.city}</span>
            </div>
          )}
          {business.hours && (
            <div className="flex items-start gap-2">
              <Clock className="w-4 h-4 text-[#0E948C] shrink-0 mt-0.5" aria-hidden="true" />
              <span>{business.hours}</span>
            </div>
          )}
          {business.phone && (
            <div className="flex items-start gap-2">
              <Phone className="w-4 h-4 text-[#0E948C] shrink-0 mt-0.5" aria-hidden="true" />
              <span>{business.phone}</span>
            </div>
          )}
          {safeWebsite && (
            <div className="flex items-start gap-2 min-w-0">
              <Globe className="w-4 h-4 text-[#0E948C] shrink-0 mt-0.5" aria-hidden="true" />
              <a
                href={safeWebsite}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#0F5288] font-semibold hover:underline truncate inline-flex items-center gap-1"
              >
                <span className="truncate">{safeWebsite.replace(/^https?:\/\//i, '')}</span>
                <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
              </a>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 pt-2">
          <Link
            href={`/businesses/${business.id}`}
            className="flex-1 min-w-[140px] inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 rounded-xl bg-[#08141E] text-[#EDE722] text-xs font-extrabold uppercase tracking-wider hover:bg-[#13293D] transition-colors"
          >
            <span>Open Business Page</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Link>
          <Link
            href={`/businesses/${business.id}#reviews`}
            className="inline-flex items-center justify-center min-h-[42px] px-4 py-2 rounded-xl bg-[#EDE722] text-[#08141E] text-xs font-extrabold uppercase tracking-wider hover:bg-[#F5F049] transition-colors"
          >
            Review
          </Link>
        </div>
      </div>
    </aside>
  );
}

function SidebarSponsoredEntryCard({ entry }: { entry: UnifiedFeedEntry }) {
  if (entry.kind === 'ad') {
    return <SponsoredAdFeedCard ad={entry.ad} />;
  }

  if (entry.kind === 'business') {
    const b = entry.business;
    const bTheme = getBusinessCategoryTheme(b.category);
    return (
      <Link
        href={`/businesses/${b.id}`}
        className="block bg-[#FFFDF2] rounded-2xl border border-[#D8D219] hover:border-[#08141E] p-4 space-y-2 transition-colors"
      >
        <div className="flex items-center justify-between gap-2 text-[10px] font-extrabold uppercase tracking-wider">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#08141E] text-[#EDE722]">
            <Megaphone className="w-3 h-3" aria-hidden="true" />
            Sponsored Business
          </span>
          <span
            className={`px-2 py-0.5 rounded bg-gradient-to-r ${bTheme.gradient} text-white`}
          >
            {b.category}
          </span>
        </div>
        <div className="font-display text-lg font-extrabold italic uppercase text-[#08141E] truncate">
          {b.name}
        </div>
        {b.description && (
          <p className="text-xs text-[#3B424C] line-clamp-2 leading-relaxed">
            {b.description}
          </p>
        )}
        <div className="flex items-center justify-between pt-1 text-xs font-bold text-[#0F5288]">
          <span>
            {b.reviewCount > 0 ? `${b.averageRating.toFixed(1)}/7 (${b.reviewCount})` : 'View Business'}
          </span>
          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
        </div>
      </Link>
    );
  }

  const it = entry.item;
  const theme = getCategoryTheme(it.category);
  return (
    <Link
      href={`/items/${it.id}`}
      className="block bg-[#FFFDF2] rounded-2xl border border-[#D8D219] hover:border-[#08141E] p-4 space-y-2 transition-colors"
    >
      <div className="flex items-center justify-between gap-2 text-[10px] font-extrabold uppercase tracking-wider">
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#08141E] text-[#EDE722]">
          <Megaphone className="w-3 h-3" aria-hidden="true" />
          Sponsored
        </span>
        <span className={`px-2 py-0.5 rounded bg-gradient-to-r ${theme.gradient} text-white`}>
          {it.category}
        </span>
      </div>
      <div className="font-display text-lg font-extrabold italic uppercase text-[#08141E] truncate">
        {it.name}
      </div>
      {it.description && (
        <p className="text-xs text-[#3B424C] line-clamp-2 leading-relaxed">
          {it.description}
        </p>
      )}
      <div className="flex items-center justify-between pt-1 text-xs font-bold text-[#0F5288]">
        <span>
          {it.reviewCount > 0 ? `${it.averageRating.toFixed(1)}/7 (${it.reviewCount})` : 'View Listing'}
        </span>
        <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
      </div>
    </Link>
  );
}

export function LiveIndexResultsView({
  initialQuery = '',
  initialCategory = '',
  initialSubCategory = '',
  initialBrand = '',
  initialScope = '',
  initialSort = '',
  initialPage = 1,
}: {
  initialQuery?: string;
  initialCategory?: string;
  initialSubCategory?: string;
  initialBrand?: string;
  initialScope?: string;
  initialSort?: string;
  initialPage?: number;
}) {
  const router = useRouter();
  const {
    items,
    businesses,
    myBusinessProfile,
    siteAds,
    categories,
    loadingData,
    dataError,
  } = useFirebase();

  const [searchInput, setSearchInput] = useState(initialQuery);
  const [activeQuery, setActiveQuery] = useState(initialQuery);
  const [indexScope, setIndexScope] = useState<LiveIndexScope>(
    resolveInitialScope(initialScope)
  );
  const [sortBy, setSortBy] = useState<LiveIndexSortOption>(
    resolveInitialSort(initialSort)
  );
  const [currentPage, setCurrentPage] = useState<number>(Math.max(1, initialPage));
  const [pageSize, setPageSize] = useState<PageSizeOption>(10);
  const [showAddItemForm, setShowAddItemForm] = useState(false);

  const [prevRouteSig, setPrevRouteSig] = useState(
    `${initialQuery}::${initialScope}::${initialSort}::${initialPage}`
  );
  const currentRouteSig = `${initialQuery}::${initialScope}::${initialSort}::${initialPage}`;
  if (currentRouteSig !== prevRouteSig) {
    setPrevRouteSig(currentRouteSig);
    setSearchInput(initialQuery);
    setActiveQuery(initialQuery);
    setIndexScope(resolveInitialScope(initialScope));
    setSortBy(resolveInitialSort(initialSort));
    setCurrentPage(Math.max(1, initialPage));
    setShowAddItemForm(false);
  }

  const normalizedQuery = normalizeLookupName(activeQuery);
  const trimmedActiveQuery = activeQuery.trim();

  const {
    results,
    exactItem,
    exactBusiness,
    matchingOwnProfile,
    featuredBusiness,
    sidebarSponsoredEntries,
  } = useMemo(
    () =>
      buildGoogleStyleSearchResults({
        items,
        businesses,
        siteAds,
        myBusinessProfile,
        normalizedQuery,
        sortBy,
        indexScope,
        selectedCategory: initialCategory || 'All',
        selectedSubCategory: initialSubCategory || 'All',
        selectedBrand: initialBrand || 'All',
      }),
    [
      items,
      businesses,
      siteAds,
      myBusinessProfile,
      normalizedQuery,
      sortBy,
      indexScope,
      initialCategory,
      initialSubCategory,
      initialBrand,
    ]
  );

  const totalPages = Math.max(1, Math.ceil(results.length / pageSize));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const pageStartIndex = results.length === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const pageEndIndex = Math.min(safePage * pageSize, results.length);

  const paginatedResults = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return results.slice(start, start + pageSize);
  }, [results, safePage, pageSize]);

  const buildResultsHref = ({
    q,
    scope,
    sort,
    page,
  }: {
    q?: string;
    scope?: LiveIndexScope;
    sort?: LiveIndexSortOption;
    page?: number;
  }) => {
    const params = new URLSearchParams();
    const cleanQ = (q ?? searchInput).trim();
    const nextScope = scope ?? indexScope;
    const nextSort = sort ?? sortBy;
    const nextPage = page ?? 1;
    if (cleanQ) params.set('q', cleanQ);
    if (nextScope !== 'all') params.set('scope', nextScope);
    if (nextSort !== 'most-reviewed') params.set('sort', nextSort);
    if (initialCategory) params.set('cat', initialCategory);
    if (initialSubCategory) params.set('sub', initialSubCategory);
    if (initialBrand) params.set('brand', initialBrand);
    if (nextPage > 1) params.set('page', String(nextPage));
    const qs = params.toString();
    return qs ? `/live-index/results?${qs}` : '/live-index/results';
  };

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    const clean = searchInput.trim();
    setActiveQuery(clean);
    setCurrentPage(1);
    setShowAddItemForm(false);
    router.push(buildResultsHref({ q: clean, page: 1 }));
  };

  const handleScopeChange = (nextScope: LiveIndexScope) => {
    setIndexScope(nextScope);
    setCurrentPage(1);
    router.push(buildResultsHref({ q: activeQuery, scope: nextScope, page: 1 }));
  };

  const handleSortChange = (nextSort: LiveIndexSortOption) => {
    setSortBy(nextSort);
    setCurrentPage(1);
    router.push(buildResultsHref({ q: activeQuery, sort: nextSort, page: 1 }));
  };

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handlePageChange = (nextPage: number) => {
    const clamped = Math.min(Math.max(1, nextPage), totalPages);
    setCurrentPage(clamped);
    router.push(buildResultsHref({ q: activeQuery, page: clamped }));
    scrollToTop();
  };

  const handlePageSizeChange = (nextSize: PageSizeOption) => {
    setPageSize(nextSize);
    setCurrentPage(1);
  };

  const defaultAddCategory =
    initialCategory && categories.includes(initialCategory)
      ? initialCategory
      : categories.includes('Product')
        ? 'Product'
        : categories[0] || 'Product';

  const businessCreateHref = trimmedActiveQuery
    ? `/profile?mode=standalone&name=${encodeURIComponent(trimmedActiveQuery)}`
    : '/profile?mode=standalone';

  const hasExactExisting = Boolean(exactItem || exactBusiness);

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF9F5]">
      <SiteHeader />

      {/* Google-Style Top Search Header */}
      <section className="bg-[#08141E] text-white border-b border-white/10 py-6 sm:py-8">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Link
              href={
                trimmedActiveQuery
                  ? `/live-index?q=${encodeURIComponent(trimmedActiveQuery)}`
                  : '/live-index'
              }
              className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-slate-300 hover:text-[#EDE722] transition-colors"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              <span>Back to Live Index</span>
            </Link>

            <div className="text-xs font-bold text-slate-300 tabular-nums">
              Index Pool: {items.length} Items · {businesses.length} Businesses
            </div>
          </div>

          <form onSubmit={handleSearchSubmit} className="max-w-3xl">
            <div className="flex items-stretch gap-2 bg-white rounded-xl p-1.5 shadow-lg">
              <div className="flex-1 flex items-center gap-3 px-3 min-w-0">
                <Search className="w-5 h-5 text-[#0E948C] shrink-0" aria-hidden="true" />
                <input
                  type="search"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  aria-label="Search related items and businesses"
                  placeholder="Search items, brands, places, people, or businesses..."
                  className="w-full min-h-[44px] bg-transparent text-sm sm:text-base font-medium text-[#08141E] placeholder:text-[#6B7280] focus:outline-none"
                />
                {searchInput && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchInput('');
                      setActiveQuery('');
                      setCurrentPage(1);
                      setShowAddItemForm(false);
                      router.push('/live-index/results');
                    }}
                    aria-label="Clear search query"
                    className="min-w-[36px] min-h-[36px] rounded-md flex items-center justify-center text-[#5A606B] hover:text-[#08141E]"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
              <button
                type="submit"
                className="min-h-[44px] px-5 rounded-lg bg-[#EDE722] text-[#08141E] text-xs font-extrabold uppercase tracking-wider hover:bg-[#F5F049] transition-colors whitespace-nowrap shrink-0 flex items-center gap-2"
              >
                <span>Search</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </form>

          {/* Google-Style Tab Bar + Sort */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div
              role="tablist"
              aria-label="Search scope"
              className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#102233] rounded-xl border border-white/15"
            >
              {(
                [
                  { id: 'all', label: 'All Results' },
                  { id: 'items', label: 'Items Only' },
                  { id: 'businesses', label: 'Businesses Only' },
                ] as const
              ).map((tab) => {
                const active = indexScope === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => handleScopeChange(tab.id)}
                    className={`min-h-[34px] px-3.5 py-1 rounded-lg text-[11px] font-extrabold uppercase tracking-wider transition-colors whitespace-nowrap ${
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

            <div className="inline-flex items-center gap-1 p-1 bg-[#102233] rounded-xl border border-white/15">
              {(
                [
                  { id: 'most-reviewed', label: 'Relevant & Popular' },
                  { id: 'highest-rated', label: 'Top Rated' },
                  { id: 'newest', label: 'Newest' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleSortChange(opt.id)}
                  className={`min-h-[32px] px-3 py-1 rounded-lg text-[11px] font-bold uppercase tracking-wider transition-colors whitespace-nowrap ${
                    sortBy === opt.id
                      ? 'bg-white text-[#08141E]'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Main Google-Style 60% Search Results + 40% Business Page & Sponsored Ads */}
      <main className="flex-1 max-w-[1280px] w-full mx-auto px-4 sm:px-6 py-8 space-y-6">
        {/* Result Count Summary Line */}
        {!loadingData && (
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E2E0D4] text-xs font-semibold text-[#5A606B]">
            <div>
              {results.length > 0 ? (
                <>
                  Showing <strong className="text-[#08141E]">{pageStartIndex}–{pageEndIndex}</strong>{' '}
                  of <strong className="text-[#08141E]">{results.length}</strong> related{' '}
                  {results.length === 1 ? 'result' : 'results'}
                  {trimmedActiveQuery ? (
                    <>
                      {' '}
                      for &ldquo;<strong className="text-[#08141E]">{trimmedActiveQuery}</strong>&rdquo;
                    </>
                  ) : null}
                </>
              ) : trimmedActiveQuery ? (
                <>
                  0 results available for &ldquo;
                  <strong className="text-[#08141E]">{trimmedActiveQuery}</strong>&rdquo;
                </>
              ) : (
                <>Showing 0 results</>
              )}
            </div>
            {results.length > 0 && (
              <div className="text-[#0E948C] font-bold">
                Page {safePage} of {totalPages} · {pageSize} per page
              </div>
            )}
          </div>
        )}

        {dataError && (
          <div
            role="alert"
            className="bg-[#E63928]/10 border border-[#E63928] text-[#9E1C10] rounded-xl p-4 text-sm font-medium"
          >
            Unable to load shared directory right now: {dataError}
          </div>
        )}

        {/* 60% Left (Search Results) / 40% Right (Business Page + Sponsored Ads) */}
        <div className="grid grid-cols-1 lg:grid-cols-10 gap-6 items-start">
          <div className="lg:col-span-6 min-w-0 space-y-6">
            {/* Loading Skeleton */}
            {loadingData ? (
              <div className="space-y-4">
                {[1, 2, 3, 4, 5].map((n) => (
                  <div
                    key={n}
                    className="h-32 rounded-2xl bg-white border border-[#E2E0D4] p-5 animate-pulse"
                  />
                ))}
              </div>
        ) : results.length > 0 || matchingOwnProfile ? (
          <div className="space-y-4">
            {/* Optional Matching Owner Profile Highlight */}
            {matchingOwnProfile && safePage === 1 && (
              <Link
                href="/profile"
                className="block bg-white rounded-2xl border-2 border-[#08141E] p-5 hover:border-[#0F5288] transition-colors"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#0E948C]">
                      <UserCheck className="w-4 h-4" aria-hidden="true" />
                      <span>evereview › profile › Your Business Profile</span>
                    </div>
                    <h2 className="text-lg sm:text-xl font-bold text-[#0F5288] hover:underline">
                      {matchingOwnProfile.displayName}
                    </h2>
                    {matchingOwnProfile.bio && (
                      <p className="text-sm text-[#4B525C] line-clamp-2">
                        {matchingOwnProfile.bio}
                      </p>
                    )}
                  </div>
                  <ArrowRight className="w-5 h-5 text-[#08141E] shrink-0 mt-1" aria-hidden="true" />
                </div>
              </Link>
            )}

            {/* Google-Style Numbered Search Result Rows (1-10) */}
            <ol className="space-y-4">
              {paginatedResults.map((entry, idx) => {
                const rankNum = (safePage - 1) * pageSize + idx + 1;

                if (entry.kind === 'ad') {
                  const dest = sanitizeAdDestinationUrl(entry.ad.targetUrl);
                  const href = dest.url || '/ads';
                  return (
                    <li
                      key={entry.uid}
                      className="bg-[#FFFDF2] rounded-2xl border border-[#D8D219] p-5 hover:border-[#08141E] transition-colors"
                    >
                      <div className="flex items-start gap-3.5">
                        <span className="w-7 h-7 rounded-md bg-[#08141E] text-[#EDE722] text-xs font-extrabold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                          {rankNum}
                        </span>
                        <div className="flex-1 min-w-0 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#08141E] text-[#EDE722] text-[10px] font-extrabold uppercase tracking-wider">
                              <Megaphone className="w-3 h-3" aria-hidden="true" />
                              Sponsored
                            </span>
                            <span className="text-[#5A606B] truncate font-medium">
                              evereview › featured › {entry.ad.eyebrow || 'Partner'}
                            </span>
                          </div>

                          <Link
                            href={href}
                            className="inline-flex items-center gap-1.5 text-lg sm:text-xl font-bold text-[#0F5288] hover:underline"
                          >
                            <span>{entry.ad.title}</span>
                            {dest.isExternal && (
                              <ExternalLink className="w-4 h-4 shrink-0" aria-hidden="true" />
                            )}
                          </Link>

                          {entry.ad.description && (
                            <p className="text-sm text-[#3B424C] leading-relaxed line-clamp-2">
                              {entry.ad.description}
                            </p>
                          )}
                        </div>
                      </div>
                    </li>
                  );
                }

                if (entry.kind === 'business') {
                  const b = entry.business;
                  const bTheme = getBusinessCategoryTheme(b.category);
                  return (
                    <li
                      key={entry.uid}
                      className={`rounded-2xl border p-5 transition-colors ${
                        entry.isSponsored
                          ? 'bg-[#FFFDF2] border-[#D8D219] hover:border-[#08141E]'
                          : 'bg-white border-[#E2E0D4] hover:border-[#08141E]'
                      }`}
                    >
                      <div className="flex items-start gap-3.5">
                        <span className="w-7 h-7 rounded-md bg-[#08141E] text-white text-xs font-extrabold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                          {rankNum}
                        </span>

                        <div className="flex-1 min-w-0 space-y-2">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span
                              className={`w-5 h-5 rounded bg-gradient-to-br ${bTheme.gradient} text-white inline-flex items-center justify-center shrink-0`}
                            >
                              <BusinessCategoryIcon category={b.category} className="w-3 h-3" />
                            </span>
                            {entry.isSponsored && (
                              <span className="px-2 py-0.5 rounded bg-[#08141E] text-[#EDE722] text-[10px] font-extrabold uppercase tracking-wider">
                                Sponsored
                              </span>
                            )}
                            <span className="text-[#5A606B] truncate font-medium">
                              evereview › businesses › {b.category}
                              {b.city ? ` › ${b.city}` : ''}
                            </span>
                          </div>

                          <div>
                            <Link
                              href={`/businesses/${b.id}`}
                              className="text-lg sm:text-xl font-bold text-[#0F5288] hover:underline"
                            >
                              {b.name}
                            </Link>
                          </div>

                          <div className="flex flex-wrap items-center gap-3 text-xs text-[#4B525C]">
                            <div className="inline-flex items-center gap-1.5">
                              <StarDisplay rating={b.averageRating} size="sm" />
                              <span className="font-extrabold text-[#08141E] tabular-nums">
                                {b.reviewCount > 0 ? `${b.averageRating.toFixed(1)}/7` : 'New'}
                              </span>
                              <span>
                                ({b.reviewCount} {b.reviewCount === 1 ? 'review' : 'reviews'})
                              </span>
                            </div>
                            {b.address && (
                              <span className="inline-flex items-center gap-1 truncate max-w-xs">
                                <MapPin className="w-3.5 h-3.5 text-[#0E948C] shrink-0" aria-hidden="true" />
                                <span className="truncate">{b.address}</span>
                              </span>
                            )}
                          </div>

                          {b.services.length > 0 && (
                            <div className="flex flex-wrap gap-1 pt-0.5">
                              {b.services.slice(0, 4).map((service) => (
                                <span
                                  key={service}
                                  className="px-1.5 py-0.5 rounded-[5px] bg-[#F4F3EC] border border-[#E2E0D4] text-[10px] font-bold text-[#26323F]"
                                >
                                  {service}
                                </span>
                              ))}
                              {b.services.length > 4 && (
                                <span className="px-1.5 py-0.5 rounded-[5px] bg-[#08141E] text-[#EDE722] text-[10px] font-extrabold tabular-nums">
                                  +{b.services.length - 4}
                                </span>
                              )}
                            </div>
                          )}

                          {b.description && (
                            <p className="text-sm text-[#3B424C] leading-relaxed line-clamp-2">
                              {b.description}
                            </p>
                          )}
                        </div>

                        {b.photos?.[0] && <SerpThumbnail src={b.photos[0]} alt={b.name} />}
                      </div>
                    </li>
                  );
                }

                const it = entry.item;
                const theme = getCategoryTheme(it.category);
                return (
                  <li
                    key={entry.uid}
                    className={`rounded-2xl border p-5 transition-colors ${
                      entry.isSponsored
                        ? 'bg-[#FFFDF2] border-[#D8D219] hover:border-[#08141E]'
                        : 'bg-white border-[#E2E0D4] hover:border-[#08141E]'
                    }`}
                  >
                    <div className="flex items-start gap-3.5">
                      <span className="w-7 h-7 rounded-md bg-[#08141E] text-white text-xs font-extrabold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                        {rankNum}
                      </span>

                      <div className="flex-1 min-w-0 space-y-2">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span
                            className={`w-5 h-5 rounded bg-gradient-to-br ${theme.gradient} text-white inline-flex items-center justify-center shrink-0`}
                          >
                            <CategoryIcon category={it.category} className="w-3 h-3" />
                          </span>
                          {entry.isSponsored && (
                            <span className="px-2 py-0.5 rounded bg-[#08141E] text-[#EDE722] text-[10px] font-extrabold uppercase tracking-wider">
                              Sponsored
                            </span>
                          )}
                          <span className="text-[#5A606B] truncate font-medium">
                            evereview › items › {it.category}
                            {it.subCategory ? ` › ${it.subCategory}` : ''}
                            {it.category === 'Person' && it.country ? ` › ${it.country}` : ''}
                            {it.brand ? ` › ${it.brand}` : ''}
                          </span>
                        </div>

                        <div>
                          <Link
                            href={`/items/${it.id}`}
                            className="text-lg sm:text-xl font-bold text-[#0F5288] hover:underline"
                          >
                            {it.name}
                          </Link>
                        </div>

                        <div className="flex flex-wrap items-center gap-3 text-xs text-[#4B525C]">
                          <div className="inline-flex items-center gap-1.5">
                            <StarDisplay rating={it.averageRating} size="sm" />
                            <span className="font-extrabold text-[#08141E] tabular-nums">
                              {it.reviewCount > 0 ? `${it.averageRating.toFixed(1)}/7` : 'New'}
                            </span>
                            <span>
                              ({it.reviewCount} {it.reviewCount === 1 ? 'review' : 'reviews'})
                            </span>
                          </div>
                          {it.brand && (
                            <span className="px-2 py-0.5 rounded bg-[#08141E] text-white text-[10px] font-extrabold uppercase tracking-wider">
                              {it.brand}
                            </span>
                          )}
                          {it.category === 'Person' && it.country && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#0E948C]/15 text-[#08141E] text-[10px] font-extrabold uppercase tracking-wider">
                              <Globe className="w-3 h-3 text-[#0E948C]" aria-hidden="true" />
                              <span>{it.country}</span>
                            </span>
                          )}
                        </div>

                        {it.description && (
                          <p className="text-sm text-[#3B424C] leading-relaxed line-clamp-2">
                            {it.description}
                          </p>
                        )}
                      </div>

                      {it.imageUrl && <SerpThumbnail src={it.imageUrl} alt={it.name} />}
                    </div>
                  </li>
                );
              })}
            </ol>

            {/* Google-Style Bottom Page Numbers Bar (1, 2, 3...) */}
            {totalPages > 1 && (
              <nav
                aria-label="Search result pages"
                className="pt-4 flex flex-wrap items-center justify-center gap-2"
              >
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => handlePageChange(safePage - 1)}
                  className="inline-flex items-center gap-1 min-h-[40px] px-3.5 rounded-lg border border-[#D6D3C4] bg-white text-xs font-extrabold text-[#08141E] hover:border-[#08141E] disabled:opacity-40"
                >
                  <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                  <span>Previous</span>
                </button>

                {Array.from({ length: Math.min(totalPages, 10) }, (_, i) => i + 1).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => handlePageChange(p)}
                    aria-current={p === safePage ? 'page' : undefined}
                    className={`min-w-[40px] min-h-[40px] px-3 rounded-lg text-xs font-extrabold tabular-nums transition-colors ${
                      p === safePage
                        ? 'bg-[#08141E] text-[#EDE722]'
                        : 'bg-white border border-[#D6D3C4] text-[#08141E] hover:border-[#08141E]'
                    }`}
                  >
                    {p}
                  </button>
                ))}

                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => handlePageChange(safePage + 1)}
                  className="inline-flex items-center gap-1 min-h-[40px] px-3.5 rounded-lg border border-[#D6D3C4] bg-white text-xs font-extrabold text-[#08141E] hover:border-[#08141E] disabled:opacity-40"
                >
                  <span>Next</span>
                  <ChevronRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </nav>
            )}

            {/* Offer Adding Exact Name if Partial Matches Found Without Exact Match */}
            {trimmedActiveQuery && !hasExactExisting && (
              <div className="bg-white rounded-2xl border border-[#E2E0D4] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="text-xs font-extrabold uppercase tracking-wider text-[#0E948C]">
                    Missing Exact Listing?
                  </div>
                  <p className="text-sm text-[#3B424C]">
                    Want to add &ldquo;<strong>{trimmedActiveQuery}</strong>&rdquo; as a new item or local business?
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setShowAddItemForm((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 rounded-lg bg-[#EDE722] text-[#08141E] text-xs font-extrabold uppercase tracking-wider hover:bg-[#F5F049] transition-colors"
                  >
                    <Plus className="w-4 h-4" aria-hidden="true" />
                    <span>Add Item</span>
                  </button>
                  <Link
                    href={businessCreateHref}
                    className="inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 rounded-lg bg-[#08141E] text-white text-xs font-extrabold uppercase tracking-wider hover:bg-[#13293D] transition-colors"
                  >
                    <Building2 className="w-4 h-4 text-[#16B59C]" aria-hidden="true" />
                    <span>Add Business</span>
                  </Link>
                </div>
              </div>
            )}
          </div>
        ) : (
          /* STRICT EMPTY STATE: Show nothing else, say Not Available, offer Add Item or Add Business */
          <div className="bg-white rounded-2xl border-2 border-[#08141E] p-7 sm:p-10 text-center space-y-6">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#F4F3EC] border border-[#D6D3C4] text-[11px] font-extrabold uppercase tracking-widest text-[#0E948C]">
              <Globe className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Not Available in Index</span>
            </div>

            <div className="space-y-2 max-w-xl mx-auto">
              <h1 className="font-display text-3xl sm:text-4xl font-extrabold italic uppercase text-[#08141E]">
                {trimmedActiveQuery
                  ? `No Content Available for "${trimmedActiveQuery}"`
                  : 'No Content Available'}
              </h1>
              <p className="text-sm sm:text-base text-[#4B525C] leading-relaxed">
                {trimmedActiveQuery
                  ? `Sorry, "${trimmedActiveQuery}" is not available in our items or business directory yet. Would you like to add something with this name?`
                  : 'Enter a topic, product, place, person, or business name above to search related listings.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => setShowAddItemForm(true)}
                className="inline-flex items-center gap-2 min-h-[46px] px-6 py-2.5 rounded-xl bg-[#EDE722] text-[#08141E] text-xs font-extrabold uppercase tracking-wider hover:bg-[#F5F049] border border-[#D8D219] transition-colors"
              >
                <Sparkles className="w-4 h-4" aria-hidden="true" />
                <span>
                  {trimmedActiveQuery ? `Add "${trimmedActiveQuery}" as Item` : 'Add Item'}
                </span>
              </button>

              <Link
                href={businessCreateHref}
                className="inline-flex items-center gap-2 min-h-[46px] px-6 py-2.5 rounded-xl bg-[#08141E] text-white text-xs font-extrabold uppercase tracking-wider hover:bg-[#13293D] transition-colors"
              >
                <Building2 className="w-4 h-4 text-[#16B59C]" aria-hidden="true" />
                <span>
                  {trimmedActiveQuery ? `Add "${trimmedActiveQuery}" as Business` : 'Add Business'}
                </span>
              </Link>
            </div>

            <div>
              <Link
                href="/live-index"
                className="text-xs font-extrabold uppercase tracking-wider text-[#0E948C] hover:underline"
              >
                ← Back to Full Live Index
              </Link>
            </div>
          </div>
        )}

            {/* Inline Add Item Form when user clicks "Add Item" */}
            {showAddItemForm && (
              <AddItemPanel
                initialName={trimmedActiveQuery}
                initialCategory={defaultAddCategory}
                initialSubCategory={initialSubCategory}
                initialBrand={initialBrand}
                existingExactMatch={exactItem}
                onClose={() => setShowAddItemForm(false)}
                title={
                  trimmedActiveQuery
                    ? `Add "${trimmedActiveQuery}" to Evereview`
                    : 'Add New Item to Evereview'
                }
              />
            )}
          </div>

          {/* 40% Right Sidebar: Matching Business Page (if found by name) + Sponsored Ads (or 2-3 Sponsored Ads) */}
          <div className="lg:col-span-4 min-w-0 space-y-5 lg:sticky lg:top-6">
            {loadingData ? (
              <div className="space-y-4">
                <div className="h-64 rounded-2xl bg-white border border-[#E2E0D4] animate-pulse" />
                <div className="h-44 rounded-2xl bg-white border border-[#E2E0D4] animate-pulse" />
              </div>
            ) : (
              <>
                {featuredBusiness && (
                  <BusinessKnowledgePanelCard business={featuredBusiness} />
                )}

                <section aria-label="Sponsored Ads" className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-widest text-[#08141E]">
                      <Megaphone className="w-3.5 h-3.5 text-[#0E948C]" aria-hidden="true" />
                      <span>
                        {featuredBusiness ? 'Sponsored Ads' : 'Sponsored Recommendations'}
                      </span>
                    </div>
                    <Link
                      href="/ads"
                      className="text-[11px] font-extrabold text-[#0E948C] hover:underline"
                    >
                      Advertise →
                    </Link>
                  </div>

                  {sidebarSponsoredEntries.length > 0 ? (
                    <div className="space-y-3">
                      {sidebarSponsoredEntries.map((entry) => (
                        <SidebarSponsoredEntryCard key={entry.uid} entry={entry} />
                      ))}
                    </div>
                  ) : (
                    <div className="bg-[#FFFDF2] rounded-2xl border border-[#D8D219] p-5 space-y-2.5">
                      <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#08141E] text-[#EDE722] text-[10px] font-extrabold uppercase tracking-wider">
                        <Megaphone className="w-3 h-3" aria-hidden="true" />
                        <span>Sponsored Spot</span>
                      </div>
                      <h2 className="font-display text-xl font-extrabold italic uppercase text-[#08141E]">
                        Promote Your Business Here
                      </h2>
                      <p className="text-xs text-[#3B424C] leading-relaxed">
                        Feature your brand, product, or local business beside live search results on Evereview.
                      </p>
                      <Link
                        href="/ads"
                        className="inline-flex items-center gap-1.5 min-h-[38px] px-4 py-1.5 rounded-lg bg-[#08141E] text-[#EDE722] text-xs font-extrabold uppercase tracking-wider hover:bg-[#13293D] transition-colors"
                      >
                        <span>Request Sponsored Ad</span>
                        <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </Link>
                    </div>
                  )}
                </section>
              </>
            )}
          </div>
        </div>
      </main>

      {results.length > 0 && (
        <FloatingPaginationDock
          currentPage={safePage}
          totalPages={totalPages}
          totalItems={results.length}
          pageSize={pageSize}
          onPageChange={handlePageChange}
          onPageSizeChange={handlePageSizeChange}
          onScrollToDirectory={scrollToTop}
        />
      )}

      <SiteFooter />
    </div>
  );
}
