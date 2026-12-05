import type {
  BusinessListing,
  BusinessProfile,
  ReviewItem,
  SiteAd,
} from './types';

export type LiveIndexSortOption = 'most-reviewed' | 'highest-rated' | 'newest';
export type LiveIndexScope = 'all' | 'items' | 'businesses';

export type UnifiedFeedEntry =
  | {
      uid: string;
      kind: 'item';
      item: ReviewItem;
      isSponsored: boolean;
      sortReviews: number;
      sortRating: number;
      sortCreated: number;
      relevance: number;
    }
  | {
      uid: string;
      kind: 'business';
      business: BusinessListing;
      isSponsored: boolean;
      sortReviews: number;
      sortRating: number;
      sortCreated: number;
      relevance: number;
    }
  | {
      uid: string;
      kind: 'ad';
      ad: SiteAd;
      isSponsored: boolean;
      sortReviews: number;
      sortRating: number;
      sortCreated: number;
      relevance: number;
    };

export function scoreSearchMatch(
  qLower: string,
  primary: string,
  secondary: string
): number {
  if (!qLower) return 0;
  const pLower = primary.toLowerCase();
  if (pLower === qLower) return 100;
  if (pLower.startsWith(qLower)) return 75;
  if (pLower.includes(qLower)) return 50;
  if (secondary.toLowerCase().includes(qLower)) return 20;
  return 0;
}

export function buildUnifiedLiveIndex({
  items,
  businesses,
  siteAds,
  filteredItems,
  filteredBusinesses,
  myBusinessProfile,
  normalizedQuery,
  sortBy,
  indexScope,
}: {
  items: ReviewItem[];
  businesses: BusinessListing[];
  siteAds: SiteAd[];
  filteredItems: ReviewItem[];
  filteredBusinesses: BusinessListing[];
  myBusinessProfile: BusinessProfile | null;
  normalizedQuery: string;
  sortBy: LiveIndexSortOption;
  indexScope: LiveIndexScope;
}) {
  const qLower = normalizedQuery;

  const compareEntries = (a: UnifiedFeedEntry, b: UnifiedFeedEntry) => {
    if (qLower && b.relevance !== a.relevance) {
      return b.relevance - a.relevance;
    }
    if (sortBy === 'most-reviewed') {
      if (b.sortReviews !== a.sortReviews) return b.sortReviews - a.sortReviews;
      if (b.sortRating !== a.sortRating) return b.sortRating - a.sortRating;
      return b.sortCreated - a.sortCreated;
    }
    if (sortBy === 'highest-rated') {
      if (b.sortRating !== a.sortRating) return b.sortRating - a.sortRating;
      return b.sortReviews - a.sortReviews;
    }
    return b.sortCreated - a.sortCreated;
  };

  const itemEntry = (
    item: ReviewItem,
    forceSponsored = false
  ): UnifiedFeedEntry => ({
    uid: `item:${item.id}`,
    kind: 'item',
    item,
    isSponsored: forceSponsored || item.isSponsored,
    sortReviews: item.reviewCount,
    sortRating: item.averageRating,
    sortCreated: item.createdAtMs,
    relevance: scoreSearchMatch(
      qLower,
      item.name,
      `${item.brand} ${item.country} ${item.category} ${item.subCategory} ${item.description} ${item.createdByName}`
    ),
  });

  const businessEntry = (
    business: BusinessListing,
    forceSponsored = false
  ): UnifiedFeedEntry => ({
    uid: `biz:${business.id}`,
    kind: 'business',
    business,
    isSponsored:
      forceSponsored ||
      business.isPromoted ||
      business.isPaid ||
      business.listingTier === 'featured' ||
      business.listingTier === 'paid',
    sortReviews: business.reviewCount,
    sortRating: business.averageRating,
    sortCreated: business.createdAtMs,
    relevance: scoreSearchMatch(
      qLower,
      business.name,
      `${business.ownerName} ${business.category} ${business.services.join(' ')} ${business.city} ${business.address} ${business.description}`
    ),
  });

  const adEntry = (ad: SiteAd): UnifiedFeedEntry => ({
    uid: `ad:${ad.id}`,
    kind: 'ad',
    ad,
    isSponsored: true,
    sortReviews: ad.priority,
    sortRating: 7,
    sortCreated: ad.createdAtMs,
    relevance: scoreSearchMatch(
      qLower,
      ad.title,
      `${ad.eyebrow} ${ad.description} ${ad.badgeText}`
    ),
  });

  const allSponsoredPool: UnifiedFeedEntry[] = [
    ...(indexScope !== 'businesses'
      ? items.filter((it) => it.isSponsored).map((it) => itemEntry(it, true))
      : []),
    ...(indexScope !== 'items'
      ? businesses
          .filter(
            (b) =>
              b.isPromoted ||
              b.isPaid ||
              b.listingTier === 'featured' ||
              b.listingTier === 'paid'
          )
          .map((b) => businessEntry(b, true))
      : []),
    ...siteAds.map((ad) => adEntry(ad)),
  ];

  const matchedSponsored = allSponsoredPool.filter((entry) => {
    if (entry.kind === 'item') {
      return filteredItems.some((it) => it.id === entry.item.id);
    }
    if (entry.kind === 'business') {
      return filteredBusinesses.some((b) => b.id === entry.business.id);
    }
    if (!qLower) return true;
    return entry.relevance > 0;
  });

  matchedSponsored.sort(compareEntries);

  const hasAnyOrganicOrQueryEmpty =
    !qLower || filteredItems.length > 0 || filteredBusinesses.length > 0;

  let topSponsored: UnifiedFeedEntry[] = matchedSponsored.slice(0, 3);
  if (
    hasAnyOrganicOrQueryEmpty &&
    topSponsored.length < 3 &&
    allSponsoredPool.length > topSponsored.length
  ) {
    const pickedUids = new Set(topSponsored.map((e) => e.uid));
    const fallbackSponsored = allSponsoredPool
      .filter((e) => !pickedUids.has(e.uid))
      .sort((a, b) => {
        if (b.sortReviews !== a.sortReviews) return b.sortReviews - a.sortReviews;
        return b.sortRating - a.sortRating;
      });
    for (const cand of fallbackSponsored) {
      if (topSponsored.length >= 3) break;
      topSponsored = [...topSponsored, cand];
    }
  }

  const sponsoredItemIds = new Set(
    topSponsored.filter((e) => e.kind === 'item').map((e) => e.item.id)
  );
  const sponsoredBizIds = new Set(
    topSponsored.filter((e) => e.kind === 'business').map((e) => e.business.id)
  );

  const organic: UnifiedFeedEntry[] = [
    ...filteredItems
      .filter((it) => !sponsoredItemIds.has(it.id))
      .map((it) => itemEntry(it, false)),
    ...filteredBusinesses
      .filter((b) => !sponsoredBizIds.has(b.id))
      .map((b) => businessEntry(b, false)),
  ].sort(compareEntries);

  const combined = [...topSponsored, ...organic];

  const instantMatchedAll = qLower
    ? [...topSponsored.filter((e) => e.relevance > 0), ...organic].slice(0, 10)
    : [];

  const ownProfileMatch =
    qLower &&
    myBusinessProfile &&
    `${myBusinessProfile.displayName} ${myBusinessProfile.bio} ${myBusinessProfile.website}`
      .toLowerCase()
      .includes(qLower)
      ? myBusinessProfile
      : null;

  return {
    topSponsoredEntries: topSponsored,
    combinedLiveEntries: combined,
    instantLiveEntries: instantMatchedAll,
    matchingOwnProfile: ownProfileMatch,
  };
}

function tokenizeSearchQuery(qLower: string): string[] {
  const parts = qLower
    .split(/[^a-z0-9\u0980-\u09ff]+/i)
    .map((p) => p.trim())
    .filter((p) => p.length >= 2);
  return Array.from(new Set(parts));
}

function scoreGoogleRelatedMatch(
  qLower: string,
  qTokens: string[],
  primary: string,
  meta: string,
  body: string
): number {
  if (!qLower) return 1;
  const pLower = primary.toLowerCase();
  const mLower = meta.toLowerCase();
  const bLower = body.toLowerCase();
  const combinedHay = `${pLower} ${mLower} ${bLower}`;

  let score = 0;
  if (pLower === qLower) score += 1000;
  else if (pLower.startsWith(qLower)) score += 650;
  else if (pLower.includes(qLower)) score += 450;

  if (mLower.includes(qLower)) score += 260;
  else if (bLower.includes(qLower)) score += 160;

  if (qTokens.length > 0) {
    let matchedTokenCount = 0;
    for (const tok of qTokens) {
      let tokenMatched = false;
      if (pLower.includes(tok)) {
        score += 95;
        tokenMatched = true;
      } else if (mLower.includes(tok)) {
        score += 55;
        tokenMatched = true;
      } else if (bLower.includes(tok)) {
        score += 25;
        tokenMatched = true;
      }
      if (tokenMatched) matchedTokenCount += 1;
    }

    if (matchedTokenCount === qTokens.length && qTokens.length > 1) {
      score += 180;
    } else if (matchedTokenCount === 0 && !combinedHay.includes(qLower)) {
      return 0;
    }
  }

  return score;
}

export function buildGoogleStyleSearchResults({
  items,
  businesses,
  siteAds,
  myBusinessProfile,
  normalizedQuery,
  sortBy,
  indexScope,
  selectedCategory = 'All',
  selectedSubCategory = 'All',
  selectedBrand = 'All',
}: {
  items: ReviewItem[];
  businesses: BusinessListing[];
  siteAds: SiteAd[];
  myBusinessProfile: BusinessProfile | null;
  normalizedQuery: string;
  sortBy: LiveIndexSortOption;
  indexScope: LiveIndexScope;
  selectedCategory?: string;
  selectedSubCategory?: string;
  selectedBrand?: string;
}) {
  const qLower = normalizedQuery.trim().toLowerCase();
  const qTokens = qLower ? tokenizeSearchQuery(qLower) : [];

  const candidateItems =
    indexScope === 'businesses'
      ? []
      : items.filter((item) => {
          if (selectedCategory !== 'All' && item.category !== selectedCategory) return false;
          if (selectedSubCategory !== 'All' && item.subCategory !== selectedSubCategory) {
            return false;
          }
          if (
            selectedBrand !== 'All' &&
            item.brand.toLowerCase() !== selectedBrand.toLowerCase()
          ) {
            return false;
          }
          return true;
        });

  const candidateBusinesses =
    indexScope === 'items'
      ? []
      : businesses.filter(() => {
          if (
            indexScope === 'all' &&
            !qLower &&
            (selectedCategory !== 'All' || selectedBrand !== 'All')
          ) {
            return false;
          }
          return true;
        });

  const matchedItems: UnifiedFeedEntry[] = [];
  for (const item of candidateItems) {
    const relevance = scoreGoogleRelatedMatch(
      qLower,
      qTokens,
      item.name,
      `${item.brand} ${item.country} ${item.category} ${item.subCategory}`,
      `${item.description} ${item.createdByName}`
    );
    if (qLower && relevance <= 0) continue;
    matchedItems.push({
      uid: `item:${item.id}`,
      kind: 'item',
      item,
      isSponsored: item.isSponsored,
      sortReviews: item.reviewCount,
      sortRating: item.averageRating,
      sortCreated: item.createdAtMs,
      relevance,
    });
  }

  const matchedBusinesses: UnifiedFeedEntry[] = [];
  for (const business of candidateBusinesses) {
    const relevance = scoreGoogleRelatedMatch(
      qLower,
      qTokens,
      business.name,
      `${business.category} ${business.city} ${business.ownerName}`,
      `${business.services.join(' ')} ${business.address} ${business.description} ${business.website} ${business.additionalWebsites.join(' ')}`
    );
    if (qLower && relevance <= 0) continue;
    matchedBusinesses.push({
      uid: `biz:${business.id}`,
      kind: 'business',
      business,
      isSponsored:
        business.isPromoted ||
        business.isPaid ||
        business.listingTier === 'featured' ||
        business.listingTier === 'paid',
      sortReviews: business.reviewCount,
      sortRating: business.averageRating,
      sortCreated: business.createdAtMs,
      relevance,
    });
  }

  const matchedAds: UnifiedFeedEntry[] = [];
  for (const ad of siteAds) {
    const relevance = scoreGoogleRelatedMatch(
      qLower,
      qTokens,
      ad.title,
      `${ad.eyebrow} ${ad.badgeText}`,
      ad.description
    );
    if (qLower && relevance <= 0) continue;
    matchedAds.push({
      uid: `ad:${ad.id}`,
      kind: 'ad',
      ad,
      isSponsored: true,
      sortReviews: ad.priority,
      sortRating: 7,
      sortCreated: ad.createdAtMs,
      relevance,
    });
  }

  const compareSerpEntries = (a: UnifiedFeedEntry, b: UnifiedFeedEntry) => {
    if (qLower && b.relevance !== a.relevance) {
      return b.relevance - a.relevance;
    }
    if (sortBy === 'most-reviewed') {
      if (b.sortReviews !== a.sortReviews) return b.sortReviews - a.sortReviews;
      if (b.sortRating !== a.sortRating) return b.sortRating - a.sortRating;
      return b.sortCreated - a.sortCreated;
    }
    if (sortBy === 'highest-rated') {
      if (b.sortRating !== a.sortRating) return b.sortRating - a.sortRating;
      return b.sortReviews - a.sortReviews;
    }
    return b.sortCreated - a.sortCreated;
  };

  // Only show sponsored entries that actually match the search (never pad empty results)
  const sponsoredMatches = [
    ...matchedItems.filter((e) => e.isSponsored),
    ...matchedBusinesses.filter((e) => e.isSponsored),
    ...matchedAds,
  ]
    .sort(compareSerpEntries)
    .slice(0, 3);

  const sponsoredUids = new Set(sponsoredMatches.map((e) => e.uid));

  const organicMatches = [...matchedItems, ...matchedBusinesses]
    .filter((e) => !sponsoredUids.has(e.uid))
    .sort(compareSerpEntries);

  const allResults = [...sponsoredMatches, ...organicMatches];

  const exactItem = qLower
    ? items.find((it) => it.nameLower === qLower || it.name.trim().toLowerCase() === qLower) ?? null
    : null;
  const exactBusiness = qLower
    ? businesses.find((b) => b.name.trim().toLowerCase() === qLower) ?? null
    : null;

  const ownProfileMatch =
    qLower &&
    myBusinessProfile &&
    scoreGoogleRelatedMatch(
      qLower,
      qTokens,
      myBusinessProfile.displayName,
      myBusinessProfile.website,
      myBusinessProfile.bio
    ) > 0
      ? myBusinessProfile
      : null;

  // Match a Business Page by searched name for the 40% right-hand Knowledge Panel
  let featuredBusiness: BusinessListing | null = exactBusiness;
  if (!featuredBusiness && qLower) {
    let bestBiz: BusinessListing | null = null;
    let bestScore = 0;
    for (const business of businesses) {
      const nameScore = scoreGoogleRelatedMatch(
        qLower,
        qTokens,
        business.name,
        business.ownerName,
        ''
      );
      if (nameScore >= 95) {
        const tieBreaker =
          nameScore * 1000 + business.reviewCount * 10 + business.averageRating;
        if (tieBreaker > bestScore) {
          bestScore = tieBreaker;
          bestBiz = business;
        }
      }
    }
    featuredBusiness = bestBiz;
  }

  // Build sponsored ads pool for the 40% right-hand panel (2-3 ads when no business page, up to 2 alongside business page)
  const activeAdsOnly = siteAds.filter((ad) => ad.status === 'active');
  const adPoolForSidebar: UnifiedFeedEntry[] = activeAdsOnly
    .map((ad) => {
      const rel = qLower
        ? scoreGoogleRelatedMatch(
            qLower,
            qTokens,
            ad.title,
            `${ad.eyebrow} ${ad.badgeText}`,
            ad.description
          )
        : 1;
      return {
        uid: `ad:${ad.id}`,
        kind: 'ad' as const,
        ad,
        isSponsored: true,
        sortReviews: ad.priority,
        sortRating: 7,
        sortCreated: ad.createdAtMs,
        relevance: rel,
      };
    })
    .sort((a, b) => {
      if (qLower && b.relevance !== a.relevance) return b.relevance - a.relevance;
      if (b.sortReviews !== a.sortReviews) return b.sortReviews - a.sortReviews;
      return b.sortCreated - a.sortCreated;
    });

  const extraSponsoredListings: UnifiedFeedEntry[] = [
    ...businesses
      .filter(
        (b) =>
          b.id !== featuredBusiness?.id &&
          (b.isPromoted ||
            b.isPaid ||
            b.listingTier === 'featured' ||
            b.listingTier === 'paid')
      )
      .map((b) => ({
        uid: `biz:${b.id}`,
        kind: 'business' as const,
        business: b,
        isSponsored: true,
        sortReviews: b.reviewCount,
        sortRating: b.averageRating,
        sortCreated: b.createdAtMs,
        relevance: qLower
          ? scoreGoogleRelatedMatch(
              qLower,
              qTokens,
              b.name,
              `${b.category} ${b.city}`,
              `${b.services.join(' ')} ${b.description}`
            )
          : 1,
      })),
    ...items
      .filter((it) => it.isSponsored)
      .map((it) => ({
        uid: `item:${it.id}`,
        kind: 'item' as const,
        item: it,
        isSponsored: true,
        sortReviews: it.reviewCount,
        sortRating: it.averageRating,
        sortCreated: it.createdAtMs,
        relevance: qLower
          ? scoreGoogleRelatedMatch(
              qLower,
              qTokens,
              it.name,
              `${it.brand} ${it.category} ${it.subCategory}`,
              it.description
            )
          : 1,
      })),
  ].sort((a, b) => {
    if (qLower && b.relevance !== a.relevance) return b.relevance - a.relevance;
    if (b.sortReviews !== a.sortReviews) return b.sortReviews - a.sortReviews;
    return b.sortRating - a.sortRating;
  });

  const sidebarTargetCount = featuredBusiness ? 2 : 3;
  const sidebarSponsoredEntries: UnifiedFeedEntry[] = [];
  const seenSidebarUids = new Set<string>();
  for (const cand of [...adPoolForSidebar, ...extraSponsoredListings]) {
    if (sidebarSponsoredEntries.length >= sidebarTargetCount) break;
    if (seenSidebarUids.has(cand.uid)) continue;
    seenSidebarUids.add(cand.uid);
    sidebarSponsoredEntries.push(cand);
  }

  return {
    sponsoredResults: sponsoredMatches,
    results: allResults,
    exactItem,
    exactBusiness,
    matchingOwnProfile: ownProfileMatch,
    featuredBusiness,
    sidebarSponsoredEntries,
  };
}
