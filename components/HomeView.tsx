'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  ArrowRight,
  Building2,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Code2,
  Crosshair,
  ExternalLink,
  Globe,
  Heart,
  LogIn,
  MapPin,
  Megaphone,
  MessageSquare,
  Plus,
  Search,
  SlidersHorizontal,
  Star,
  Tag,
  Trophy,
  UserCheck,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { useFirebase } from './FirebaseProvider';
import { SiteHeader } from './SiteHeader';
import { SiteFooter } from './SiteFooter';
import { ItemCard } from './ItemCard';
import { BusinessCard } from './BusinessCard';
import { SponsoredAdFeedCard } from './SponsoredAdFeedCard';
import { BusinessesProximityMap } from './BusinessesProximityMap';
import { SponsoredBusinessSlot } from './SponsoredBusinessSlot';
import { AddItemPanel, type AddItemMode } from './AddItemPanel';
import {
  FloatingPaginationDock,
  type PageSizeOption,
} from './FloatingPaginationDock';
import { CategoryIcon } from './CategoryIcon';
import { BusinessCategoryIcon } from './BusinessCategoryIcon';
import { StarDisplay } from './StarRating';
import {
  createCommunityItem,
  normalizeLookupName,
} from '@/lib/reviews-service';
import {
  haversineDistanceKm,
  parseLocationBusinessQuery,
  sanitizeAdDestinationUrl,
  sanitizeExternalUrl,
} from '@/lib/geo';
import {
  buildUnifiedLiveIndex,
  type LiveIndexSortOption,
} from '@/lib/live-index';
import {
  FEATURED_PRODUCT_SUBCATEGORIES,
  getBusinessCategoryTheme,
  getCategoryTheme,
  getPersonSubCategoryGroups,
  type BusinessCategory,
  type ItemCategory,
  type ReviewItem,
  type SiteAd,
} from '@/lib/types';

type SortOption = LiveIndexSortOption;
type ReviewFeedFilter = 'all' | 'person' | 'item' | 'business';

const STARTER_IDEAS: {
  name: string;
  category: ItemCategory;
  subCategory?: string;
  description: string;
}[] = [
  {
    name: 'Sony WH-1000XM5',
    category: 'Product',
    subCategory: 'Audio & Wearables',
    description:
      'Flagship wireless over-ear headphones known for adaptive active noise cancellation, 30-hour battery life, multipoint Bluetooth pairing, and lightweight comfort for travel and daily focus.',
  },
  {
    name: 'Kyoto, Japan',
    category: 'Place',
    description:
      'Historic cultural capital celebrated for serene bamboo groves, centuries-old wooden temples, seasonal kaiseki dining, and walkable traditional neighborhoods.',
  },
  {
    name: 'Inception (2010)',
    category: 'Movie & Show',
    description:
      'Sci-fi heist thriller directed by Christopher Nolan exploring layered dream architecture, practical action choreography, and an iconic Hans Zimmer score.',
  },
  {
    name: 'Remote Work',
    category: 'Concept',
    description:
      'Distributed work model enabling teams to collaborate asynchronously from anywhere while balancing deep focus, autonomy, and flexible schedules.',
  },
  {
    name: 'Espresso',
    category: 'Food & Drink',
    description:
      'Concentrated Italian coffee brewed under high pressure, prized for velvety crema, rich aromatics, and balanced sweetness.',
  },
  {
    name: 'Atomic Habits',
    category: 'Book',
    description:
      'Practical framework by James Clear demonstrating how small 1% daily habits compound into lasting behavioral change.',
  },
];

const FAQ_ITEMS = [
  {
    tag: 'SCALE',
    q: 'How does the 1–7 star rating scale work?',
    a: 'Every item and published business on Evereview is rated on a nuanced 1–7 star scale (from 1 Awful up to 7 Exceptional), giving the community finer accuracy than standard 5-star systems.',
    ctaLabel: 'Explore Live Directory',
    ctaHref: '#most-reviewed',
  },
  {
    tag: 'ITEMS',
    q: 'How long can item descriptions be?',
    a: 'When adding products, mobile phones, shows, places, or people, you can write clear multi-paragraph descriptions of up to 500 words so readers get meaningful context before reviewing.',
    ctaLabel: 'Browse Items',
    ctaHref: '#most-reviewed',
  },
  {
    tag: 'DUPLICATES',
    q: 'What happens if someone tries to add an item that already exists?',
    a: 'Evereview checks the shared community index before creating a new item. If another user already published it, Evereview shows an "Already Added" notice and links straight to the existing page so all ratings stay unified.',
    ctaLabel: 'Search the Index',
    ctaHref: '#search-index',
  },
  {
    tag: 'BUSINESSES',
    q: 'How do Business Profiles, Drafts, and Location Search work?',
    a: 'Any signed-in user can open a Business Profile and list multiple businesses under it with photos, videos, contact info, and a free Leaflet map pin. Listings remain private drafts until published, and visitors can search by category and GPS proximity.',
    ctaLabel: 'Open Business Profile',
    ctaHref: '/profile',
  },
  {
    tag: 'REVIEWS',
    q: 'Can I update my 1–7 star review later?',
    a: 'Yes. Each signed-in member keeps one unified review per item or business and can edit their star rating or written review anytime — the community average updates immediately.',
    ctaLabel: 'Read Latest Reviews',
    ctaHref: '#latest-reviews',
  },
];

export function HomeView({
  initialQuery = '',
  initialCategory = '',
  initialSubCategory = '',
  initialBrand = '',
}: {
  initialQuery?: string;
  initialCategory?: string;
  initialSubCategory?: string;
  initialBrand?: string;
}) {
  const router = useRouter();
  const searchInputRef = useRef<HTMLInputElement>(null);
  const heroSearchWrapRef = useRef<HTMLDivElement>(null);
  const {
    user,
    isAdmin,
    signInWithGoogle,
    authBusy,
    items,
    businesses,
    myBusinessProfile,
    siteAds,
    donationConfig,
    categories,
    subCategoriesMap,
    brands,
    businessCategories,
    businessServicesMap,
    reviews,
    loadingData,
    dataError,
  } = useFirebase();

  const peopleItems = useMemo(
    () => items.filter((item) => item.category === 'Person'),
    [items]
  );

  const nonPersonItems = useMemo(
    () => items.filter((item) => item.category !== 'Person'),
    [items]
  );

  const itemCategories = useMemo(
    () => categories.filter((cat) => cat !== 'Person'),
    [categories]
  );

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
    for (const it of nonPersonItems) {
      const clean = (it.brand || '').trim();
      if (!clean) continue;
      const lower = clean.toLowerCase();
      if (!seen.has(lower)) {
        seen.add(lower);
        list.push(clean);
      }
    }
    return list;
  }, [brands, nonPersonItems]);

  const isPersonRouteInit = initialCategory === 'Person';

  const resolvedInitialCat: ItemCategory | 'All' =
    !isPersonRouteInit && itemCategories.includes(initialCategory)
      ? initialCategory
      : 'All';

  const resolvedInitialSub =
    resolvedInitialCat !== 'All' &&
    (subCategoriesMap[resolvedInitialCat] || []).includes(initialSubCategory)
      ? initialSubCategory
      : 'All';

  const resolvedInitialPersonSub =
    isPersonRouteInit &&
    (subCategoriesMap['Person'] || []).includes(initialSubCategory)
      ? initialSubCategory
      : 'All';

  const resolvedInitialBrand = (() => {
    const raw = initialBrand.trim();
    if (!raw || isPersonRouteInit) return 'All';
    const match = allKnownBrands.find((b) => b.toLowerCase() === raw.toLowerCase());
    return match || raw;
  })();

  // Hero global live search state (searches People + Items + Businesses)
  const [liveSearchOpen, setLiveSearchOpen] = useState(false);
  const [heroQuery, setHeroQuery] = useState(initialQuery);

  // Section 1: People Section state
  const PEOPLE_PAGE_SIZE = 6;
  const [peopleQuery, setPeopleQuery] = useState(isPersonRouteInit ? initialQuery : '');
  const [peopleSort, setPeopleSort] = useState<SortOption>('most-reviewed');
  const [selectedPersonGroup, setSelectedPersonGroup] = useState<string>('All');
  const [selectedPersonRole, setSelectedPersonRole] = useState<string>(
    resolvedInitialPersonSub
  );
  const [selectedPersonCountry, setSelectedPersonCountry] = useState<string>('All');
  const [peoplePage, setPeoplePage] = useState<number>(1);
  const [showAddPersonForm, setShowAddPersonForm] = useState(false);
  const [showPeopleFilters, setShowPeopleFilters] = useState(false);

  // Section 2: Item Section state (non-Person items only)
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<PageSizeOption>(10);
  const [searchQuery, setSearchQuery] = useState(
    isPersonRouteInit ? '' : initialQuery
  );
  const [prevInitialQuery, setPrevInitialQuery] = useState(initialQuery);
  if (initialQuery !== prevInitialQuery) {
    setPrevInitialQuery(initialQuery);
    setHeroQuery(initialQuery);
    if (isPersonRouteInit) {
      setPeopleQuery(initialQuery);
      setPeoplePage(1);
    } else {
      setSearchQuery(initialQuery);
      setCurrentPage(1);
    }
  }

  const [selectedCategory, setSelectedCategory] = useState<ItemCategory | 'All'>(
    resolvedInitialCat
  );
  const [selectedSubCategory, setSelectedSubCategory] = useState<string>(resolvedInitialSub);
  const [selectedBrand, setSelectedBrand] = useState<string>(resolvedInitialBrand);
  const [prevRouteFilters, setPrevRouteFilters] = useState(
    `${initialCategory}::${resolvedInitialCat}::${resolvedInitialSub}::${resolvedInitialPersonSub}::${resolvedInitialBrand}`
  );
  if (
    `${initialCategory}::${resolvedInitialCat}::${resolvedInitialSub}::${resolvedInitialPersonSub}::${resolvedInitialBrand}` !==
    prevRouteFilters
  ) {
    setPrevRouteFilters(
      `${initialCategory}::${resolvedInitialCat}::${resolvedInitialSub}::${resolvedInitialPersonSub}::${resolvedInitialBrand}`
    );
    setSelectedCategory(resolvedInitialCat);
    setSelectedSubCategory(resolvedInitialSub);
    setSelectedBrand(resolvedInitialBrand);
    setSelectedPersonRole(resolvedInitialPersonSub);
    setSelectedPersonGroup('All');
    setCurrentPage(1);
    setPeoplePage(1);
  }

  const [sortBy, setSortBy] = useState<SortOption>('most-reviewed');
  const [showAddForm, setShowAddForm] = useState(false);
  const [showItemFilters, setShowItemFilters] = useState(false);
  const [addPanelMode, setAddPanelMode] = useState<AddItemMode>('single');
  const [heroSlide, setHeroSlide] = useState<number>(0);
  const [sponsoredIdx, setSponsoredIdx] = useState<number>(0);
  const [failedHeroImgUrl, setFailedHeroImgUrl] = useState<string | null>(null);
  const [toolsSlide, setToolsSlide] = useState<number>(0);
  const [reviewFeedFilter, setReviewFeedFilter] = useState<ReviewFeedFilter>('all');
  const [faqQuery, setFaqQuery] = useState('');
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);
  const [seedingId, setSeedingId] = useState<string | null>(null);

  useEffect(() => {
    if (!liveSearchOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLiveSearchOpen(false);
    };
    const handleClickOutside = (e: MouseEvent | TouchEvent) => {
      if (
        heroSearchWrapRef.current &&
        !heroSearchWrapRef.current.contains(e.target as Node)
      ) {
        setLiveSearchOpen(false);
      }
    };
    document.addEventListener('keydown', handleKey);
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('touchstart', handleClickOutside);
    return () => {
      document.removeEventListener('keydown', handleKey);
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
    };
  }, [liveSearchOpen]);

  // Section 3: Location-Based Business Search
  const BIZ_PAGE_SIZE = 6;
  const [bizSearchInput, setBizSearchInput] = useState('');
  const [bizCategory, setBizCategory] = useState<BusinessCategory | 'All'>('All');
  const [bizService, setBizService] = useState<string>('All');
  const [locationInput, setLocationInput] = useState('');
  const [bizPage, setBizPage] = useState<number>(1);
  const [userSearchPoint, setUserSearchPoint] = useState<{
    lat: number;
    lng: number;
    label: string;
  } | null>(null);
  const [geoBusy, setGeoBusy] = useState(false);
  const [geoStatusMsg, setGeoStatusMsg] = useState<string | null>(null);

  const normalizedHeroQuery = normalizeLookupName(heroQuery);
  const normalizedPeopleQuery = normalizeLookupName(peopleQuery);
  const normalizedQuery = normalizeLookupName(searchQuery);

  // People Section Filtering & Sorting
  const personRoles = useMemo(
    () => subCategoriesMap['Person'] || [],
    [subCategoriesMap]
  );

  const personSubGroups = useMemo(
    () => getPersonSubCategoryGroups(personRoles),
    [personRoles]
  );

  const personRoleCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const role of personRoles) counts[role] = 0;
    for (const person of peopleItems) {
      if (person.subCategory) {
        counts[person.subCategory] = (counts[person.subCategory] || 0) + 1;
      }
    }
    return counts;
  }, [peopleItems, personRoles]);

  const personGroupCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const grp of personSubGroups) counts[grp.label] = 0;
    for (const person of peopleItems) {
      if (!person.subCategory) continue;
      const lowerSub = person.subCategory.toLowerCase();
      for (const grp of personSubGroups) {
        if (grp.items.some((s) => s.toLowerCase() === lowerSub)) {
          counts[grp.label] = (counts[grp.label] || 0) + 1;
        }
      }
    }
    return counts;
  }, [peopleItems, personSubGroups]);

  const activePersonGroupObj = useMemo(() => {
    if (selectedPersonGroup !== 'All') {
      return personSubGroups.find((g) => g.label === selectedPersonGroup) || null;
    }
    if (selectedPersonRole !== 'All') {
      return (
        personSubGroups.find((g) =>
          g.items.some((s) => s.toLowerCase() === selectedPersonRole.toLowerCase())
        ) || null
      );
    }
    return null;
  }, [selectedPersonGroup, selectedPersonRole, personSubGroups]);

  const peopleExactMatch = useMemo(() => {
    if (!normalizedPeopleQuery) return null;
    return (
      peopleItems.find(
        (person) =>
          person.nameLower === normalizedPeopleQuery ||
          normalizeLookupName(person.name) === normalizedPeopleQuery
      ) ?? null
    );
  }, [peopleItems, normalizedPeopleQuery]);

  const personCountriesList = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const person of peopleItems) {
      if (person.country) {
        counts[person.country] = (counts[person.country] || 0) + 1;
      }
    }
    return Object.entries(counts)
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([country, count]) => ({ country, count }));
  }, [peopleItems]);

  const filteredPeople = useMemo(() => {
    const activeGroupLowerSet =
      selectedPersonRole === 'All' && selectedPersonGroup !== 'All'
        ? new Set(
            (
              personSubGroups.find((g) => g.label === selectedPersonGroup)?.items || []
            ).map((s) => s.toLowerCase())
          )
        : null;

    const matched = peopleItems.filter((person) => {
      if (selectedPersonRole !== 'All' && person.subCategory !== selectedPersonRole) {
        return false;
      }
      if (
        activeGroupLowerSet &&
        !activeGroupLowerSet.has((person.subCategory || '').toLowerCase())
      ) {
        return false;
      }
      if (
        selectedPersonCountry !== 'All' &&
        person.country.toLowerCase() !== selectedPersonCountry.toLowerCase()
      ) {
        return false;
      }
      if (!normalizedPeopleQuery) return true;
      return (
        person.nameLower.includes(normalizedPeopleQuery) ||
        person.subCategory.toLowerCase().includes(normalizedPeopleQuery) ||
        person.country.toLowerCase().includes(normalizedPeopleQuery) ||
        person.description.toLowerCase().includes(normalizedPeopleQuery) ||
        person.createdByName.toLowerCase().includes(normalizedPeopleQuery)
      );
    });

    return [...matched].sort((a, b) => {
      if (peopleSort === 'most-reviewed') {
        if (b.reviewCount !== a.reviewCount) return b.reviewCount - a.reviewCount;
        if (b.averageRating !== a.averageRating) return b.averageRating - a.averageRating;
        return b.createdAtMs - a.createdAtMs;
      }
      if (peopleSort === 'highest-rated') {
        if (b.averageRating !== a.averageRating) return b.averageRating - a.averageRating;
        return b.reviewCount - a.reviewCount;
      }
      return b.createdAtMs - a.createdAtMs;
    });
  }, [
    peopleItems,
    selectedPersonRole,
    selectedPersonGroup,
    selectedPersonCountry,
    personSubGroups,
    normalizedPeopleQuery,
    peopleSort,
  ]);

  const peopleTotalPages = Math.max(
    1,
    Math.ceil(filteredPeople.length / PEOPLE_PAGE_SIZE)
  );
  const safePeoplePage = Math.min(Math.max(1, peoplePage), peopleTotalPages);
  const paginatedPeople = useMemo(() => {
    const start = (safePeoplePage - 1) * PEOPLE_PAGE_SIZE;
    return filteredPeople.slice(start, start + PEOPLE_PAGE_SIZE);
  }, [filteredPeople, safePeoplePage]);

  const shouldOfferAddPerson =
    showAddPersonForm || (normalizedPeopleQuery.length >= 2 && !peopleExactMatch);

  // Item Section Filtering & Index (non-Person items only)
  const exactMatch = useMemo(() => {
    if (!normalizedQuery) return null;
    return (
      nonPersonItems.find(
        (item) =>
          item.nameLower === normalizedQuery ||
          normalizeLookupName(item.name) === normalizedQuery
      ) ?? null
    );
  }, [nonPersonItems, normalizedQuery]);

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = {
      All: nonPersonItems.length,
      Person: peopleItems.length,
    };
    for (const cat of itemCategories) counts[cat] = 0;
    for (const item of nonPersonItems) {
      counts[item.category] = (counts[item.category] || 0) + 1;
    }
    return counts;
  }, [nonPersonItems, peopleItems.length, itemCategories]);

  const featuredAllCat: ItemCategory = itemCategories.includes('Product')
    ? 'Product'
    : itemCategories[0] || 'Product';

  const subCategoryCounts = useMemo(() => {
    const targetCat: ItemCategory =
      selectedCategory === 'All' ? featuredAllCat : selectedCategory;
    const counts: Record<string, number> = {};
    for (const sub of subCategoriesMap[targetCat] || []) {
      counts[sub] = 0;
    }
    for (const item of nonPersonItems) {
      if (item.category === targetCat && item.subCategory) {
        counts[item.subCategory] = (counts[item.subCategory] || 0) + 1;
      }
    }
    return counts;
  }, [nonPersonItems, selectedCategory, featuredAllCat, subCategoriesMap]);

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
    for (const b of allKnownBrands) {
      counts[b] = 0;
    }
    for (const item of nonPersonItems) {
      if (selectedCategory !== 'All' && item.category !== selectedCategory) continue;
      if (selectedSubCategory !== 'All' && item.subCategory !== selectedSubCategory) continue;
      if (!item.brand) continue;
      const canonical =
        allKnownBrands.find((b) => b.toLowerCase() === item.brand.toLowerCase()) ||
        item.brand;
      counts[canonical] = (counts[canonical] || 0) + 1;
    }
    return counts;
  }, [nonPersonItems, allKnownBrands, selectedCategory, selectedSubCategory]);

  const orderedBrandsForFilter = useMemo(() => {
    return [...allKnownBrands].sort((a, b) => {
      const diff = (brandCounts[b] || 0) - (brandCounts[a] || 0);
      if (diff !== 0) return diff;
      return allKnownBrands.indexOf(a) - allKnownBrands.indexOf(b);
    });
  }, [allKnownBrands, brandCounts]);

  const filteredItems = useMemo(() => {
    return nonPersonItems.filter((item) => {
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
      if (!normalizedQuery) return true;
      return (
        item.nameLower.includes(normalizedQuery) ||
        item.brand.toLowerCase().includes(normalizedQuery) ||
        item.category.toLowerCase().includes(normalizedQuery) ||
        item.subCategory.toLowerCase().includes(normalizedQuery) ||
        item.description.toLowerCase().includes(normalizedQuery) ||
        item.createdByName.toLowerCase().includes(normalizedQuery)
      );
    });
  }, [
    nonPersonItems,
    selectedCategory,
    selectedSubCategory,
    selectedBrand,
    normalizedQuery,
  ]);

  const {
    topSponsoredEntries,
    combinedLiveEntries,
  } = useMemo(
    () =>
      buildUnifiedLiveIndex({
        items: nonPersonItems,
        businesses: [],
        siteAds,
        filteredItems,
        filteredBusinesses: [],
        myBusinessProfile: null,
        normalizedQuery,
        sortBy,
        indexScope: 'items',
      }),
    [nonPersonItems, siteAds, filteredItems, normalizedQuery, sortBy]
  );

  // Hero instant global search across People + Items + Businesses (grouped section-wise)
  const {
    instantLiveEntries,
    matchingOwnProfile,
    heroInstantAds,
    heroInstantPeople,
    heroInstantItems,
    heroInstantBusinesses,
  } = useMemo(() => {
    if (!normalizedHeroQuery) {
      return {
        instantLiveEntries: [],
        matchingOwnProfile: null,
        heroInstantAds: [],
        heroInstantPeople: [],
        heroInstantItems: [],
        heroInstantBusinesses: [],
      };
    }
    const heroItems = items.filter(
      (item) =>
        item.nameLower.includes(normalizedHeroQuery) ||
        item.brand.toLowerCase().includes(normalizedHeroQuery) ||
        item.country.toLowerCase().includes(normalizedHeroQuery) ||
        item.category.toLowerCase().includes(normalizedHeroQuery) ||
        item.subCategory.toLowerCase().includes(normalizedHeroQuery) ||
        item.description.toLowerCase().includes(normalizedHeroQuery) ||
        item.createdByName.toLowerCase().includes(normalizedHeroQuery)
    );
    const heroBusinesses = businesses.filter((b) => {
      const hay = `${b.name} ${b.ownerName} ${b.category} ${b.services.join(' ')} ${b.city} ${b.address} ${b.description} ${b.website} ${b.additionalWebsites.join(' ')}`.toLowerCase();
      return hay.includes(normalizedHeroQuery);
    });
    const built = buildUnifiedLiveIndex({
      items,
      businesses,
      siteAds,
      filteredItems: heroItems,
      filteredBusinesses: heroBusinesses,
      myBusinessProfile,
      normalizedQuery: normalizedHeroQuery,
      sortBy: 'most-reviewed',
      indexScope: 'all',
    });

    const adsOnly = built.instantLiveEntries.filter((e) => e.kind === 'ad');
    const peopleOnly = built.instantLiveEntries.filter(
      (e): e is Extract<(typeof built.instantLiveEntries)[number], { kind: 'item' }> =>
        e.kind === 'item' && e.item.category === 'Person'
    );
    const itemsOnly = built.instantLiveEntries.filter(
      (e): e is Extract<(typeof built.instantLiveEntries)[number], { kind: 'item' }> =>
        e.kind === 'item' && e.item.category !== 'Person'
    );
    const businessesOnly = built.instantLiveEntries.filter(
      (e): e is Extract<(typeof built.instantLiveEntries)[number], { kind: 'business' }> =>
        e.kind === 'business'
    );

    return {
      ...built,
      heroInstantAds: adsOnly,
      heroInstantPeople: peopleOnly,
      heroInstantItems: itemsOnly,
      heroInstantBusinesses: businessesOnly,
    };
  }, [items, businesses, siteAds, myBusinessProfile, normalizedHeroQuery]);

  const totalPages = Math.max(1, Math.ceil(combinedLiveEntries.length / pageSize));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const pageStartIndex =
    combinedLiveEntries.length === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const pageEndIndex = Math.min(safePage * pageSize, combinedLiveEntries.length);

  const paginatedLiveEntries = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return combinedLiveEntries.slice(start, start + pageSize);
  }, [combinedLiveEntries, safePage, pageSize]);

  const scrollToDirectory = () => {
    document
      .getElementById('most-reviewed')
      ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handlePageChange = (nextPage: number) => {
    const clamped = Math.min(Math.max(1, nextPage), totalPages);
    setCurrentPage(clamped);
    const dirEl = document.getElementById('most-reviewed');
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

  const parsedBizIntent = useMemo(
    () => parseLocationBusinessQuery(bizSearchInput, businessCategories),
    [bizSearchInput, businessCategories]
  );

  const effectiveBizCategory =
    bizCategory !== 'All' ? bizCategory : parsedBizIntent.category;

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

    if (userSearchPoint) {
      withDist.sort((a, b) => {
        const da = a.distanceKm ?? Number.POSITIVE_INFINITY;
        const db = b.distanceKm ?? Number.POSITIVE_INFINITY;
        if (da !== db) return da - db;
        return b.business.reviewCount - a.business.reviewCount;
      });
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
  ]);

  const bizTotalPages = Math.max(
    1,
    Math.ceil(filteredBusinessesWithDistance.length / BIZ_PAGE_SIZE)
  );
  const safeBizPage = Math.min(Math.max(1, bizPage), bizTotalPages);
  const paginatedBusinesses = useMemo(() => {
    const start = (safeBizPage - 1) * BIZ_PAGE_SIZE;
    return filteredBusinessesWithDistance.slice(start, start + BIZ_PAGE_SIZE);
  }, [filteredBusinessesWithDistance, safeBizPage]);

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
        if (b.averageRating !== a.averageRating) return b.averageRating - a.averageRating;
        return b.reviewCount - a.reviewCount;
      })
      .slice(0, 2);
  }, [businesses]);

  const heroCustomAds = useMemo(
    () => siteAds.filter((a) => a.placement === 'hero'),
    [siteAds]
  );

  const mapSlot1Ad = useMemo(
    () => siteAds.find((a) => a.placement === 'map_slot_1') ?? null,
    [siteAds]
  );

  const mapSlot2Ad = useMemo(
    () => siteAds.find((a) => a.placement === 'map_slot_2') ?? null,
    [siteAds]
  );

  const directoryBannerAd = useMemo(
    () => siteAds.find((a) => a.placement === 'directory_banner') ?? null,
    [siteAds]
  );

  const sponsoredItems = useMemo(() => {
    return [...items]
      .filter((item) => item.isSponsored)
      .sort((a, b) => {
        const aHasImg = sanitizeExternalUrl(a.imageUrl || '') ? 1 : 0;
        const bHasImg = sanitizeExternalUrl(b.imageUrl || '') ? 1 : 0;
        if (bHasImg !== aHasImg) return bHasImg - aHasImg;
        if (b.reviewCount !== a.reviewCount) return b.reviewCount - a.reviewCount;
        if (b.averageRating !== a.averageRating) return b.averageRating - a.averageRating;
        return b.updatedAtMs - a.updatedAtMs;
      });
  }, [items]);

  const heroSponsoredEntries = useMemo(() => {
    const entries: (
      | { kind: 'ad'; ad: SiteAd }
      | { kind: 'item'; item: ReviewItem }
    )[] = [
      ...heroCustomAds.map((ad) => ({ kind: 'ad' as const, ad })),
      ...sponsoredItems.map((item) => ({ kind: 'item' as const, item })),
    ];
    return entries;
  }, [heroCustomAds, sponsoredItems]);

  useEffect(() => {
    if (heroSponsoredEntries.length <= 1) return;
    const timer = setInterval(() => {
      setSponsoredIdx((prev) => (prev + 1) % heroSponsoredEntries.length);
    }, 6500);
    return () => clearInterval(timer);
  }, [heroSponsoredEntries.length]);

  const activeHeroEntry = useMemo(() => {
    if (heroSponsoredEntries.length === 0) return null;
    return heroSponsoredEntries[sponsoredIdx % heroSponsoredEntries.length] ?? null;
  }, [heroSponsoredEntries, sponsoredIdx]);

  const spotlightItem = useMemo(() => {
    if (activeHeroEntry?.kind === 'item') return activeHeroEntry.item;
    return sponsoredItems[0] ?? null;
  }, [activeHeroEntry, sponsoredItems]);

  const spotlightBusiness = useMemo(() => businesses[0] ?? null, [businesses]);

  const spotlightLatestReview = useMemo(() => {
    if (!spotlightItem) return null;
    return (
      reviews.find(
        (r) =>
          (r.targetId === spotlightItem.id || r.itemId === spotlightItem.id) &&
          r.text.trim().length > 0
      ) ?? null
    );
  }, [reviews, spotlightItem]);

  const filteredReviewsFeed = useMemo(() => {
    const base =
      reviewFeedFilter === 'all'
        ? reviews
        : reviewFeedFilter === 'business'
        ? reviews.filter((r) => r.targetType === 'business')
        : reviewFeedFilter === 'person'
        ? reviews.filter(
            (r) => (r.targetType || 'item') !== 'business' && r.itemCategory === 'Person'
          )
        : reviews.filter(
            (r) => (r.targetType || 'item') !== 'business' && r.itemCategory !== 'Person'
          );
    return base.slice(0, 7);
  }, [reviews, reviewFeedFilter]);

  const topRatedPeople = useMemo(() => {
    return [...peopleItems]
      .filter((item) => item.reviewCount > 0)
      .sort((a, b) => {
        if (b.averageRating !== a.averageRating) return b.averageRating - a.averageRating;
        return b.reviewCount - a.reviewCount;
      })
      .slice(0, 6);
  }, [peopleItems]);

  const topRatedItems = useMemo(() => {
    return [...nonPersonItems]
      .filter((item) => item.reviewCount > 0)
      .sort((a, b) => {
        if (b.averageRating !== a.averageRating) return b.averageRating - a.averageRating;
        return b.reviewCount - a.reviewCount;
      })
      .slice(0, 6);
  }, [nonPersonItems]);

  const peopleReviewsCount = useMemo(
    () => peopleItems.reduce((sum, person) => sum + person.reviewCount, 0),
    [peopleItems]
  );

  const itemReviewsCount = useMemo(
    () => nonPersonItems.reduce((sum, item) => sum + item.reviewCount, 0),
    [nonPersonItems]
  );

  const totalReviewsCount = useMemo(
    () =>
      items.reduce((sum, item) => sum + item.reviewCount, 0) +
      businesses.reduce((sum, biz) => sum + biz.reviewCount, 0),
    [items, businesses]
  );

  const shouldOfferAddOnSpot =
    showAddForm || (normalizedQuery.length >= 2 && !exactMatch);

  const handleUseMyGpsForSearch = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGeoStatusMsg('Browser geolocation is unavailable. Type a city or address instead.');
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
          // Keep default label
        }
        setUserSearchPoint({ lat, lng, label });
        setGeoStatusMsg(`Sorted by distance from ${label}.`);
        setGeoBusy(false);
      },
      () => {
        setGeoBusy(false);
        setGeoStatusMsg('Location permission denied. Enter a city or address to sort by distance.');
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
      const res = await fetch(`/api/geocode?address=${encodeURIComponent(targetArea)}`);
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

  const handleQuickAddStarter = async (starter: (typeof STARTER_IDEAS)[number]) => {
    const existing = items.find(
      (i) => normalizeLookupName(i.name) === normalizeLookupName(starter.name)
    );
    if (existing) {
      router.push(`/items/${existing.id}`);
      return;
    }

    let activeUser = user;
    if (!activeUser) {
      activeUser = await signInWithGoogle();
      if (!activeUser) return;
    }
    setSeedingId(starter.name);
    try {
      const result = await createCommunityItem({
        user: activeUser,
        name: starter.name,
        category: starter.category,
        subCategory: starter.subCategory || '',
        description: starter.description,
        isSponsored: false,
        allowedCategories: categories,
        subCategoriesMap,
      });
      if (result.status === 'existing') {
        router.push(`/items/${result.item.id}`);
      } else {
        router.push(`/items/${result.itemId}`);
      }
    } finally {
      setSeedingId(null);
    }
  };

  const openAddPersonSection = () => {
    setShowAddPersonForm(true);
    document.getElementById('people-section')?.scrollIntoView({ behavior: 'smooth' });
  };

  const openAddItemSection = () => {
    setAddPanelMode('single');
    setShowAddForm(true);
    document.getElementById('most-reviewed')?.scrollIntoView({ behavior: 'smooth' });
  };

  const openJsonImportSection = () => {
    setAddPanelMode(isAdmin ? 'json' : 'single');
    setShowAddForm(true);
    document.getElementById('most-reviewed')?.scrollIntoView({ behavior: 'smooth' });
  };

  const scrollToSearchAndAdd = () => {
    setAddPanelMode('single');
    setShowAddForm(true);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      setTimeout(() => {
        searchInputRef.current?.focus();
      }, 300);
    }
  };

  const handleHeroSearchSubmit = () => {
    setLiveSearchOpen(false);
    const trimmed = heroQuery.trim();
    if (trimmed) {
      router.push(`/live-index/results?q=${encodeURIComponent(trimmed)}`);
      return;
    }
    document.getElementById('people-section')?.scrollIntoView({ behavior: 'smooth' });
  };

  // Determine active hero right-card slide content
  const activeSlideKind = heroSlide % 3;

  return (
    <div className="min-h-screen flex flex-col">
      <SiteHeader />

      {/* TEAL GRADIENT LIVE PULSE BAR */}
      <div className="bg-gradient-to-r from-[#16B59C] via-[#109D94] to-[#0D7E8A] text-white border-b border-white/15">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-3 text-[11px] font-extrabold uppercase tracking-wider">
          <Link
            href="/live-index"
            className="inline-flex items-center gap-2 hover:underline underline-offset-4"
          >
            <span className="text-[#08141E] bg-[#EDE722] px-2 py-0.5 rounded">LIVE</span>
            <span>
              1–7 Star Community Directory — Dedicated People, Items &amp; Business Sections
            </span>
            <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          </Link>

          <div className="flex flex-wrap items-center gap-4 tabular-nums text-white/95">
            <span>{peopleItems.length} People</span>
            <span aria-hidden="true">·</span>
            <span>{nonPersonItems.length} Items</span>
            <span aria-hidden="true">·</span>
            <span>{businesses.length} Businesses</span>
            <span aria-hidden="true">·</span>
            <span>{totalReviewsCount} Reviews</span>
            {donationConfig.enabled && (
              <>
                <span aria-hidden="true">·</span>
                <Link
                  href="/donate"
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#08141E]/85 text-[#EDE722] hover:bg-[#08141E] transition-colors"
                >
                  <Heart className="w-3 h-3" aria-hidden="true" />
                  <span>Donate (Optional)</span>
                </Link>
              </>
            )}
          </div>
        </div>
      </div>

      <main className="flex-1">
        {/* HERO SECTION: CINEMATIC DARK HERO WITH GLOBAL SEARCH & LIVE SPOTLIGHT */}
        <section id="search-index" className="contour-dark-bg text-white relative overflow-hidden">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 pt-10 pb-12 sm:pt-14 sm:pb-16 space-y-8 relative z-10">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2 }}
                className="lg:col-span-7 flex flex-col justify-between gap-6"
              >
                <div className="space-y-4">
                  <div className="text-xs font-extrabold uppercase tracking-widest text-[#16B59C]">
                    Three Dedicated Directories · People · Items · Businesses
                  </div>

                  <h1 className="font-display text-5xl sm:text-7xl font-extrabold italic uppercase leading-[0.92] tracking-tight [text-wrap:balance]">
                    Rate Anything. Find Trusted Locals.
                  </h1>

                  <p className="text-sm sm:text-base text-slate-300 max-w-xl leading-relaxed">
                    Browse People, Products &amp; Places, and Local Businesses in three clean, separate sections on the 1–7 star community rating scale.
                  </p>
                </div>

                {/* Search Box Integrated into Hero with Live Google-Style Results */}
                <div className="max-w-2xl space-y-4">
                  <div ref={heroSearchWrapRef} className="relative">
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        handleHeroSearchSubmit();
                      }}
                      className="flex items-stretch gap-2 bg-white rounded-xl p-1.5 shadow-xl"
                    >
                      <div className="flex-1 flex items-center gap-3 px-3 min-w-0">
                        <Search className="w-5 h-5 text-[#5A606B] shrink-0" aria-hidden="true" />
                        <input
                          ref={searchInputRef}
                          id="evereview-global-search"
                          type="search"
                          value={heroQuery}
                          onFocus={() => {
                            if (heroQuery.trim().length > 0) setLiveSearchOpen(true);
                          }}
                          onChange={(e) => {
                            const val = e.target.value;
                            setHeroQuery(val);
                            setLiveSearchOpen(val.trim().length > 0);
                          }}
                          placeholder="Search people, items, businesses, brands, or professions..."
                          className="w-full min-h-[44px] bg-transparent text-sm sm:text-base font-medium text-[#08141E] placeholder:text-[#6B7280] focus:outline-none"
                        />
                        {heroQuery && (
                          <button
                            type="button"
                            onClick={() => {
                              setHeroQuery('');
                              setLiveSearchOpen(false);
                            }}
                            aria-label="Clear search"
                            className="min-w-[36px] min-h-[36px] rounded-md flex items-center justify-center text-[#5A606B] hover:text-[#08141E]"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                      <button
                        type="submit"
                        className="min-h-[44px] px-4 sm:px-5 rounded-lg bg-[#EDE722] text-[#08141E] text-xs font-extrabold uppercase tracking-wider hover:bg-[#F5F049] transition-colors whitespace-nowrap shrink-0 flex items-center gap-2"
                      >
                        <span>{normalizedHeroQuery ? 'Search Results' : 'Explore'}</span>
                        <ArrowRight className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </form>

                    {/* Section-Wise Instant Live Search Dropdown (People, Items, Businesses Separated) */}
                    <AnimatePresence>
                      {liveSearchOpen && normalizedHeroQuery.length > 0 && (
                        <motion.div
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: 6 }}
                          transition={{ duration: 0.14 }}
                          role="region"
                          aria-live="polite"
                          aria-label="Instant section-wise search results"
                          className="absolute left-0 right-0 top-full mt-2 z-50 bg-white text-[#08141E] rounded-2xl border-2 border-[#08141E] shadow-2xl overflow-hidden"
                        >
                          <div className="px-4 py-2.5 bg-[#08141E] text-white flex flex-wrap items-center justify-between gap-2 text-[11px] font-extrabold uppercase tracking-wider">
                            <span className="truncate text-[#EDE722]">
                              Section-Wise Search · {heroInstantPeople.length} People ·{' '}
                              {heroInstantItems.length} Items ·{' '}
                              {heroInstantBusinesses.length + (matchingOwnProfile ? 1 : 0)}{' '}
                              Businesses
                            </span>
                            <div className="flex items-center gap-2.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  const q = heroQuery.trim();
                                  setPeopleQuery(q);
                                  setSearchQuery(q);
                                  setBizSearchInput(q);
                                  setPeoplePage(1);
                                  setCurrentPage(1);
                                  setBizPage(1);
                                  setLiveSearchOpen(false);
                                  document
                                    .getElementById('people-section')
                                    ?.scrollIntoView({ behavior: 'smooth' });
                                }}
                                className="px-2.5 py-1 rounded bg-[#EDE722] text-[#08141E] hover:bg-[#F5F049] whitespace-nowrap shrink-0 transition-colors"
                              >
                                Filter Home Sections
                              </button>
                              <Link
                                href={`/live-index/results?q=${encodeURIComponent(heroQuery.trim())}`}
                                onClick={() => setLiveSearchOpen(false)}
                                className="text-[#16B59C] hover:underline whitespace-nowrap shrink-0"
                              >
                                Full Results Page →
                              </Link>
                              <button
                                type="button"
                                onClick={() => setLiveSearchOpen(false)}
                                aria-label="Close live results"
                                className="w-6 h-6 rounded bg-white/10 hover:bg-white/20 flex items-center justify-center shrink-0"
                              >
                                <X className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                            </div>
                          </div>

                          <div className="max-h-[62vh] overflow-y-auto divide-y divide-[#E2E0D4]">
                            {/* 1. People Section Results */}
                            {heroInstantPeople.length > 0 && (
                              <div className="divide-y divide-[#F0EFE7]">
                                <div className="px-4 py-2 bg-[#F6F4EC] flex items-center justify-between gap-2">
                                  <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#08141E]">
                                    <Users className="w-3.5 h-3.5 text-[#0E948C]" aria-hidden="true" />
                                    <span>01 · People Section ({heroInstantPeople.length})</span>
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setPeopleQuery(heroQuery.trim());
                                      setPeoplePage(1);
                                      setLiveSearchOpen(false);
                                      document
                                        .getElementById('people-section')
                                        ?.scrollIntoView({ behavior: 'smooth' });
                                    }}
                                    className="text-[10px] font-extrabold uppercase tracking-wider text-[#0E948C] hover:underline whitespace-nowrap shrink-0"
                                  >
                                    View in People Section →
                                  </button>
                                </div>
                                {heroInstantPeople.map((entry) => {
                                  const it = entry.item;
                                  const theme = getCategoryTheme(it.category);
                                  return (
                                    <Link
                                      key={entry.uid}
                                      href={`/items/${it.id}`}
                                      onClick={() => setLiveSearchOpen(false)}
                                      className={`flex items-center justify-between gap-3 px-4 py-2.5 transition-colors ${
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
                                            {entry.isSponsored && (
                                              <span className="px-1.5 py-0.5 rounded bg-[#08141E] text-[#EDE722] shrink-0">
                                                Sponsored
                                              </span>
                                            )}
                                            <span className="text-[#0E948C] shrink-0">Person</span>
                                            {it.country && (
                                              <span className="px-1.5 py-0.5 rounded bg-[#0E948C]/15 text-[#08141E] shrink-0">
                                                {it.country}
                                              </span>
                                            )}
                                            {it.subCategory && (
                                              <span className="text-[#5A606B] truncate">
                                                · {it.subCategory}
                                              </span>
                                            )}
                                          </div>
                                          <div className="font-bold text-sm text-[#08141E] truncate">
                                            {it.name}
                                          </div>
                                        </div>
                                      </div>
                                      <div className="flex items-center gap-2 shrink-0">
                                        <span className="text-xs font-extrabold tabular-nums text-[#08141E]">
                                          {it.reviewCount > 0
                                            ? `${it.averageRating.toFixed(1)}/7`
                                            : 'New'}
                                        </span>
                                        <ArrowRight className="w-4 h-4 text-[#5A606B]" aria-hidden="true" />
                                      </div>
                                    </Link>
                                  );
                                })}
                              </div>
                            )}

                            {/* 2. Item Section Results (Products, Places, Media, Concepts) */}
                            {heroInstantItems.length > 0 && (
                              <div className="divide-y divide-[#F0EFE7]">
                                <div className="px-4 py-2 bg-[#F6F4EC] flex items-center justify-between gap-2">
                                  <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#08141E]">
                                    <Star className="w-3.5 h-3.5 text-[#1A5CFF]" aria-hidden="true" />
                                    <span>02 · Item Section ({heroInstantItems.length})</span>
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSearchQuery(heroQuery.trim());
                                      setCurrentPage(1);
                                      setLiveSearchOpen(false);
                                      document
                                        .getElementById('most-reviewed')
                                        ?.scrollIntoView({ behavior: 'smooth' });
                                    }}
                                    className="text-[10px] font-extrabold uppercase tracking-wider text-[#1A5CFF] hover:underline whitespace-nowrap shrink-0"
                                  >
                                    View in Item Section →
                                  </button>
                                </div>
                                {heroInstantItems.map((entry) => {
                                  const it = entry.item;
                                  const theme = getCategoryTheme(it.category);
                                  return (
                                    <Link
                                      key={entry.uid}
                                      href={`/items/${it.id}`}
                                      onClick={() => setLiveSearchOpen(false)}
                                      className={`flex items-center justify-between gap-3 px-4 py-2.5 transition-colors ${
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
                                            {entry.isSponsored && (
                                              <span className="px-1.5 py-0.5 rounded bg-[#08141E] text-[#EDE722] shrink-0">
                                                Sponsored
                                              </span>
                                            )}
                                            <span className="text-[#1A5CFF] shrink-0">
                                              {it.category}
                                            </span>
                                            <span className="text-[#5A606B] truncate">
                                              {it.brand ? `· ${it.brand}` : ''}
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
                                          {it.reviewCount > 0
                                            ? `${it.averageRating.toFixed(1)}/7`
                                            : 'New'}
                                        </span>
                                        <ArrowRight className="w-4 h-4 text-[#5A606B]" aria-hidden="true" />
                                      </div>
                                    </Link>
                                  );
                                })}
                              </div>
                            )}

                            {/* 3. Business Section Results */}
                            {(matchingOwnProfile || heroInstantBusinesses.length > 0) && (
                              <div className="divide-y divide-[#F0EFE7]">
                                <div className="px-4 py-2 bg-[#F6F4EC] flex items-center justify-between gap-2">
                                  <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#08141E]">
                                    <Building2 className="w-3.5 h-3.5 text-[#0E948C]" aria-hidden="true" />
                                    <span>
                                      03 · Business Section (
                                      {heroInstantBusinesses.length + (matchingOwnProfile ? 1 : 0)})
                                    </span>
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setBizSearchInput(heroQuery.trim());
                                      setBizPage(1);
                                      setLiveSearchOpen(false);
                                      document
                                        .getElementById('business-finder')
                                        ?.scrollIntoView({ behavior: 'smooth' });
                                    }}
                                    className="text-[10px] font-extrabold uppercase tracking-wider text-[#0E948C] hover:underline whitespace-nowrap shrink-0"
                                  >
                                    View in Business Section →
                                  </button>
                                </div>
                                {matchingOwnProfile && (
                                  <Link
                                    href="/profile"
                                    onClick={() => setLiveSearchOpen(false)}
                                    className="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-[#FAF9F5] transition-colors"
                                  >
                                    <div className="flex items-center gap-3 min-w-0">
                                      <span className="w-9 h-9 rounded-lg bg-[#08141E] text-[#EDE722] flex items-center justify-center shrink-0">
                                        <UserCheck className="w-4 h-4" aria-hidden="true" />
                                      </span>
                                      <div className="min-w-0">
                                        <div className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-[#0E948C]">
                                          <span>Your Business Profile</span>
                                        </div>
                                        <div className="font-bold text-sm text-[#08141E] truncate">
                                          {matchingOwnProfile.displayName}
                                        </div>
                                      </div>
                                    </div>
                                    <ArrowRight className="w-4 h-4 text-[#08141E] shrink-0" aria-hidden="true" />
                                  </Link>
                                )}
                                {heroInstantBusinesses.map((entry) => {
                                  const b = entry.business;
                                  return (
                                    <Link
                                      key={entry.uid}
                                      href={`/businesses/${b.id}`}
                                      onClick={() => setLiveSearchOpen(false)}
                                      className={`flex items-center justify-between gap-3 px-4 py-2.5 transition-colors ${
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
                                              <span className="text-[#0E948C] shrink-0">
                                                Business
                                              </span>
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
                                          {b.reviewCount > 0
                                            ? `${b.averageRating.toFixed(1)}/7`
                                            : 'New'}
                                        </span>
                                        <ArrowRight className="w-4 h-4 text-[#5A606B]" aria-hidden="true" />
                                      </div>
                                    </Link>
                                  );
                                })}
                              </div>
                            )}

                            {/* 4. Sponsored Site Promotions */}
                            {heroInstantAds.length > 0 && (
                              <div className="divide-y divide-[#F0EFE7]">
                                <div className="px-4 py-1.5 bg-[#FFFDF2] text-[10px] font-extrabold uppercase tracking-wider text-[#9A7A00]">
                                  Sponsored
                                </div>
                                {heroInstantAds.map((entry) => {
                                  if (entry.kind !== 'ad') return null;
                                  const dest = sanitizeAdDestinationUrl(entry.ad.targetUrl);
                                  const href = dest.url || '/ads';
                                  return (
                                    <Link
                                      key={entry.uid}
                                      href={href}
                                      onClick={() => setLiveSearchOpen(false)}
                                      className="flex items-center justify-between gap-3 px-4 py-2.5 bg-[#FFFDF2] hover:bg-[#FEF9D7] transition-colors"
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
                                })}
                              </div>
                            )}

                            {instantLiveEntries.length === 0 && !matchingOwnProfile && (
                              <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                <div className="text-xs text-[#4B525C]">
                                  No people, items, or businesses match &ldquo;{heroQuery.trim()}&rdquo; yet.
                                </div>
                                <div className="flex flex-wrap items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setLiveSearchOpen(false);
                                      setPeopleQuery(heroQuery.trim());
                                      openAddPersonSection();
                                    }}
                                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#08141E] text-[#EDE722] text-xs font-extrabold uppercase tracking-wider whitespace-nowrap shrink-0"
                                  >
                                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                                    <span>Add Person</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setLiveSearchOpen(false);
                                      setSearchQuery(heroQuery.trim());
                                      openAddItemSection();
                                    }}
                                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#EDE722] text-[#08141E] text-xs font-extrabold uppercase tracking-wider whitespace-nowrap shrink-0"
                                  >
                                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                                    <span>Add Item</span>
                                  </button>
                                  <Link
                                    href={`/profile?mode=standalone&name=${encodeURIComponent(heroQuery.trim())}`}
                                    onClick={() => setLiveSearchOpen(false)}
                                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#16B59C] text-[#08141E] text-xs font-extrabold uppercase tracking-wider whitespace-nowrap shrink-0"
                                  >
                                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                                    <span>Add Business</span>
                                  </Link>
                                </div>
                              </div>
                            )}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <a
                      href="#people-section"
                      className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-lg bg-[#102233] border border-white/20 text-white text-xs font-bold uppercase tracking-wider hover:border-[#16B59C] hover:text-[#16B59C] transition-colors whitespace-nowrap"
                    >
                      <Users className="w-4 h-4 text-[#16B59C]" aria-hidden="true" />
                      <span>People ({peopleItems.length})</span>
                    </a>
                    <a
                      href="#most-reviewed"
                      className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-lg bg-[#102233] border border-white/20 text-white text-xs font-bold uppercase tracking-wider hover:border-[#EDE722] hover:text-[#EDE722] transition-colors whitespace-nowrap"
                    >
                      <Star className="w-4 h-4 text-[#EDE722]" aria-hidden="true" />
                      <span>Items ({nonPersonItems.length})</span>
                    </a>
                    <a
                      href="#business-finder"
                      className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-lg bg-[#EDE722] text-[#08141E] text-xs font-extrabold uppercase tracking-wider hover:bg-[#F5F049] transition-colors whitespace-nowrap"
                    >
                      <MapPin className="w-4 h-4" aria-hidden="true" />
                      <span>Businesses ({businesses.length})</span>
                    </a>
                  </div>
                </div>

                {/* Reference-style Slide Indicators */}
                <div className="flex items-center gap-3 pt-2">
                  <button
                    type="button"
                    aria-label="Previous spotlight slide"
                    onClick={() => setHeroSlide((prev) => (prev + 2) % 3)}
                    className="w-8 h-8 rounded-full border border-white/25 flex items-center justify-center text-slate-300 hover:border-[#EDE722] hover:text-[#EDE722] transition-colors"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <div className="flex items-center gap-1.5">
                    {[0, 1, 2].map((idx) => (
                      <button
                        key={idx}
                        type="button"
                        aria-label={`Spotlight slide ${idx + 1}`}
                        onClick={() => setHeroSlide(idx)}
                        className={`h-1.5 rounded-full transition-all ${
                          activeSlideKind === idx
                            ? 'w-10 bg-[#EDE722]'
                            : 'w-6 bg-white/25 hover:bg-white/45'
                        }`}
                      />
                    ))}
                  </div>
                  <button
                    type="button"
                    aria-label="Next spotlight slide"
                    onClick={() => setHeroSlide((prev) => (prev + 1) % 3)}
                    className="w-8 h-8 rounded-full border border-white/25 flex items-center justify-center text-slate-300 hover:border-[#EDE722] hover:text-[#EDE722] transition-colors"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </motion.div>

              {/* Hero Right Interactive Spotlight Card */}
              <div className="lg:col-span-5 flex">
                {activeSlideKind === 0 ? (
                  activeHeroEntry?.kind === 'ad' ? (
                    (() => {
                      const ad = activeHeroEntry.ad;
                      const safeAdImg = sanitizeExternalUrl(ad.imageUrl || '');
                      const showAdImage =
                        Boolean(safeAdImg) && failedHeroImgUrl !== safeAdImg;
                      const dest = sanitizeAdDestinationUrl(ad.targetUrl);
                      const safeHref = dest.url || '/ads';
                      const isExternal = Boolean(dest.url && dest.isExternal);

                      const innerCard = (
                        <>
                          <div className="pr-14 flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-widest">
                            <span className="px-2 py-0.5 rounded bg-[#EDE722] text-[#08141E] shrink-0">
                              {ad.badgeText || 'Sponsored'}
                            </span>
                            <span className="text-[#16B59C] truncate">
                              {ad.eyebrow || 'Featured Campaign'}
                            </span>
                          </div>

                          <div className="relative h-44 sm:h-48 w-full rounded-xl overflow-hidden border border-white/10 bg-[#08141E] shrink-0">
                            {showAdImage ? (
                              <>
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={safeAdImg}
                                  alt={ad.title}
                                  referrerPolicy="no-referrer"
                                  onError={() => setFailedHeroImgUrl(safeAdImg)}
                                  className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                                />
                                <div
                                  className="absolute inset-0 bg-gradient-to-t from-[#0D1E2E]/65 via-transparent to-transparent"
                                  aria-hidden="true"
                                />
                              </>
                            ) : (
                              <div className="w-full h-full bg-gradient-to-br from-[#0F766E] via-[#16B59C] to-[#08141E] flex flex-col items-center justify-center gap-2 text-white">
                                <div className="w-14 h-14 rounded-xl bg-[#08141E]/30 border border-white/25 flex items-center justify-center">
                                  <Megaphone className="w-7 h-7 text-white" aria-hidden="true" />
                                </div>
                                <span className="font-display text-xl font-extrabold italic uppercase tracking-wider text-white/90">
                                  {ad.eyebrow || 'Featured Sponsor'}
                                </span>
                              </div>
                            )}
                          </div>

                          <div className="space-y-2">
                            <h2 className="font-display text-3xl sm:text-4xl font-extrabold italic uppercase leading-[0.98] text-white group-hover:text-[#EDE722] transition-colors line-clamp-1">
                              {ad.title}
                            </h2>
                            {ad.description && (
                              <p className="text-sm text-slate-300 line-clamp-2 leading-relaxed">
                                {ad.description}
                              </p>
                            )}
                          </div>

                          <div className="pt-3 border-t border-white/10 flex items-center justify-between text-xs font-extrabold uppercase tracking-wider text-[#EDE722]">
                            <span className="text-slate-300">Free Community Ad</span>
                            <span className="inline-flex items-center gap-1">
                              {ad.ctaLabel || 'Open'}{' '}
                              {isExternal ? (
                                <ExternalLink className="w-4 h-4" aria-hidden="true" />
                              ) : (
                                <ArrowRight className="w-4 h-4" aria-hidden="true" />
                              )}
                            </span>
                          </div>
                        </>
                      );

                      if (isExternal) {
                        return (
                          <a
                            href={safeHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="group relative w-full rounded-2xl bg-[#0D1E2E] border border-white/15 hover:border-[#EDE722] p-5 sm:p-6 flex flex-col justify-between gap-4 overflow-hidden transition-colors"
                          >
                            {innerCard}
                          </a>
                        );
                      }

                      return (
                        <Link
                          href={safeHref}
                          className="group relative w-full rounded-2xl bg-[#0D1E2E] border border-white/15 hover:border-[#EDE722] p-5 sm:p-6 flex flex-col justify-between gap-4 overflow-hidden transition-colors"
                        >
                          {innerCard}
                        </Link>
                      );
                    })()
                  ) : activeHeroEntry?.kind === 'item' ? (
                    (() => {
                      const item = activeHeroEntry.item;
                      const safeSpotlightImageUrl = sanitizeExternalUrl(
                        item.imageUrl || ''
                      );
                      const showSpotlightImage =
                        Boolean(safeSpotlightImageUrl) &&
                        failedHeroImgUrl !== safeSpotlightImageUrl;

                      const itemTheme = getCategoryTheme(item.category);
                      return (
                        <Link
                          href={`/items/${item.id}`}
                          className="group relative w-full rounded-2xl bg-[#0D1E2E] border border-white/15 hover:border-[#EDE722] p-5 sm:p-6 flex flex-col justify-between gap-4 overflow-hidden transition-colors"
                        >
                          <div
                            className={`absolute top-0 right-5 w-12 pt-3 pb-2.5 rounded-b-lg bg-gradient-to-b ${itemTheme.gradient} text-white flex flex-col items-center gap-1 shadow-md z-10`}
                            aria-hidden="true"
                          >
                            <CategoryIcon category={item.category} className="w-4 h-4" />
                            <span className="text-[9px] font-extrabold uppercase tracking-wider">
                              {itemTheme.shortCode}
                            </span>
                          </div>

                          <div className="pr-14 flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-widest">
                            <span className="px-2 py-0.5 rounded bg-[#EDE722] text-[#08141E] shrink-0">
                              Sponsored
                            </span>
                            <span className="text-[#16B59C] truncate">
                              {item.category}
                            </span>
                          </div>

                          <div className="relative h-44 sm:h-48 w-full rounded-xl overflow-hidden border border-white/10 bg-[#08141E] shrink-0">
                            {showSpotlightImage ? (
                              <>
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={safeSpotlightImageUrl}
                                  alt={item.name}
                                  referrerPolicy="no-referrer"
                                  onError={() => setFailedHeroImgUrl(safeSpotlightImageUrl)}
                                  className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                                />
                                <div
                                  className="absolute inset-0 bg-gradient-to-t from-[#0D1E2E]/65 via-transparent to-transparent"
                                  aria-hidden="true"
                                />
                              </>
                            ) : (
                              <div
                                className={`w-full h-full bg-gradient-to-br ${itemTheme.gradient} flex flex-col items-center justify-center gap-2 text-white`}
                              >
                                <div className="w-14 h-14 rounded-xl bg-[#08141E]/30 border border-white/25 flex items-center justify-center">
                                  <CategoryIcon
                                    category={item.category}
                                    className="w-7 h-7 text-white"
                                  />
                                </div>
                                <span className="font-display text-xl font-extrabold italic uppercase tracking-wider text-white/90">
                                  {item.category}
                                </span>
                              </div>
                            )}
                          </div>

                          <div className="space-y-2.5">
                            <h2 className="font-display text-3xl sm:text-4xl font-extrabold italic uppercase leading-[0.98] text-white group-hover:text-[#EDE722] transition-colors line-clamp-1">
                              {item.name}
                            </h2>

                            <div className="flex items-center gap-3">
                              <span className="font-display text-3xl font-extrabold italic tabular-nums text-[#EDE722]">
                                {item.reviewCount > 0
                                  ? item.averageRating.toFixed(1)
                                  : '0.0'}
                                <span className="text-base not-italic text-slate-400">/7</span>
                              </span>
                              <StarDisplay
                                rating={item.averageRating}
                                size="md"
                                variant="dark"
                              />
                            </div>

                            {spotlightLatestReview && spotlightLatestReview.targetId === item.id ? (
                              <p className="text-sm text-slate-300 line-clamp-2 leading-relaxed">
                                &ldquo;{spotlightLatestReview.text}&rdquo; — {spotlightLatestReview.reviewerName}
                              </p>
                            ) : item.description ? (
                              <p className="text-sm text-slate-300 line-clamp-2 leading-relaxed">
                                {item.description}
                              </p>
                            ) : null}
                          </div>

                          <div className="pt-3 border-t border-white/10 flex items-center justify-between text-xs font-extrabold uppercase tracking-wider text-[#EDE722]">
                            <span className="tabular-nums">
                              {item.reviewCount} Community Reviews
                            </span>
                            <span className="inline-flex items-center gap-1">
                              Open &amp; Rate <ArrowRight className="w-4 h-4" />
                            </span>
                          </div>
                        </Link>
                      );
                    })()
                  ) : (
                    <Link
                      href="/ads"
                      className="group relative w-full rounded-2xl bg-[#0D1E2E] border border-white/15 hover:border-[#EDE722] p-5 sm:p-6 flex flex-col justify-between gap-4 overflow-hidden transition-colors"
                    >
                      <div className="flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-widest">
                        <span className="px-2 py-0.5 rounded bg-[#EDE722] text-[#08141E] shrink-0">
                          Sponsored
                        </span>
                        <span className="text-[#16B59C] truncate">
                          Free Community Spotlight
                        </span>
                      </div>

                      <div className="relative h-44 sm:h-48 w-full rounded-xl overflow-hidden border border-white/10 bg-gradient-to-br from-[#102233] via-[#0B1926] to-[#08141E] flex flex-col items-center justify-center gap-2.5 p-5 text-center shrink-0">
                        <div className="w-14 h-14 rounded-xl bg-[#EDE722]/15 border border-[#EDE722]/40 text-[#EDE722] flex items-center justify-center">
                          <Megaphone className="w-7 h-7" aria-hidden="true" />
                        </div>
                        <span className="text-xs font-extrabold uppercase tracking-widest text-[#EDE722]">
                          Hero Product &amp; Item Ad Slot
                        </span>
                        <p className="text-xs text-slate-300 max-w-xs leading-relaxed">
                          Sponsored spots are 100% free right now. Submit your product or business for featured placement.
                        </p>
                      </div>

                      <div className="space-y-2">
                        <h2 className="font-display text-3xl sm:text-4xl font-extrabold italic uppercase leading-[0.98] text-white group-hover:text-[#EDE722] transition-colors">
                          Feature Your Product Free
                        </h2>
                        <p className="text-sm text-slate-300 line-clamp-2 leading-relaxed">
                          Showcase your product photo or local business right here in the Hero Spotlight at zero cost.
                        </p>
                      </div>

                      <div className="pt-3 border-t border-white/10 flex items-center justify-between text-xs font-extrabold uppercase tracking-wider text-[#EDE722]">
                        <span className="text-slate-300">100% Free Slot</span>
                        <span className="inline-flex items-center gap-1">
                          Request Free Ad <ArrowRight className="w-4 h-4" />
                        </span>
                      </div>
                    </Link>
                  )
                ) : activeSlideKind === 1 && spotlightBusiness ? (
                  <Link
                    href={`/businesses/${spotlightBusiness.id}`}
                    className="group relative w-full rounded-2xl bg-[#0D1E2E] border border-white/15 hover:border-[#16B59C] p-6 sm:p-7 flex flex-col justify-between gap-6 overflow-hidden transition-colors"
                  >
                    <div
                      className={`absolute top-0 right-5 w-12 pt-3 pb-2.5 rounded-b-lg bg-gradient-to-b ${getBusinessCategoryTheme(spotlightBusiness.category).gradient} text-white flex flex-col items-center gap-1 shadow-md`}
                      aria-hidden="true"
                    >
                      <BusinessCategoryIcon category={spotlightBusiness.category} className="w-4 h-4" />
                      <span className="text-[9px] font-extrabold uppercase tracking-wider">
                        {getBusinessCategoryTheme(spotlightBusiness.category).shortCode}
                      </span>
                    </div>

                    <div className="pr-14 space-y-2">
                      <span className="text-[11px] font-extrabold uppercase tracking-widest text-[#16B59C]">
                        Featured Local Business · {spotlightBusiness.category}
                      </span>
                      <h2 className="font-display text-4xl font-extrabold italic uppercase leading-[0.98] text-white group-hover:text-[#EDE722] transition-colors">
                        {spotlightBusiness.name}
                      </h2>
                    </div>

                    <div className="space-y-3">
                      <div className="flex items-center gap-3">
                        <span className="font-display text-4xl font-extrabold italic tabular-nums text-[#EDE722]">
                          {spotlightBusiness.reviewCount > 0
                            ? spotlightBusiness.averageRating.toFixed(1)
                            : '0.0'}
                          <span className="text-lg not-italic text-slate-400">/7</span>
                        </span>
                        <StarDisplay
                          rating={spotlightBusiness.averageRating}
                          size="md"
                          variant="dark"
                        />
                      </div>
                      <p className="text-sm text-slate-300 flex items-center gap-1.5">
                        <MapPin className="w-4 h-4 text-[#16B59C] shrink-0" />
                        <span>{spotlightBusiness.address}</span>
                      </p>
                    </div>

                    <div className="pt-4 border-t border-white/10 flex items-center justify-between text-xs font-extrabold uppercase tracking-wider text-[#16B59C]">
                      <span className="tabular-nums">
                        {spotlightBusiness.reviewCount} Customer Reviews
                      </span>
                      <span className="inline-flex items-center gap-1 text-[#EDE722]">
                        View Business <ArrowRight className="w-4 h-4" />
                      </span>
                    </div>
                  </Link>
                ) : (
                  <div className="w-full rounded-2xl bg-[#0D1E2E] border border-white/15 p-6 sm:p-7 flex flex-col justify-between gap-6">
                    <div className="space-y-2">
                      <div className="text-[11px] font-extrabold uppercase tracking-widest text-[#EDE722]">
                        Live Community Index · Free Forever to Browse
                      </div>
                      <h2 className="font-display text-4xl font-extrabold italic uppercase leading-[0.98]">
                        1–7 Star Scale + Free Business Profiles
                      </h2>
                    </div>
                    <p className="text-sm text-slate-300 leading-relaxed">
                      Every visitor can search items, read detailed 500-word overviews, explore local businesses on the Leaflet map, or open a Business Profile to publish listings.
                    </p>
                    <div className="flex flex-wrap gap-2.5 pt-2 border-t border-white/10">
                      <button
                        type="button"
                        onClick={openAddItemSection}
                        className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 rounded-lg bg-[#EDE722] text-[#08141E] text-xs font-extrabold uppercase tracking-wider hover:bg-[#F5F049] transition-colors"
                      >
                        <Plus className="w-4 h-4" />
                        <span>Add Item</span>
                      </button>
                      <Link
                        href="/profile"
                        className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 rounded-lg border border-white/25 text-white text-xs font-bold uppercase tracking-wider hover:border-[#16B59C] hover:text-[#16B59C]"
                      >
                        <span>Open Business Profile</span>
                      </Link>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* THREE-SECTION QUICK JUMP TICKER STRIP */}
        <section className="bg-[#EDE722] text-[#08141E] border-y border-[#D8D219]">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs font-extrabold uppercase tracking-wider">
            <div className="flex flex-wrap items-center gap-3 sm:gap-5">
              <a
                href="#people-section"
                className="inline-flex items-center gap-1.5 hover:underline underline-offset-4 whitespace-nowrap"
              >
                <span className="px-1.5 py-0.5 rounded bg-[#08141E] text-[#EDE722] text-[10px]">
                  01
                </span>
                <span>People Section</span>
              </a>
              <span aria-hidden="true" className="text-[#08141E]/40">
                ·
              </span>
              <a
                href="#most-reviewed"
                className="inline-flex items-center gap-1.5 hover:underline underline-offset-4 whitespace-nowrap"
              >
                <span className="px-1.5 py-0.5 rounded bg-[#08141E] text-[#EDE722] text-[10px]">
                  02
                </span>
                <span>Item Section</span>
              </a>
              <span aria-hidden="true" className="text-[#08141E]/40">
                ·
              </span>
              <a
                href="#business-finder"
                className="inline-flex items-center gap-1.5 hover:underline underline-offset-4 whitespace-nowrap"
              >
                <span className="px-1.5 py-0.5 rounded bg-[#08141E] text-[#EDE722] text-[10px]">
                  03
                </span>
                <span>Business Section</span>
              </a>
            </div>
            <Link
              href="/profile"
              className="inline-flex items-center gap-1.5 underline underline-offset-4 hover:opacity-80 whitespace-nowrap"
            >
              <span>Business Profile (Free)</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
          </div>
        </section>

        {/* ===================================================================== */}
        {/* HOME SECTION 1: PEOPLE SECTION (STRICTLY CATEGORY === 'Person')       */}
        {/* ===================================================================== */}
        <section id="people-section" className="bg-[#F6F4EC] border-b border-[#E2E0D4] py-10 sm:py-14">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 space-y-6">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div className="space-y-1.5">
                <div className="text-xs font-extrabold uppercase tracking-widest text-[#0E948C]">
                  01 · People Directory
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <h2 className="font-display text-4xl sm:text-5xl font-extrabold italic uppercase tracking-tight text-[#08141E]">
                    People Section
                  </h2>
                  <button
                    type="button"
                    onClick={() => setShowAddPersonForm((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 min-h-[38px] px-4 py-1.5 rounded-lg bg-[#EDE722] text-[#08141E] text-xs font-extrabold uppercase tracking-wider hover:bg-[#F5F049] border border-[#D8D219] transition-colors whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{showAddPersonForm ? 'Hide Form' : 'Add Person'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowPeopleFilters((prev) => !prev)}
                    aria-expanded={showPeopleFilters}
                    className={`inline-flex items-center gap-1.5 min-h-[38px] px-4 py-1.5 rounded-lg text-xs font-extrabold uppercase tracking-wider border transition-colors whitespace-nowrap shrink-0 ${
                      showPeopleFilters ||
                      selectedPersonGroup !== 'All' ||
                      selectedPersonRole !== 'All' ||
                      selectedPersonCountry !== 'All' ||
                      peopleSort !== 'most-reviewed'
                        ? 'bg-[#08141E] text-[#EDE722] border-[#08141E]'
                        : 'bg-white text-[#08141E] border-[#D6D3C4] hover:border-[#08141E]'
                    }`}
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{showPeopleFilters ? 'Hide Filters' : 'Filters'}</span>
                  </button>
                  <Link
                    href="/live-index?cat=Person"
                    className="inline-flex items-center gap-1.5 min-h-[38px] px-4 py-1.5 rounded-lg bg-[#08141E] text-white text-xs font-extrabold uppercase tracking-wider hover:bg-[#13293D] transition-colors whitespace-nowrap shrink-0"
                  >
                    <span>All People</span>
                    <ArrowRight className="w-3.5 h-3.5 text-[#EDE722]" aria-hidden="true" />
                  </Link>
                </div>
                <p className="text-xs sm:text-sm text-[#4B525C] max-w-2xl">
                  Rate doctors, professors, creators, athletes, engineers, lawyers, and public figures in their own space — separate from products and businesses.
                </p>
              </div>

              <div className="text-xs font-bold text-[#4B525C] tabular-nums shrink-0">
                {peopleItems.length} {peopleItems.length === 1 ? 'person' : 'people'} ·{' '}
                {peopleReviewsCount} ratings
              </div>
            </div>

            {/* Collapsible People Sort & Profession Filter Bar (Hidden by Default) */}
            {showPeopleFilters && (
            <div className="bg-white rounded-2xl border border-[#E2E0D4] p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex items-center gap-1 p-1 bg-[#F4F3EC] rounded-lg border border-[#E2E0D4]">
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
                          setPeopleSort(option.id);
                          setPeoplePage(1);
                        }}
                        className={`min-h-[34px] px-3 py-1 rounded-md text-[11px] font-extrabold uppercase tracking-wider transition-colors whitespace-nowrap shrink-0 ${
                          peopleSort === option.id
                            ? 'bg-[#08141E] text-[#EDE722]'
                            : 'text-[#4B525C] hover:text-[#08141E]'
                        }`}
                      >
                        {option.label}
                      </button>
                    ))}
                  </div>

                  <select
                    aria-label="Select a specific person profession"
                    value={selectedPersonRole}
                    onChange={(e) => {
                      const nextRole = e.target.value;
                      setSelectedPersonRole(nextRole);
                      if (nextRole === 'All') {
                        setSelectedPersonGroup('All');
                      } else {
                        const matchedGrp = personSubGroups.find((g) =>
                          g.items.includes(nextRole)
                        );
                        if (matchedGrp) setSelectedPersonGroup(matchedGrp.label);
                      }
                      setPeoplePage(1);
                    }}
                    className="min-h-[40px] px-3 py-1.5 rounded-lg border border-[#D6D3C4] bg-[#FAF9F5] text-xs font-bold text-[#08141E] focus:outline-none focus:border-[#08141E]"
                  >
                    <option value="All">All Professions ({peopleItems.length})</option>
                    {personSubGroups.map((grp) => (
                      <optgroup key={grp.label} label={grp.label}>
                        {grp.items.map((sub) => {
                          const cnt = personRoleCounts[sub] || 0;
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
                      aria-label="Filter people by country"
                      value={selectedPersonCountry}
                      onChange={(e) => {
                        setSelectedPersonCountry(e.target.value);
                        setPeoplePage(1);
                      }}
                      className="min-h-[40px] px-3 py-1.5 rounded-lg border border-[#D6D3C4] bg-[#FAF9F5] text-xs font-bold text-[#08141E] focus:outline-none focus:border-[#08141E]"
                    >
                      <option value="All">All Countries ({peopleItems.length})</option>
                      {personCountriesList.map((entry) => (
                        <option key={entry.country} value={entry.country}>
                          {entry.country} ({entry.count})
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </div>

              {personSubGroups.length > 0 && (
                <div className="pt-3 border-t border-[#F0EFE7] space-y-2.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedPersonGroup('All');
                        setSelectedPersonRole('All');
                        setPeoplePage(1);
                      }}
                      className={`min-h-[34px] px-3 py-1 rounded-lg text-[11px] font-extrabold transition-colors border whitespace-nowrap shrink-0 ${
                        selectedPersonGroup === 'All' && selectedPersonRole === 'All'
                          ? 'bg-[#08141E] text-[#EDE722] border-[#08141E]'
                          : 'bg-[#FAF9F5] text-[#26323F] border-[#E2E0D4] hover:border-[#08141E]'
                      }`}
                    >
                      All People ({peopleItems.length})
                    </button>
                    {personSubGroups.map((grp, idx) => {
                      const active = activePersonGroupObj?.label === grp.label;
                      const cnt = personGroupCounts[grp.label] || 0;
                      return (
                        <button
                          key={grp.label}
                          type="button"
                          onClick={() => {
                            if (active && selectedPersonRole === 'All') {
                              setSelectedPersonGroup('All');
                            } else {
                              setSelectedPersonGroup(grp.label);
                              setSelectedPersonRole('All');
                            }
                            setPeoplePage(1);
                          }}
                          className={`min-h-[34px] px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors border whitespace-nowrap shrink-0 ${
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
                          setSelectedPersonRole('All');
                          setPeoplePage(1);
                        }}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-extrabold transition-colors border whitespace-nowrap shrink-0 ${
                          selectedPersonRole === 'All'
                            ? 'bg-[#0E948C] text-white border-[#0E948C]'
                            : 'bg-white text-[#26323F] border-[#D6D3C4] hover:border-[#08141E]'
                        }`}
                      >
                        All ({personGroupCounts[activePersonGroupObj.label] || 0})
                      </button>
                      {activePersonGroupObj.items.map((sub) => {
                        const active = selectedPersonRole === sub;
                        const cnt = personRoleCounts[sub] || 0;
                        return (
                          <button
                            key={`${activePersonGroupObj.label}-${sub}`}
                            type="button"
                            onClick={() => {
                              setSelectedPersonGroup(activePersonGroupObj.label);
                              setSelectedPersonRole(active ? 'All' : sub);
                              setPeoplePage(1);
                            }}
                            className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors border whitespace-nowrap shrink-0 ${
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
              )}
            </div>
            )}

            {peopleExactMatch && (
              <div className="bg-white rounded-2xl border-2 border-[#08141E] p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <AlertCircle className="w-5 h-5 text-[#0E948C] shrink-0 mt-0.5" aria-hidden="true" />
                    <div className="space-y-0.5">
                      <div className="text-xs font-extrabold uppercase tracking-wider text-[#0E948C]">
                        Already Listed in People Directory
                      </div>
                      <p className="text-sm text-[#3B424C]">
                        &ldquo;{peopleExactMatch.name}&rdquo; already has a public profile page. Open it to rate 1–7 stars or leave a review.
                      </p>
                    </div>
                  </div>
                  <Link
                    href={`/items/${peopleExactMatch.id}`}
                    className="inline-flex items-center justify-center gap-2 min-h-[42px] px-5 py-2 rounded-lg bg-[#EDE722] text-[#08141E] text-xs font-extrabold uppercase tracking-wider hover:bg-[#F5F049] whitespace-nowrap shrink-0"
                  >
                    <span>Open Person Page</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </Link>
                </div>
                <div className="max-w-md">
                  <ItemCard item={peopleExactMatch} />
                </div>
              </div>
            )}

            {shouldOfferAddPerson && (
              <AddItemPanel
                key="add-person-home"
                initialName={peopleQuery.trim()}
                initialCategory="Person"
                initialSubCategory={
                  selectedPersonRole === 'All' ? '' : selectedPersonRole
                }
                initialCountry={
                  selectedPersonCountry === 'All' ? '' : selectedPersonCountry
                }
                lockCategory
                existingExactMatch={peopleExactMatch}
                onClose={() => {
                  setShowAddPersonForm(false);
                  if (normalizedPeopleQuery && !peopleExactMatch) {
                    setPeopleQuery('');
                    setPeoplePage(1);
                  }
                }}
                title={
                  normalizedPeopleQuery && !peopleExactMatch
                    ? `Can't find "${peopleQuery.trim()}"? Add Person`
                    : 'Add a Person to Evereview'
                }
              />
            )}

            {loadingData ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {[1, 2, 3].map((n) => (
                  <div
                    key={n}
                    className="h-44 rounded-2xl bg-white border border-[#E2E0D4] p-5 animate-pulse"
                  />
                ))}
              </div>
            ) : filteredPeople.length > 0 ? (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold uppercase tracking-wider text-[#5A606B] tabular-nums">
                  <span>
                    Showing {(safePeoplePage - 1) * PEOPLE_PAGE_SIZE + 1}–
                    {Math.min(safePeoplePage * PEOPLE_PAGE_SIZE, filteredPeople.length)} of{' '}
                    {filteredPeople.length}{' '}
                    {filteredPeople.length === 1 ? 'person' : 'people'}
                    {selectedPersonGroup !== 'All' ? ` in ${selectedPersonGroup}` : ''}
                    {selectedPersonRole !== 'All' ? ` › ${selectedPersonRole}` : ''}
                    {selectedPersonCountry !== 'All' ? ` · ${selectedPersonCountry}` : ''}
                    {normalizedPeopleQuery ? ` matching "${peopleQuery.trim()}"` : ''}
                  </span>
                  {(selectedPersonGroup !== 'All' ||
                    selectedPersonRole !== 'All' ||
                    selectedPersonCountry !== 'All' ||
                    normalizedPeopleQuery) && (
                    <button
                      type="button"
                      onClick={() => {
                        setPeopleQuery('');
                        setSelectedPersonGroup('All');
                        setSelectedPersonRole('All');
                        setSelectedPersonCountry('All');
                        setPeoplePage(1);
                      }}
                      className="text-xs font-extrabold text-[#0E948C] hover:underline"
                    >
                      Clear People Filters
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {paginatedPeople.map((person, idx) => (
                    <ItemCard
                      key={person.id}
                      item={person}
                      rank={
                        peopleSort === 'most-reviewed' &&
                        !normalizedPeopleQuery &&
                        selectedPersonGroup === 'All' &&
                        selectedPersonRole === 'All' &&
                        selectedPersonCountry === 'All'
                          ? (safePeoplePage - 1) * PEOPLE_PAGE_SIZE + idx + 1
                          : undefined
                      }
                      sponsoredLabel={person.isSponsored ? 'Sponsored' : undefined}
                    />
                  ))}
                </div>

                {peopleTotalPages > 1 && (
                  <div className="flex items-center justify-between gap-3 pt-1">
                    <span className="text-xs font-bold text-[#5A606B] tabular-nums">
                      Page {safePeoplePage} of {peopleTotalPages}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={safePeoplePage <= 1}
                        onClick={() => setPeoplePage((p) => Math.max(1, p - 1))}
                        className="inline-flex items-center gap-1 min-h-[38px] px-3.5 py-1.5 rounded-lg bg-white border border-[#D6D3C4] text-xs font-bold text-[#08141E] hover:border-[#08141E] disabled:opacity-40 whitespace-nowrap"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Prev</span>
                      </button>
                      <button
                        type="button"
                        disabled={safePeoplePage >= peopleTotalPages}
                        onClick={() =>
                          setPeoplePage((p) => Math.min(peopleTotalPages, p + 1))
                        }
                        className="inline-flex items-center gap-1 min-h-[38px] px-3.5 py-1.5 rounded-lg bg-[#08141E] text-[#EDE722] text-xs font-extrabold uppercase tracking-wider hover:bg-[#13293D] disabled:opacity-40 whitespace-nowrap"
                      >
                        <span>Next</span>
                        <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="bg-white rounded-2xl border border-[#E2E0D4] p-7 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <h3 className="font-display text-2xl font-extrabold italic uppercase text-[#08141E]">
                    {peopleItems.length === 0
                      ? 'Add the First Person to This Section'
                      : 'No People Match That Filter'}
                  </h3>
                  <p className="text-sm text-[#5A606B]">
                    {peopleItems.length === 0
                      ? 'Add any doctor, professor, creator, athlete, or public figure with a bio and start 1–7 star community ratings.'
                      : 'Reset your profession filter or add this person directly to the People directory.'}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  {(selectedPersonGroup !== 'All' ||
                    selectedPersonRole !== 'All' ||
                    selectedPersonCountry !== 'All' ||
                    normalizedPeopleQuery) && (
                    <button
                      type="button"
                      onClick={() => {
                        setPeopleQuery('');
                        setSelectedPersonGroup('All');
                        setSelectedPersonRole('All');
                        setSelectedPersonCountry('All');
                        setPeoplePage(1);
                      }}
                      className="min-h-[42px] px-4 py-2 rounded-lg border border-[#08141E] text-xs font-bold uppercase tracking-wider text-[#08141E] hover:bg-[#08141E] hover:text-white transition-colors whitespace-nowrap"
                    >
                      Reset Filters
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowAddPersonForm(true)}
                    className="inline-flex items-center gap-1.5 min-h-[42px] px-5 py-2 rounded-lg bg-[#EDE722] text-[#08141E] text-xs font-extrabold uppercase tracking-wider hover:bg-[#F5F049] transition-colors whitespace-nowrap"
                  >
                    <Plus className="w-4 h-4" aria-hidden="true" />
                    <span>Add Person</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* ===================================================================== */}
        {/* HOME SECTION 2: ITEM SECTION (PRODUCTS, PLACES, MEDIA, CONCEPTS ONLY) */}
        {/* ===================================================================== */}
        <section id="most-reviewed" className="contour-light-bg py-10 sm:py-14">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 space-y-6 sm:space-y-8">
            {/* Section Title Row */}
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div className="space-y-1.5">
                <div className="text-xs font-extrabold uppercase tracking-widest text-[#0E948C]">
                  02 · Products, Places, Media &amp; Concepts
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <h2 className="font-display text-4xl sm:text-5xl font-extrabold italic uppercase tracking-tight text-[#08141E]">
                    Item Section
                  </h2>
                  <button
                    type="button"
                    onClick={() => setShowAddForm((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 min-h-[38px] px-4 py-1.5 rounded-lg bg-[#EDE722] text-[#08141E] text-xs font-extrabold uppercase tracking-wider hover:bg-[#F5F049] border border-[#D8D219] transition-colors whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{showAddForm ? 'Hide Add Form' : 'Add Item'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowItemFilters((prev) => !prev)}
                    aria-expanded={showItemFilters}
                    className={`inline-flex items-center gap-1.5 min-h-[38px] px-4 py-1.5 rounded-lg text-xs font-extrabold uppercase tracking-wider border transition-colors whitespace-nowrap shrink-0 ${
                      showItemFilters ||
                      selectedCategory !== 'All' ||
                      selectedSubCategory !== 'All' ||
                      selectedBrand !== 'All' ||
                      sortBy !== 'most-reviewed'
                        ? 'bg-[#08141E] text-[#EDE722] border-[#08141E]'
                        : 'bg-white text-[#08141E] border-[#D6D3C4] hover:border-[#08141E]'
                    }`}
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{showItemFilters ? 'Hide Filters' : 'Filters'}</span>
                  </button>
                  <Link
                    href="/live-index"
                    className="inline-flex items-center gap-1.5 min-h-[38px] px-4 py-1.5 rounded-lg bg-[#08141E] text-white text-xs font-extrabold uppercase tracking-wider hover:bg-[#13293D] transition-colors whitespace-nowrap shrink-0"
                  >
                    <span>Open Live Index</span>
                    <ArrowRight className="w-3.5 h-3.5 text-[#EDE722]" aria-hidden="true" />
                  </Link>
                </div>
                <p className="text-xs sm:text-sm text-[#4B525C] max-w-2xl">
                  Browse products, electronics, movies, places, books, food, and concepts — cleanly separated from People and Local Businesses.
                </p>
              </div>

              <div className="text-xs font-bold text-[#4B525C] tabular-nums shrink-0">
                {nonPersonItems.length} {nonPersonItems.length === 1 ? 'item' : 'items'} ·{' '}
                {itemReviewsCount} ratings
              </div>
            </div>

            {/* Collapsible Item Sort & Category Filter Card (Hidden by Default) */}
            {showItemFilters && (
            <div
              className="bg-white rounded-2xl border border-[#E2E0D4] p-4 sm:p-5 space-y-4"
              aria-label="Filter items by category"
            >
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-3 text-xs">
                  <span className="font-extrabold uppercase tracking-wider text-[#0E948C]">
                    Item Categories
                  </span>
                  <span className="text-[#5A606B] font-semibold tabular-nums">
                    {nonPersonItems.length} items across {itemCategories.length} categories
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

                <div className="inline-flex items-center gap-1 p-1 bg-[#F4F3EC] rounded-xl border border-[#E2E0D4] self-start lg:self-auto">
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
                      className={`min-h-[36px] px-3 py-1.5 rounded-lg text-[11px] font-extrabold uppercase tracking-wider transition-colors whitespace-nowrap shrink-0 ${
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
                {/* Dark Featured Story Tile: Add New */}
                <button
                  type="button"
                  onClick={openAddItemSection}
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

                {/* Admin-Only JSON Bulk Import Story Tile */}
                {isAdmin && (
                  <button
                    type="button"
                    onClick={openJsonImportSection}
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

                {/* All Items Story Tile */}
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategory('All');
                    setSelectedSubCategory('All');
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

                {itemCategories.map((cat) => {
                  const theme = getCategoryTheme(cat);
                  const active = selectedCategory === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => {
                        setSelectedCategory(cat);
                        setSelectedSubCategory('All');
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

              {/* Item Sub-Category Filter Strip */}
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
                      className={`px-3 py-1.5 rounded-lg text-[11px] font-extrabold transition-colors border whitespace-nowrap shrink-0 ${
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
                          className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-colors border whitespace-nowrap shrink-0 ${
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
                            setSelectedCategory(featuredAllCat);
                            setSelectedSubCategory(sub);
                            setCurrentPage(1);
                          }}
                          className="px-3 py-1.5 rounded-lg text-[11px] font-bold bg-[#FAF9F5] text-[#26323F] border border-[#E2E0D4] hover:border-[#08141E] hover:bg-[#EDE722]/30 transition-colors whitespace-nowrap shrink-0"
                        >
                          {sub}
                          {cnt > 0 ? ` (${cnt})` : ''}
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCategory(featuredAllCat);
                        setSelectedSubCategory('All');
                        setCurrentPage(1);
                      }}
                      className="px-2.5 py-1.5 text-[11px] font-extrabold text-[#0E948C] hover:underline whitespace-nowrap shrink-0"
                    >
                      All {featuredAllCat} Sub-Categories →
                    </button>
                  </>
                )}
              </div>

              {/* Brand Filter Strip */}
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
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold transition-colors border whitespace-nowrap shrink-0 ${
                        selectedBrand === 'All'
                          ? 'bg-[#08141E] text-[#EDE722] border-[#08141E]'
                          : 'bg-[#FAF9F5] text-[#26323F] border-[#E2E0D4] hover:border-[#08141E]'
                      }`}
                    >
                      All Brands
                    </button>
                    {orderedBrandsForFilter.slice(0, 10).map((brandName) => {
                      const active =
                        selectedBrand.toLowerCase() === brandName.toLowerCase();
                      const cnt = brandCounts[brandName] || 0;
                      return (
                        <button
                          key={brandName}
                          type="button"
                          onClick={() => {
                            setSelectedBrand(active ? 'All' : brandName);
                            setCurrentPage(1);
                          }}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors border whitespace-nowrap shrink-0 ${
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
                    ? `Signed in as ${user.displayName || 'Community Reviewer'}. Rate any person, item, or business 1–7 stars.`
                    : 'Sign in with Google to rate any person or item 1–7 stars, write 500-word overviews, or open your free Business Profile.'}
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

            {/* Duplicate Item Detection Banner */}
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
                        &ldquo;{exactMatch.name}&rdquo; is already published in the Item directory. Open it below to view or post your 1–7 star rating.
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

            {/* Add Item Form (excludes Person so Items & People stay cleanly separated) */}
            {shouldOfferAddOnSpot && (
              <AddItemPanel
                key="add-item-home"
                initialName={searchQuery.trim()}
                initialCategory={
                  selectedCategory === 'All' ? featuredAllCat : selectedCategory
                }
                initialSubCategory={selectedSubCategory === 'All' ? '' : selectedSubCategory}
                initialBrand={selectedBrand === 'All' ? '' : selectedBrand}
                initialMode={isAdmin ? addPanelMode : 'single'}
                excludeCategories={['Person']}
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
                    ? `Can't find "${searchQuery.trim()}"? Add Item`
                    : 'Add an Item to Evereview'
                }
              />
            )}

            {/* Active Item Filter Header */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs font-bold uppercase tracking-wider text-[#5A606B] tabular-nums">
                {combinedLiveEntries.length > 0 ? (
                  <>
                    Showing {pageStartIndex}–{pageEndIndex} of {combinedLiveEntries.length}{' '}
                    {combinedLiveEntries.length === 1 ? 'item' : 'items'}
                  </>
                ) : (
                  <>Showing 0 items</>
                )}
                {safePage === 1 && topSponsoredEntries.length > 0 && (
                  <span className="text-[#08141E] ml-2">
                    · {topSponsoredEntries.length} Sponsored +{' '}
                    {Math.max(0, paginatedLiveEntries.length - topSponsoredEntries.length)} Organic
                  </span>
                )}
                {selectedBrand !== 'All' ? ` from ${selectedBrand}` : ''}
                {selectedCategory !== 'All' ? ` in ${selectedCategory}` : ''}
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
                    Right-side dock: {pageSize} items/page
                  </span>
                )}
                {(selectedCategory !== 'All' ||
                  selectedSubCategory !== 'All' ||
                  selectedBrand !== 'All' ||
                  normalizedQuery) && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCategory('All');
                      setSelectedSubCategory('All');
                      setSelectedBrand('All');
                      setSearchQuery('');
                      setCurrentPage(1);
                    }}
                    className="text-xs font-extrabold text-[#0E948C] hover:underline"
                  >
                    Clear Item Filters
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

            {/* 3-Column Item Grid (Items + Sponsored Item Ads only) */}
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
                    return null;
                  }

                  const rankIndex =
                    !isTopSponsoredSlot &&
                    sortBy === 'most-reviewed' &&
                    !normalizedQuery &&
                    selectedCategory === 'All' &&
                    selectedSubCategory === 'All' &&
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
            ) : nonPersonItems.length === 0 ? (
              <div className="bg-white rounded-2xl border border-[#E2E0D4] p-6 sm:p-8 space-y-6">
                <div className="space-y-2 max-w-xl">
                  <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#0E948C]">
                    <Globe className="w-4 h-4" aria-hidden="true" />
                    <span>Fresh Item Directory</span>
                  </div>
                  <h3 className="font-display text-3xl font-extrabold italic uppercase text-[#08141E]">
                    No Items Added Yet — Start the Item Section
                  </h3>
                  <p className="text-sm text-[#5A606B] leading-relaxed">
                    Add any product, mobile phone, movie, book, or destination using the form above, or launch one of these popular topics in one click:
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {STARTER_IDEAS.map((idea) => {
                    const theme = getCategoryTheme(idea.category);
                    return (
                      <button
                        key={idea.name}
                        type="button"
                        disabled={Boolean(seedingId)}
                        onClick={() => void handleQuickAddStarter(idea)}
                        className="text-left bg-[#FAF9F5] hover:bg-white rounded-xl border border-[#E2E0D4] hover:border-[#08141E] p-4 flex items-center justify-between gap-3 transition-colors disabled:opacity-60"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="text-[11px] font-bold uppercase tracking-wider text-[#5A606B]">
                            {idea.category}
                          </div>
                          <div className="font-display text-xl font-extrabold italic uppercase text-[#08141E] truncate">
                            {idea.name}
                          </div>
                        </div>
                        <span
                          className={`w-10 h-10 rounded-lg bg-gradient-to-br ${theme.gradient} text-white flex items-center justify-center shrink-0`}
                        >
                          <Plus className="w-4 h-4" />
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="bg-white rounded-2xl border border-[#E2E0D4] p-8 text-center space-y-4">
                <h3 className="font-display text-2xl sm:text-3xl font-extrabold italic uppercase text-[#08141E]">
                  No Matching Items Found
                </h3>
                <p className="text-sm text-[#5A606B] max-w-md mx-auto">
                  Try clearing your category, sub-category, or brand filters, or add this item above.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setSelectedCategory('All');
                      setSelectedSubCategory('All');
                      setSelectedBrand('All');
                      setCurrentPage(1);
                    }}
                    className="min-h-[44px] px-5 py-2.5 rounded-lg border border-[#08141E] text-xs font-bold uppercase tracking-wider text-[#08141E] hover:bg-[#08141E] hover:text-white transition-colors"
                  >
                    Reset Item Filters
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowAddForm(true)}
                    className="min-h-[44px] px-5 py-2.5 rounded-lg bg-[#EDE722] text-[#08141E] text-xs font-extrabold uppercase tracking-wider hover:bg-[#F5F049] transition-colors"
                  >
                    Add New Item
                  </button>
                </div>
              </div>
            )}

            {/* Community Spotlight Strip */}
            {spotlightItem && (
              <Link
                href={`/items/${spotlightItem.id}`}
                className="bg-[#08141E] text-white rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 hover:bg-[#0D1E2E] transition-colors"
              >
                <div className="flex flex-wrap items-center gap-3 text-xs">
                  <span className="font-extrabold uppercase tracking-wider text-slate-300">
                    Community Spotlight
                  </span>
                  <span className="font-extrabold text-[#EDE722]">
                    {spotlightItem.name} ({spotlightItem.category}) —{' '}
                    {spotlightItem.reviewCount > 0
                      ? `${spotlightItem.averageRating.toFixed(1)}/7 across ${spotlightItem.reviewCount} reviews`
                      : 'Open for first 1–7 star rating'}
                  </span>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-extrabold uppercase tracking-wider text-[#16B59C]">
                  <span>View</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </span>
              </Link>
            )}

            {/* Admin-Managed Directory Banner Ad */}
            {directoryBannerAd && (
              (() => {
                const safeImg = sanitizeExternalUrl(directoryBannerAd.imageUrl || '');
                const dest = sanitizeAdDestinationUrl(directoryBannerAd.targetUrl);
                const safeHref = dest.url || '/ads';
                const isExternal = Boolean(dest.url && dest.isExternal);

                const bannerInner = (
                  <div className="bg-[#08141E] text-white rounded-2xl border border-[#08141E] hover:border-[#EDE722] p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-5 transition-colors">
                    <div className="flex items-center gap-4 min-w-0">
                      {safeImg && (
                        <div className="w-20 h-20 rounded-xl overflow-hidden border border-white/15 bg-[#102233] shrink-0">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={safeImg}
                            alt={directoryBannerAd.title}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        </div>
                      )}
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-[11px] font-extrabold uppercase tracking-wider">
                          <span className="px-2 py-0.5 rounded bg-[#EDE722] text-[#08141E]">
                            {directoryBannerAd.badgeText || 'Sponsored'}
                          </span>
                          <span className="text-[#16B59C]">
                            {directoryBannerAd.eyebrow || 'Directory Highlight'}
                          </span>
                        </div>
                        <h3 className="font-display text-2xl sm:text-3xl font-extrabold italic uppercase text-white leading-tight truncate">
                          {directoryBannerAd.title}
                        </h3>
                        {directoryBannerAd.description && (
                          <p className="text-xs sm:text-sm text-slate-300 line-clamp-2 max-w-2xl">
                            {directoryBannerAd.description}
                          </p>
                        )}
                      </div>
                    </div>

                    <span className="inline-flex items-center justify-center gap-2 min-h-[42px] px-5 py-2.5 rounded-lg bg-[#EDE722] text-[#08141E] text-xs font-extrabold uppercase tracking-wider whitespace-nowrap shrink-0">
                      <span>{directoryBannerAd.ctaLabel || 'Open'}</span>
                      {isExternal ? (
                        <ExternalLink className="w-4 h-4" aria-hidden="true" />
                      ) : (
                        <ArrowRight className="w-4 h-4" aria-hidden="true" />
                      )}
                    </span>
                  </div>
                );

                return isExternal ? (
                  <a href={safeHref} target="_blank" rel="noopener noreferrer" className="block">
                    {bannerInner}
                  </a>
                ) : (
                  <Link href={safeHref} className="block">
                    {bannerInner}
                  </Link>
                );
              })()
            )}
          </div>
        </section>

        {/* ===================================================================== */}
        {/* HOME SECTION 3: BUSINESS SECTION (DEDICATED LOCAL BUSINESS DIRECTORY) */}
        {/* ===================================================================== */}
        <section
          id="business-finder"
          className="contour-dark-bg text-white py-12 sm:py-16 border-t border-white/10"
        >
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 space-y-6">
            <div className="contour-navy-card text-white rounded-2xl border border-white/10 p-6 sm:p-8 space-y-6">
              <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="text-xs font-extrabold uppercase tracking-widest text-[#16B59C]">
                    03 · Local Businesses &amp; Owner Profiles
                  </div>
                  <h2 className="font-display text-4xl sm:text-5xl font-extrabold italic uppercase tracking-tight">
                    Business Section
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-300 max-w-2xl">
                    Find trusted local businesses near you via proximity search and interactive Leaflet map pins, or launch your own Business Profile.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 self-start lg:self-auto">
                  {isAdmin && (
                    <Link
                      href="/ads?tab=business-services"
                      className="inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 rounded-lg border border-[#EDE722]/60 bg-[#08141E] text-[#EDE722] text-xs font-extrabold uppercase tracking-wider hover:bg-[#13293D] transition-colors whitespace-nowrap shrink-0"
                    >
                      <Wrench className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Manage Categories &amp; Services</span>
                    </Link>
                  )}
                  <Link
                    href="/businesses"
                    className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-lg bg-[#16B59C] text-[#08141E] text-xs font-extrabold uppercase tracking-wider hover:bg-[#1EC7AC] transition-colors whitespace-nowrap shrink-0"
                  >
                    <span>Open Find Business Page</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </Link>
                  <Link
                    href="/profile?mode=standalone"
                    className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-lg border border-white/25 bg-[#08141E] text-white text-xs font-extrabold uppercase tracking-wider hover:border-[#16B59C] hover:text-[#16B59C] transition-colors whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-4 h-4" aria-hidden="true" />
                    <span>List Business (No Profile)</span>
                  </Link>
                  <Link
                    href="/profile"
                    className="inline-flex items-center gap-2 min-h-[42px] px-5 py-2 rounded-lg bg-[#EDE722] text-[#08141E] text-xs font-extrabold uppercase tracking-wider hover:bg-[#F5F049] transition-colors whitespace-nowrap shrink-0"
                  >
                    <Building2 className="w-4 h-4" aria-hidden="true" />
                    <span>Open Business Profile</span>
                  </Link>
                </div>
              </div>

              {/* Search & Location Bar */}
              <form
                onSubmit={(e) => void handleBusinessSearchSubmit(e)}
                className="bg-[#08141E]/85 rounded-xl border border-white/15 p-4 space-y-3"
              >
                <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                  <div className="md:col-span-4 space-y-1">
                    <label
                      htmlFor="biz-search-query"
                      className="block text-[11px] font-bold uppercase tracking-wider text-slate-300"
                    >
                      Service or Business Name
                    </label>
                    <input
                      id="biz-search-query"
                      type="text"
                      value={bizSearchInput}
                      onChange={(e) => {
                        setBizSearchInput(e.target.value);
                        setBizPage(1);
                      }}
                      placeholder='e.g. "Electrician near me" or "Gas Busters"'
                      className="w-full min-h-[42px] px-3.5 py-2 rounded-lg border border-white/15 bg-[#102233] text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-[#EDE722]"
                    />
                  </div>

                  <div className="md:col-span-3 space-y-1">
                    <label
                      htmlFor="biz-category-filter"
                      className="block text-[11px] font-bold uppercase tracking-wider text-slate-300"
                    >
                      Category
                    </label>
                    <select
                      id="biz-category-filter"
                      value={bizCategory}
                      onChange={(e) => {
                        setBizCategory(e.target.value as BusinessCategory | 'All');
                        setBizService('All');
                        setBizPage(1);
                      }}
                      className="w-full min-h-[42px] px-3.5 py-2 rounded-lg border border-white/15 bg-[#102233] text-sm font-medium text-white focus:outline-none focus:border-[#EDE722]"
                    >
                      <option value="All">All Business Categories</option>
                      {businessCategories.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="md:col-span-5 space-y-1">
                    <label
                      htmlFor="biz-location-filter"
                      className="block text-[11px] font-bold uppercase tracking-wider text-slate-300"
                    >
                      City, Area, or GPS Proximity
                    </label>
                    <div className="flex flex-wrap sm:flex-nowrap items-stretch gap-2">
                      <input
                        id="biz-location-filter"
                        type="text"
                        value={locationInput}
                        onChange={(e) => {
                          setLocationInput(e.target.value);
                          setBizPage(1);
                          if (!e.target.value.trim()) {
                            setUserSearchPoint(null);
                          }
                        }}
                        placeholder="City or address (e.g. London, Austin TX)"
                        className="flex-1 min-w-[150px] min-h-[42px] px-3.5 py-2 rounded-lg border border-white/15 bg-[#102233] text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-[#EDE722]"
                      />
                      <button
                        type="submit"
                        disabled={geoBusy}
                        className="min-h-[42px] px-4 rounded-lg bg-[#EDE722] text-[#08141E] text-xs font-extrabold uppercase tracking-wider hover:bg-[#F5F049] whitespace-nowrap"
                      >
                        {geoBusy ? '...' : 'Search'}
                      </button>
                      <button
                        type="button"
                        disabled={geoBusy}
                        onClick={handleUseMyGpsForSearch}
                        title="Use my current GPS location"
                        className="inline-flex items-center gap-1.5 min-h-[42px] px-3.5 rounded-lg bg-[#16B59C] text-[#08141E] text-xs font-extrabold uppercase tracking-wider hover:bg-[#1EC7AC] transition-colors whitespace-nowrap"
                      >
                        <Crosshair className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Near Me</span>
                      </button>
                    </div>
                  </div>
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
                          setBizPage(1);
                        }}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-bold border transition-colors ${
                          bizService === 'All'
                            ? 'bg-[#EDE722] text-[#08141E] border-[#EDE722]'
                            : 'bg-[#102233] text-slate-200 border-white/15 hover:border-white/40'
                        }`}
                      >
                        All
                      </button>
                      {(businessServicesMap[effectiveBizCategory] || []).map((srv) => {
                        const active = bizService.toLowerCase() === srv.toLowerCase();
                        return (
                          <button
                            key={srv}
                            type="button"
                            onClick={() => {
                              setBizService(active ? 'All' : srv);
                              setBizPage(1);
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
                  bizService !== 'All') && (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10 text-xs">
                    <div className="text-[#16B59C] font-semibold">
                      {geoStatusMsg ||
                        (effectiveBizCategory !== 'All'
                          ? bizService !== 'All'
                            ? `Filtering by ${effectiveBizCategory} · ${bizService}`
                            : `Filtering by ${effectiveBizCategory}`
                          : '')}
                    </div>
                    {(bizSearchInput ||
                      bizCategory !== 'All' ||
                      bizService !== 'All' ||
                      locationInput ||
                      userSearchPoint) && (
                      <button
                        type="button"
                        onClick={() => {
                          setBizSearchInput('');
                          setBizCategory('All');
                          setBizService('All');
                          setLocationInput('');
                          setUserSearchPoint(null);
                          setGeoStatusMsg(null);
                          setBizPage(1);
                        }}
                        className="font-bold text-[#EDE722] hover:underline"
                      >
                        Clear Business Filters
                      </button>
                    )}
                  </div>
                )}
              </form>

              <div className="space-y-5">
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-stretch">
                  <BusinessesProximityMap
                    entries={filteredBusinessesWithDistance}
                    userLocation={userSearchPoint}
                    className="h-[300px] lg:h-full min-h-[320px] w-full rounded-xl overflow-hidden border border-white/15 bg-[#0D1E2E]"
                  />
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

                {filteredBusinessesWithDistance.length > 0 ? (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-300 tabular-nums">
                      <span>
                        Showing {(safeBizPage - 1) * BIZ_PAGE_SIZE + 1}–
                        {Math.min(
                          safeBizPage * BIZ_PAGE_SIZE,
                          filteredBusinessesWithDistance.length
                        )}{' '}
                        of {filteredBusinessesWithDistance.length}{' '}
                        {filteredBusinessesWithDistance.length === 1
                          ? 'business'
                          : 'businesses'}
                      </span>
                      {bizTotalPages > 1 && (
                        <span>
                          Page {safeBizPage} of {bizTotalPages}
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                      {paginatedBusinesses.map(({ business, distanceKm }) => (
                        <BusinessCard
                          key={business.id}
                          business={business}
                          distanceKm={distanceKm}
                        />
                      ))}
                    </div>

                    {bizTotalPages > 1 && (
                      <div className="flex items-center justify-end gap-2 pt-1">
                        <button
                          type="button"
                          disabled={safeBizPage <= 1}
                          onClick={() => setBizPage((p) => Math.max(1, p - 1))}
                          className="inline-flex items-center gap-1 min-h-[38px] px-3.5 py-1.5 rounded-lg border border-white/25 bg-[#08141E] text-xs font-bold text-white hover:border-[#EDE722] disabled:opacity-40 whitespace-nowrap"
                        >
                          <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Prev</span>
                        </button>
                        <button
                          type="button"
                          disabled={safeBizPage >= bizTotalPages}
                          onClick={() =>
                            setBizPage((p) => Math.min(bizTotalPages, p + 1))
                          }
                          className="inline-flex items-center gap-1 min-h-[38px] px-3.5 py-1.5 rounded-lg bg-[#EDE722] text-[#08141E] text-xs font-extrabold uppercase tracking-wider hover:bg-[#F5F049] disabled:opacity-40 whitespace-nowrap"
                        >
                          <span>Next</span>
                          <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="rounded-xl bg-[#08141E]/80 border border-white/10 p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
                    <div className="space-y-1.5 max-w-xl">
                      <h3 className="font-display text-2xl sm:text-3xl font-extrabold italic uppercase text-white">
                        {businesses.length === 0
                          ? 'Pin the First Local Business on the Map'
                          : 'No Published Businesses Match That Area Yet'}
                      </h3>
                      <p className="text-sm text-slate-300">
                        {businesses.length === 0
                          ? 'Open your Business Profile to add a plumber, electrician, cafe, or any local service with photos, videos, and a free Leaflet map pin.'
                          : 'Try clearing your location or category filter, or list a business in this category under your profile.'}
                      </p>
                    </div>
                    <Link
                      href="/profile"
                      className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-lg bg-[#EDE722] text-[#08141E] text-xs font-extrabold uppercase tracking-wider hover:bg-[#F5F049] whitespace-nowrap shrink-0"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Open Business Profile</span>
                    </Link>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 4: DARK CONTOUR BAND — LATEST REVIEWS BENTO + TOP RATED HIGHLIGHTS + SCALE HORIZON */}
        <section id="latest-reviews" className="contour-dark-bg text-white py-14 sm:py-18 space-y-16">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 space-y-8">
            {/* Header matching "ACTUALITÉS" */}
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div className="space-y-2">
                <div className="w-10 h-1 bg-[#EDE722] rounded-full" aria-hidden="true" />
                <h2 className="font-display text-4xl sm:text-5xl font-extrabold italic uppercase tracking-tight">
                  Latest Reviews
                </h2>
                <p className="text-xs sm:text-sm text-slate-300">
                  Real-time 1–7 star community takes across items and local businesses.
                </p>
              </div>

              <div className="inline-flex items-center gap-1 p-1 bg-[#0D1E2E] rounded-lg border border-white/15 self-start sm:self-auto">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'person', label: 'People' },
                    { id: 'item', label: 'Items' },
                    { id: 'business', label: 'Businesses' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setReviewFeedFilter(tab.id)}
                    className={`min-h-[34px] px-3.5 py-1 rounded-md text-xs font-extrabold uppercase tracking-wider transition-colors whitespace-nowrap shrink-0 ${
                      reviewFeedFilter === tab.id
                        ? 'bg-[#EDE722] text-[#08141E]'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredReviewsFeed.length > 0 ? (
              <div className="space-y-4">
                {/* Asymmetric Bento: Left Hero Review + Right 2 Stacked Cards */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
                  <Link
                    href={
                      filteredReviewsFeed[0].targetType === 'business'
                        ? `/businesses/${filteredReviewsFeed[0].targetId}`
                        : `/items/${filteredReviewsFeed[0].targetId}`
                    }
                    className="lg:col-span-6 rounded-2xl bg-gradient-to-br from-[#10263B] via-[#0D1E2E] to-[#08141E] border border-white/15 hover:border-[#EDE722] p-6 sm:p-7 flex flex-col justify-between gap-6 transition-colors"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-[11px] font-extrabold uppercase tracking-widest text-[#16B59C]">
                        {filteredReviewsFeed[0].itemCategory} ·{' '}
                        {filteredReviewsFeed[0].targetType === 'business'
                          ? 'Business Review'
                          : 'Featured Review'}
                      </span>
                      <span className="px-2.5 py-1 rounded bg-[#EDE722] text-[#08141E] text-xs font-extrabold tabular-nums">
                        {filteredReviewsFeed[0].rating}/7 ★
                      </span>
                    </div>

                    <div className="space-y-3">
                      <h3 className="font-display text-3xl sm:text-4xl font-extrabold italic uppercase leading-tight text-white">
                        {filteredReviewsFeed[0].itemName}
                      </h3>
                      <p className="text-sm sm:text-base text-slate-300 leading-relaxed line-clamp-4">
                        {filteredReviewsFeed[0].text
                          ? `"${filteredReviewsFeed[0].text}"`
                          : `Rated ${filteredReviewsFeed[0].rating} out of 7 stars by ${filteredReviewsFeed[0].reviewerName}.`}
                      </p>
                    </div>

                    <div className="pt-4 border-t border-white/10 flex items-center justify-between text-xs text-slate-400">
                      <span>By {filteredReviewsFeed[0].reviewerName}</span>
                      <span className="font-extrabold uppercase tracking-wider text-[#EDE722] inline-flex items-center gap-1">
                        Open Page <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </span>
                    </div>
                  </Link>

                  <div className="lg:col-span-6 grid grid-cols-1 gap-4">
                    {filteredReviewsFeed.slice(1, 3).map((rev) => {
                      const href =
                        rev.targetType === 'business'
                          ? `/businesses/${rev.targetId}`
                          : `/items/${rev.targetId}`;
                      return (
                        <Link
                          key={rev.id}
                          href={href}
                          className="rounded-2xl bg-[#0D1E2E] border border-white/15 hover:border-[#16B59C] p-5 flex flex-col justify-between gap-3 transition-colors"
                        >
                          <div className="flex items-center justify-between gap-3">
                            <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#16B59C] truncate">
                              {rev.itemCategory} · {rev.targetType === 'business' ? 'Business' : 'Item'}
                            </span>
                            <div className="flex items-center gap-2 shrink-0">
                              <StarDisplay rating={rev.rating} size="xs" variant="dark" />
                              <span className="text-xs font-extrabold text-[#EDE722] tabular-nums">
                                {rev.rating}/7
                              </span>
                            </div>
                          </div>
                          <div className="space-y-1.5">
                            <h3 className="font-display text-2xl font-extrabold italic uppercase text-white">
                              {rev.itemName}
                            </h3>
                            <p className="text-sm text-slate-300 line-clamp-2">
                              {rev.text ? `"${rev.text}"` : `Rated ${rev.rating}/7 stars.`}
                            </p>
                          </div>
                          <div className="text-xs text-slate-400 flex items-center justify-between">
                            <span>By {rev.reviewerName}</span>
                            <ArrowRight className="w-3.5 h-3.5 text-[#EDE722]" aria-hidden="true" />
                          </div>
                        </Link>
                      );
                    })}
                    {filteredReviewsFeed.length < 3 && (
                      <div className="rounded-2xl bg-[#0D1E2E] border border-white/10 p-6 flex items-center justify-between gap-4">
                        <div className="space-y-1">
                          <div className="text-xs font-extrabold uppercase tracking-wider text-[#EDE722]">
                            Share Your Perspective
                          </div>
                          <p className="text-sm text-slate-300">
                            Pick any item or local business above to post the next 1–7 star review.
                          </p>
                        </div>
                        <a
                          href="#most-reviewed"
                          className="px-4 py-2 rounded-lg bg-[#EDE722] text-[#08141E] text-xs font-extrabold uppercase tracking-wider whitespace-nowrap"
                        >
                          Rate Now
                        </a>
                      </div>
                    )}
                  </div>
                </div>

                {/* Bottom 4 compact dark review tiles */}
                {filteredReviewsFeed.length > 3 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                    {filteredReviewsFeed.slice(3, 7).map((rev) => {
                      const href =
                        rev.targetType === 'business'
                          ? `/businesses/${rev.targetId}`
                          : `/items/${rev.targetId}`;
                      return (
                        <Link
                          key={rev.id}
                          href={href}
                          className="rounded-xl bg-[#0D1E2E] border border-white/10 hover:border-[#EDE722] p-4 flex flex-col justify-between gap-2.5 transition-colors"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#16B59C] truncate">
                              {rev.itemCategory}
                            </span>
                            <span className="text-xs font-extrabold text-[#EDE722] tabular-nums shrink-0">
                              {rev.rating}/7 ★
                            </span>
                          </div>
                          <div className="font-display text-lg font-extrabold italic uppercase text-white truncate">
                            {rev.itemName}
                          </div>
                          <p className="text-xs text-slate-300 line-clamp-2">
                            {rev.text ? `"${rev.text}"` : `Rated ${rev.rating}/7 stars.`}
                          </p>
                          <div className="text-[11px] text-slate-400 truncate">
                            {rev.reviewerName}
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                )}

                <div className="flex justify-center pt-2">
                  <a
                    href="#most-reviewed"
                    className="inline-flex items-center gap-2 min-h-[42px] px-6 py-2 rounded-full border border-white/25 text-xs font-extrabold uppercase tracking-wider text-white hover:border-[#EDE722] hover:text-[#EDE722] transition-colors"
                  >
                    <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Explore All Reviews</span>
                  </a>
                </div>
              </div>
            ) : (
              <div className="rounded-2xl bg-[#0D1E2E] border border-white/15 p-8 text-center space-y-3">
                <p className="text-base font-semibold text-slate-200">
                  No reviews in this filter yet.
                </p>
                <p className="text-xs text-slate-400">
                  Open any item or published business above to post the first 1–7 star review.
                </p>
              </div>
            )}
          </div>

          {/* TOP RATED HIGHLIGHTS (People & Items strictly separated) */}
          <div id="top-rated" className="max-w-[1280px] mx-auto px-4 sm:px-6 space-y-10">
            <div className="text-center space-y-2">
              <div className="w-8 h-1 bg-[#EDE722] rounded-full mx-auto" aria-hidden="true" />
              <h2 className="font-display text-4xl sm:text-5xl font-extrabold italic uppercase tracking-tight">
                Top Rated Highlights
              </h2>
              <p className="text-xs sm:text-sm text-slate-300">
                Highest community scores across People and Items — displayed separately on the 1–7 star scale.
              </p>
            </div>

            {topRatedPeople.length === 0 && topRatedItems.length === 0 ? (
              <div className="rounded-2xl bg-[#0D1E2E] border border-white/15 p-8 text-center">
                <p className="text-sm text-slate-300">
                  Rate any person or item 1–7 stars to feature it in Top Rated Highlights.
                </p>
              </div>
            ) : (
              <div className="space-y-8">
                {topRatedPeople.length > 0 && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold uppercase tracking-widest text-[#16B59C]">
                        Top Rated People
                      </span>
                      <a
                        href="#people-section"
                        className="text-xs font-bold text-[#EDE722] hover:underline whitespace-nowrap shrink-0"
                      >
                        Browse People Section →
                      </a>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
                      {topRatedPeople.map((person) => {
                        const theme = getCategoryTheme(person.category);
                        return (
                          <Link
                            key={person.id}
                            href={`/items/${person.id}`}
                            className="group relative rounded-2xl overflow-hidden bg-[#0D1E2E] border border-white/15 hover:border-[#16B59C] flex flex-col justify-between min-h-[220px] transition-colors"
                          >
                            <div
                              className={`h-32 bg-gradient-to-br ${theme.gradient} p-4 flex flex-col justify-between relative`}
                            >
                              <div className="flex items-center justify-between">
                                <span className="text-[10px] font-extrabold uppercase tracking-wider text-white/90">
                                  {theme.shortCode}
                                </span>
                                <span className="px-2 py-0.5 rounded bg-[#08141E]/85 text-[#EDE722] text-xs font-extrabold tabular-nums">
                                  {person.averageRating.toFixed(1)}/7
                                </span>
                              </div>
                              <CategoryIcon category={person.category} className="w-9 h-9 text-white/95" />
                            </div>

                            <div className="p-4 flex-1 flex flex-col justify-between gap-2 bg-gradient-to-t from-[#08141E] to-[#0D1E2E]">
                              <div>
                                <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#16B59C] truncate">
                                  {person.subCategory || 'Person'}
                                </div>
                                <h3 className="font-display text-xl font-extrabold italic uppercase leading-tight text-white group-hover:text-[#EDE722] transition-colors line-clamp-2 mt-0.5">
                                  {person.name}
                                </h3>
                              </div>
                              <div className="text-[11px] font-semibold text-slate-400 tabular-nums">
                                {person.reviewCount} {person.reviewCount === 1 ? 'review' : 'reviews'}
                              </div>
                            </div>
                          </Link>
                        );
                      })}
                    </div>
                  </div>
                )}

                {topRatedItems.length > 0 && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold uppercase tracking-widest text-[#EDE722]">
                        Top Rated Items
                      </span>
                      <a
                        href="#most-reviewed"
                        className="text-xs font-bold text-[#16B59C] hover:underline whitespace-nowrap shrink-0"
                      >
                        Browse Item Section →
                      </a>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
                      {topRatedItems.map((item) => {
                        const theme = getCategoryTheme(item.category);
                        return (
                          <Link
                            key={item.id}
                            href={`/items/${item.id}`}
                            className="group relative rounded-2xl overflow-hidden bg-[#0D1E2E] border border-white/15 hover:border-[#EDE722] flex flex-col justify-between min-h-[220px] transition-colors"
                          >
                            <div
                              className={`h-32 bg-gradient-to-br ${theme.gradient} p-4 flex flex-col justify-between relative`}
                            >
                              <div className="flex items-center justify-between">
                                <span className="text-[10px] font-extrabold uppercase tracking-wider text-white/90">
                                  {theme.shortCode}
                                </span>
                                <span className="px-2 py-0.5 rounded bg-[#08141E]/85 text-[#EDE722] text-xs font-extrabold tabular-nums">
                                  {item.averageRating.toFixed(1)}/7
                                </span>
                              </div>
                              <CategoryIcon category={item.category} className="w-9 h-9 text-white/95" />
                            </div>

                            <div className="p-4 flex-1 flex flex-col justify-between gap-2 bg-gradient-to-t from-[#08141E] to-[#0D1E2E]">
                              <div>
                                <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#16B59C] truncate">
                                  {item.category}
                                </div>
                                <h3 className="font-display text-xl font-extrabold italic uppercase leading-tight text-white group-hover:text-[#EDE722] transition-colors line-clamp-2 mt-0.5">
                                  {item.name}
                                </h3>
                              </div>
                              <div className="text-[11px] font-semibold text-slate-400 tabular-nums">
                                {item.reviewCount} {item.reviewCount === 1 ? 'review' : 'reviews'}
                              </div>
                            </div>
                          </Link>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Category Count Ribbons Row matching class boat counts */}
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              {categories.slice(0, 6).map((cat) => {
                const theme = getCategoryTheme(cat);
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => {
                      if (cat === 'Person') {
                        setSelectedPersonGroup('All');
                        setSelectedPersonRole('All');
                        setPeoplePage(1);
                        document
                          .getElementById('people-section')
                          ?.scrollIntoView({ behavior: 'smooth' });
                      } else {
                        setSelectedCategory(cat);
                        setSelectedSubCategory('All');
                        setCurrentPage(1);
                        document
                          .getElementById('most-reviewed')
                          ?.scrollIntoView({ behavior: 'smooth' });
                      }
                    }}
                    className="group flex flex-col items-center gap-2 min-w-[82px]"
                  >
                    <div
                      className={`w-12 h-14 rounded-t-md rounded-b-xl bg-gradient-to-b ${theme.gradient} text-white flex flex-col items-center justify-center gap-1 border border-white/20 group-hover:border-[#EDE722] transition-colors`}
                    >
                      <CategoryIcon category={cat} className="w-4 h-4" />
                      <span className="text-[9px] font-extrabold uppercase">{theme.shortCode}</span>
                    </div>
                    <div className="text-center">
                      <div className="font-display text-lg font-extrabold italic tabular-nums text-white leading-none">
                        {categoryCounts[cat] || 0}
                      </div>
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mt-0.5">
                        {cat}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 1-7 Star Horizon Scale Divider matching curved nautical route graphic */}
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 pt-4">
            <div className="relative py-6 border-y border-white/10">
              <div className="flex items-center justify-between gap-2 text-[11px] font-extrabold uppercase tracking-wider">
                <span className="text-slate-400">1★ Awful</span>
                <div className="flex-1 mx-4 relative h-1 bg-gradient-to-r from-[#E63928] via-[#16B59C] to-[#EDE722] rounded-full">
                  <span className="hidden sm:inline-block absolute left-1/2 -translate-x-1/2 -top-6 text-[10px] font-bold text-slate-300 whitespace-nowrap">
                    Evereview 1–7 Star Precision Rating Scale
                  </span>
                </div>
                <span className="text-[#EDE722]">7★ Exceptional</span>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 5: VIBRANT SUNSET ORANGE COMMUNITY CALLOUT CARD (matching "VIVEZ VOTRE RHUM") */}
        <section className="contour-light-bg pt-12 pb-6">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6">
            <div className="rounded-2xl bg-gradient-to-r from-[#F7841E] via-[#F25C1F] to-[#E23D1B] text-white p-7 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center overflow-hidden">
              <div className="lg:col-span-7 space-y-4">
                <div className="text-xs font-extrabold uppercase tracking-widest text-white/90">
                  Business Profiles · Free Listings
                </div>
                <h2 className="font-display text-4xl sm:text-6xl font-extrabold italic uppercase leading-[0.94]">
                  Launch Your Business Profile
                </h2>
                <p className="text-sm sm:text-base text-white/95 max-w-xl leading-relaxed">
                  Open one owner profile and publish multiple local businesses with photos, videos, hours, and interactive Leaflet map pins. Drafts stay private until you publish — free to list right now.
                </p>
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <Link
                    href="/profile"
                    className="inline-flex items-center justify-center gap-2 min-h-[46px] px-6 py-3 rounded-lg bg-[#EDE722] text-[#08141E] text-xs font-extrabold uppercase tracking-wider hover:bg-[#F5F049] transition-colors whitespace-nowrap"
                  >
                    <span>Open Business Profile</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </Link>
                  <button
                    type="button"
                    onClick={scrollToSearchAndAdd}
                    className="inline-flex items-center justify-center gap-2 min-h-[46px] px-5 py-3 rounded-lg bg-[#08141E]/25 border border-white/30 text-white text-xs font-bold uppercase tracking-wider hover:bg-[#08141E]/40 transition-colors whitespace-nowrap"
                  >
                    <Plus className="w-4 h-4" aria-hidden="true" />
                    <span>Add an Item</span>
                  </button>
                  {donationConfig.enabled && (
                    <Link
                      href="/donate"
                      className="inline-flex items-center justify-center gap-2 min-h-[46px] px-5 py-3 rounded-lg bg-white text-[#08141E] text-xs font-extrabold uppercase tracking-wider hover:bg-slate-100 transition-colors whitespace-nowrap"
                    >
                      <Heart className="w-4 h-4 text-[#F25C1F]" aria-hidden="true" />
                      <span>Support / Donate</span>
                    </Link>
                  )}
                </div>
              </div>

              {/* Layered preview widgets matching right side of reference orange banner */}
              <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="rounded-xl bg-[#08141E] border border-white/15 p-4 space-y-3">
                  <div className="flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider text-[#16B59C]">
                    <span>Owner Controls</span>
                    <Building2 className="w-3.5 h-3.5" />
                  </div>
                  <div className="font-display text-xl font-extrabold italic uppercase text-white leading-tight">
                    Multi-Business &amp; Draft Privacy
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    Draft listings stay private until you publish. Pin locations free on OpenStreetMap.
                  </p>
                </div>

                <div className="rounded-xl bg-white text-[#08141E] p-4 space-y-3 shadow-md">
                  <div className="flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider text-[#5A606B]">
                    <span>Top Community Ranks</span>
                    <Trophy className="w-3.5 h-3.5 text-[#F25C1F]" />
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 items-end pt-1">
                    <div className="rounded-t-md bg-[#F4F3EC] border border-[#E2E0D4] py-2 text-center">
                      <div className="font-display text-lg font-extrabold italic text-[#08141E]">
                        2
                      </div>
                      <div className="text-[9px] font-bold uppercase text-[#5A606B]">6★</div>
                    </div>
                    <div className="rounded-t-md bg-[#EDE722] border border-[#D8D219] py-3.5 text-center">
                      <div className="font-display text-xl font-extrabold italic text-[#08141E]">
                        1
                      </div>
                      <div className="text-[9px] font-extrabold uppercase text-[#08141E]">7★</div>
                    </div>
                    <div className="rounded-t-md bg-[#F4F3EC] border border-[#E2E0D4] py-1.5 text-center">
                      <div className="font-display text-base font-extrabold italic text-[#08141E]">
                        3
                      </div>
                      <div className="text-[9px] font-bold uppercase text-[#5A606B]">5★</div>
                    </div>
                  </div>
                  <div className="text-[11px] font-bold text-[#4B525C] text-center">
                    1–7 Star Precision Leaderboard
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 5B: FEATURED COMMUNITY TOOLS (matching "LES JEUX DU MOMENT" 2-card showcase) */}
        <section className="contour-light-bg pt-12 pb-12">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div className="space-y-2">
                <span className="inline-block px-2.5 py-1 rounded bg-[#DDF4F1] text-[#0B6D67] text-[10px] font-extrabold uppercase tracking-widest">
                  Evereview · Community Tools
                </span>
                <h2 className="font-display text-4xl sm:text-5xl font-extrabold italic uppercase tracking-tight leading-none text-[#08141E]">
                  Essential Review <span className="text-[#F25C1F]">Tools</span>
                </h2>
                <p className="text-xs sm:text-sm text-[#4B525C] max-w-xl">
                  Built for fast duplicate-free lookups, readable 500-word item descriptions, and free local business listings.
                </p>
              </div>

              <div className="flex items-center gap-2 self-start sm:self-end">
                <button
                  type="button"
                  onClick={() => setToolsSlide((prev) => (prev === 0 ? 1 : 0))}
                  aria-label="Previous tool set"
                  className="w-10 h-10 rounded-lg border border-[#D4D1C3] bg-white text-[#08141E] hover:border-[#08141E] flex items-center justify-center transition-colors"
                >
                  <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setToolsSlide((prev) => (prev === 1 ? 0 : 1))}
                  aria-label="Next tool set"
                  className="w-10 h-10 rounded-lg border border-[#D4D1C3] bg-white text-[#08141E] hover:border-[#08141E] flex items-center justify-center transition-colors"
                >
                  <ChevronRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            {toolsSlide === 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-5">
                {/* Card 1: Light feature card with warm orange visual top + yellow callout box */}
                <div className="lg:col-span-5 rounded-2xl bg-white border border-[#E2E0D4] overflow-hidden shadow-sm flex flex-col justify-between">
                  <div className="h-44 bg-gradient-to-br from-[#F7841E] via-[#F25C1F] to-[#D93818] p-5 text-white relative flex flex-col justify-between overflow-hidden">
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2 py-0.5 rounded bg-[#EDE722] text-[#08141E] text-[10px] font-extrabold uppercase tracking-wider">
                        1–7 Precision
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full bg-[#08141E]/80 text-white text-[10px] font-bold">
                        {items.length} Live Items
                      </span>
                    </div>
                    <div className="space-y-1">
                      <div className="flex items-center gap-1.5 text-[#EDE722]">
                        <Star className="w-5 h-5 fill-current" aria-hidden="true" />
                        <Star className="w-5 h-5 fill-current" aria-hidden="true" />
                        <Star className="w-5 h-5 fill-current" aria-hidden="true" />
                      </div>
                      <div className="font-display text-2xl font-extrabold italic uppercase leading-none">
                        Universal Item Index
                      </div>
                    </div>
                  </div>

                  <div className="p-6 space-y-4 flex-1 flex flex-col justify-between">
                    <div className="space-y-3">
                      <h3 className="font-display text-2xl font-extrabold italic uppercase text-[#08141E] leading-tight">
                        Rate Anything on 1–7 Stars
                      </h3>
                      <p className="text-xs sm:text-sm text-[#4B525C] leading-relaxed">
                        Add products, mobile phones, shows, places, or people once — with clear, readable descriptions up to 500 words.
                      </p>
                      <div className="rounded-xl bg-[#FFF9DB] border border-[#F3E393] p-3 space-y-1">
                        <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#9A7A00]">
                          500-Word Overview Support
                        </div>
                        <p className="text-xs font-semibold text-[#08141E]">
                          Anti-duplicate lookup keeps every review unified on a single community page.
                        </p>
                      </div>
                    </div>

                    <div className="pt-2 flex flex-wrap items-center gap-3">
                      <a
                        href="#most-reviewed"
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#EDE722] text-[#08141E] text-xs font-extrabold uppercase tracking-wider hover:bg-[#F5F049] transition-colors"
                      >
                        <span>Explore Index</span>
                        <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </a>
                      <button
                        type="button"
                        onClick={scrollToSearchAndAdd}
                        className="text-xs font-bold text-[#08141E] underline underline-offset-4 hover:text-[#F25C1F] transition-colors"
                      >
                        Add an Item
                      </button>
                    </div>
                  </div>
                </div>

                {/* Card 2: Dark ocean navy feature card */}
                <div className="lg:col-span-5 rounded-2xl bg-[#0B1B2B] text-white border border-white/10 overflow-hidden shadow-sm p-6 sm:p-7 flex flex-col justify-between gap-6">
                  <div className="space-y-5">
                    <div className="flex items-center justify-between">
                      <span className="w-12 h-12 rounded-xl bg-[#13293F] border border-white/15 flex items-center justify-center text-[#EDE722]">
                        <Building2 className="w-6 h-6" aria-hidden="true" />
                      </span>
                      <span className="text-[11px] font-extrabold uppercase tracking-widest text-[#16B59C]">
                        Free Forever
                      </span>
                    </div>

                    <div className="space-y-3">
                      <h3 className="font-display text-3xl sm:text-4xl font-extrabold italic uppercase leading-none">
                        Not Listed <span className="text-[#EDE722]">Yet?</span>
                      </h3>
                      <ul className="space-y-2 text-xs sm:text-sm text-slate-200">
                        <li className="flex items-center gap-2.5">
                          <Check className="w-4 h-4 text-[#16B59C] shrink-0" aria-hidden="true" />
                          <span>Free Business Profile setup in under a minute</span>
                        </li>
                        <li className="flex items-center gap-2.5">
                          <Check className="w-4 h-4 text-[#16B59C] shrink-0" aria-hidden="true" />
                          <span>Publish multiple locations with map pins</span>
                        </li>
                        <li className="flex items-center gap-2.5">
                          <Check className="w-4 h-4 text-[#16B59C] shrink-0" aria-hidden="true" />
                          <span>Private drafts until you choose to go live</span>
                        </li>
                      </ul>
                    </div>
                  </div>

                  <div className="space-y-3">
                    {user ? (
                      <Link
                        href="/profile"
                        className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-[#EDE722] text-[#08141E] text-xs font-extrabold uppercase tracking-wider hover:bg-[#F5F049] transition-colors"
                      >
                        <span>Open Business Profile</span>
                        <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </Link>
                    ) : (
                      <button
                        type="button"
                        onClick={signInWithGoogle}
                        disabled={authBusy}
                        className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-[#EDE722] text-[#08141E] text-xs font-extrabold uppercase tracking-wider hover:bg-[#F5F049] transition-colors disabled:opacity-60"
                      >
                        <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Sign in with Google</span>
                      </button>
                    )}
                    <div className="text-[11px] text-slate-400">
                      Looking nearby?{' '}
                      <Link
                        href="/businesses"
                        className="text-white font-semibold underline underline-offset-2 hover:text-[#EDE722]"
                      >
                        Browse Find Businesses
                      </Link>
                    </div>
                  </div>
                </div>

                {/* Right compact stat edge strip on large screens */}
                <div className="hidden lg:flex lg:col-span-2 rounded-2xl bg-[#EAE8DC] border border-[#DBD8C9] p-5 flex-col justify-between text-[#08141E]">
                  <div className="space-y-1">
                    <div className="text-[10px] font-extrabold uppercase tracking-widest text-[#5A606B]">
                      Live Stats
                    </div>
                    <div className="font-display text-3xl font-extrabold italic leading-none tabular-nums">
                      {reviews.length}
                    </div>
                    <div className="text-xs font-semibold text-[#4B525C]">
                      Verified Reviews
                    </div>
                  </div>
                  <div className="space-y-2 pt-4 border-t border-[#D4D1C3]">
                    <div className="font-display text-2xl font-extrabold italic leading-none tabular-nums">
                      {businesses.length}
                    </div>
                    <div className="text-xs font-semibold text-[#4B525C]">
                      Published Places
                    </div>
                    <Link
                      href="/businesses"
                      className="inline-flex items-center gap-1 text-[11px] font-extrabold uppercase tracking-wider text-[#0B46C8] hover:underline pt-1"
                    >
                      <span>Find Businesses</span>
                      <ArrowRight className="w-3 h-3" aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-5">
                {/* Slide 2 Card A: Proximity Map Finder */}
                <div className="lg:col-span-5 rounded-2xl bg-white border border-[#E2E0D4] overflow-hidden shadow-sm flex flex-col justify-between">
                  <div className="h-44 bg-gradient-to-br from-[#0F766E] via-[#16B59C] to-[#0B4F4A] p-5 text-white flex flex-col justify-between">
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2 py-0.5 rounded bg-[#EDE722] text-[#08141E] text-[10px] font-extrabold uppercase tracking-wider">
                        OpenStreetMap
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full bg-[#08141E]/75 text-white text-[10px] font-bold">
                        GPS Proximity
                      </span>
                    </div>
                    <div className="space-y-1">
                      <MapPin className="w-7 h-7 text-[#EDE722]" aria-hidden="true" />
                      <div className="font-display text-2xl font-extrabold italic uppercase leading-none">
                        Interactive Local Map
                      </div>
                    </div>
                  </div>

                  <div className="p-6 space-y-4 flex-1 flex flex-col justify-between">
                    <div className="space-y-2">
                      <h3 className="font-display text-2xl font-extrabold italic uppercase text-[#08141E] leading-tight">
                        Distance-Sorted Local Search
                      </h3>
                      <p className="text-xs sm:text-sm text-[#4B525C] leading-relaxed">
                        Filter local businesses by trade category or use your browser GPS to sort every published pin by exact distance.
                      </p>
                    </div>
                    <Link
                      href="/businesses"
                      className="inline-flex items-center gap-2 self-start px-4 py-2.5 rounded-lg bg-[#EDE722] text-[#08141E] text-xs font-extrabold uppercase tracking-wider hover:bg-[#F5F049] transition-colors"
                    >
                      <span>Open Find Businesses</span>
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </Link>
                  </div>
                </div>

                {/* Slide 2 Card B: Top Rated Leaderboard */}
                <div className="lg:col-span-5 rounded-2xl bg-[#0B1B2B] text-white border border-white/10 overflow-hidden shadow-sm p-6 sm:p-7 flex flex-col justify-between gap-6">
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <span className="w-12 h-12 rounded-xl bg-[#13293F] border border-white/15 flex items-center justify-center text-[#EDE722]">
                        <Trophy className="w-6 h-6" aria-hidden="true" />
                      </span>
                      <span className="text-[11px] font-extrabold uppercase tracking-widest text-[#EDE722]">
                        Live Scores
                      </span>
                    </div>
                    <h3 className="font-display text-3xl sm:text-4xl font-extrabold italic uppercase leading-none">
                      Top Rated <span className="text-[#16B59C]">Leaders</span>
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                      Every 1–7 star vote updates item averages immediately, surfacing standout products, places, and shows across the directory.
                    </p>
                  </div>
                  <a
                    href="#top-rated"
                    className="inline-flex items-center justify-center gap-2 self-start px-5 py-3 rounded-lg bg-[#EDE722] text-[#08141E] text-xs font-extrabold uppercase tracking-wider hover:bg-[#F5F049] transition-colors"
                  >
                    <span>See Top Rated</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </a>
                </div>

                <div className="hidden lg:flex lg:col-span-2 rounded-2xl bg-[#EAE8DC] border border-[#DBD8C9] p-5 flex-col justify-between text-[#08141E]">
                  <div className="space-y-1">
                    <div className="text-[10px] font-extrabold uppercase tracking-widest text-[#5A606B]">
                      Categories
                    </div>
                    <div className="font-display text-3xl font-extrabold italic leading-none tabular-nums">
                      {categories.length}
                    </div>
                    <div className="text-xs font-semibold text-[#4B525C]">
                      Universal Topics
                    </div>
                  </div>
                  <div className="space-y-1 pt-4 border-t border-[#D4D1C3]">
                    <div className="font-display text-2xl font-extrabold italic leading-none tabular-nums">
                      {businessCategories.length}
                    </div>
                    <div className="text-xs font-semibold text-[#4B525C]">
                      Business Trades
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Progress indicator bar matching 1-2 / 2 */}
            <div className="flex items-center gap-4 pt-1">
              <div className="flex-1 h-0.5 bg-[#DCD9CC] rounded-full overflow-hidden flex">
                <div
                  className={`h-full w-1/2 bg-[#08141E] transition-transform duration-300 ${
                    toolsSlide === 1 ? 'translate-x-full' : 'translate-x-0'
                  }`}
                />
              </div>
              <span className="text-[11px] font-extrabold text-[#5A606B] tabular-nums">
                {toolsSlide === 0 ? '1–2 / 2' : '3–4 / 2'}
              </span>
            </div>
          </div>
        </section>

        {/* SECTION 5C: COBALT BLUE FEATURE BANNER (matching Zeiss full-width blue card) */}
        <section className="contour-light-bg pb-12">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6">
            <div className="relative rounded-2xl bg-gradient-to-r from-[#0A308A] via-[#135EF2] to-[#0B46C8] text-white p-7 sm:p-11 overflow-hidden shadow-lg">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 opacity-20"
                style={{
                  backgroundImage:
                    'radial-gradient(circle at 82% 35%, rgba(255,255,255,0.45) 0, transparent 48%), repeating-linear-gradient(120deg, rgba(255,255,255,0.12) 0 1px, transparent 1px 28px)',
                }}
              />
              <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                <div className="space-y-3 max-w-2xl">
                  <h2 className="font-display text-2xl sm:text-4xl font-extrabold italic uppercase leading-[1.02]">
                    Discover Trusted Local Services by Exact GPS Proximity &amp; Live Map Pins.
                  </h2>
                  <p className="text-xs sm:text-sm font-extrabold uppercase tracking-wider text-blue-100">
                    Evereview Local Finder · Free OpenStreetMap Listings &amp; Distance Sorting.
                  </p>
                </div>

                <Link
                  href="/businesses"
                  className="shrink-0 inline-flex items-center justify-center gap-3 px-6 py-4 rounded-xl bg-white/15 border-2 border-white/70 hover:bg-white hover:text-[#0A308A] text-white text-xs font-extrabold uppercase tracking-wider transition-colors self-start lg:self-center"
                >
                  <Crosshair className="w-4 h-4" aria-hidden="true" />
                  <span>Open Find Businesses</span>
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 5D: FULL-WIDTH ELECTRIC YELLOW BAND (matching Tymal vibrant yellow band) */}
        <section className="relative bg-[#EDE722] text-[#08141E] py-14 sm:py-16 overflow-hidden">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 w-1/3 opacity-25"
            style={{
              backgroundImage:
                'radial-gradient(circle at 15% 85%, #ffffff 0%, transparent 55%)',
            }}
          />
          <div className="relative max-w-[1280px] mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-5 space-y-5">
              <span className="inline-block px-2.5 py-1 rounded bg-[#08141E] text-white text-[10px] font-extrabold uppercase tracking-widest">
                How Evereview Works
              </span>
              <h2 className="font-display text-4xl sm:text-6xl font-extrabold italic uppercase leading-[0.94]">
                Honest Ratings, Zero Duplicates
              </h2>
              <p className="text-sm sm:text-base text-[#1E252D] font-medium leading-relaxed">
                Search first, add readable 500-word item overviews when something is missing, and rate every product, phone, show, place, or local business on the 1–7 star scale.
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  href="/profile"
                  className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-lg bg-[#08141E] text-white text-xs font-extrabold uppercase tracking-wider hover:bg-[#13293F] transition-colors"
                >
                  <span>Open Business Profile</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </Link>
                <button
                  type="button"
                  onClick={scrollToSearchAndAdd}
                  className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-lg border-2 border-[#08141E] text-[#08141E] text-xs font-extrabold uppercase tracking-wider hover:bg-[#08141E]/10 transition-colors"
                >
                  <span>Add Universal Item</span>
                </button>
              </div>
            </div>

            <div className="lg:col-span-7">
              <div className="rounded-2xl border-4 border-white bg-[#08141E] text-white p-6 sm:p-8 shadow-xl space-y-6">
                <div className="flex items-center justify-between gap-4 border-b border-white/10 pb-4">
                  <div className="flex items-center gap-2.5">
                    <span className="w-9 h-9 rounded-lg bg-[#EDE722] text-[#08141E] flex items-center justify-center">
                      <Star className="w-5 h-5 fill-current" aria-hidden="true" />
                    </span>
                    <div>
                      <div className="text-[10px] font-extrabold uppercase tracking-widest text-[#16B59C]">
                        Platform Architecture
                      </div>
                      <div className="font-display text-xl font-extrabold italic uppercase">
                        Three Core Standards
                      </div>
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded bg-white text-[#08141E] text-[10px] font-extrabold uppercase tracking-wider">
                    1–7 ★ Scale
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="rounded-xl bg-[#0D1E2E] border border-white/10 p-4 space-y-2">
                    <div className="text-xs font-extrabold uppercase tracking-wider text-[#EDE722]">
                      01 · Shared Lookup
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      Every search checks existing entries first so reviews stay consolidated on one page.
                    </p>
                  </div>
                  <div className="rounded-xl bg-[#0D1E2E] border border-white/10 p-4 space-y-2">
                    <div className="text-xs font-extrabold uppercase tracking-wider text-[#16B59C]">
                      02 · 500-Word Context
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      Multi-paragraph readable descriptions explain products, phones, places, and people clearly.
                    </p>
                  </div>
                  <div className="rounded-xl bg-[#0D1E2E] border border-white/10 p-4 space-y-2">
                    <div className="text-xs font-extrabold uppercase tracking-wider text-[#F25C1F]">
                      03 · Free Map Pins
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      Owners manage drafts privately and publish multiple local business locations with GPS pins.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 6: FAQ WITH LIVE SEARCH (matching "VOS QUESTIONS, NOS RÉPONSES") */}
        <section id="how-it-works" className="contour-light-bg py-14 sm:py-18">
          <div className="max-w-[920px] mx-auto px-4 sm:px-6 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div className="space-y-1">
                <p className="text-xs font-extrabold uppercase tracking-widest text-[#0E948C]">
                  Evereview · Questions &amp; Standards
                </p>
                <h2 className="font-display text-4xl sm:text-5xl font-extrabold italic uppercase tracking-tight leading-none text-[#08141E]">
                  Your Questions, Answered
                </h2>
              </div>

              <a
                href="#most-reviewed"
                className="inline-flex items-center gap-2 self-start sm:self-end px-4 py-2.5 rounded-lg bg-[#08141E] text-white text-xs font-extrabold uppercase tracking-wider hover:bg-[#13293F] transition-colors whitespace-nowrap"
              >
                <span>Browse Directory</span>
                <span className="w-5 h-5 rounded bg-[#EDE722] text-[#08141E] flex items-center justify-center">
                  <ArrowRight className="w-3 h-3" aria-hidden="true" />
                </span>
              </a>
            </div>

            {/* FAQ Live Search Bar */}
            <div className="bg-white rounded-xl border border-[#E2E0D4] p-2 flex items-center gap-2 shadow-sm">
              <Search className="w-4 h-4 text-[#5A606B] ml-2.5 shrink-0" aria-hidden="true" />
              <input
                type="text"
                value={faqQuery}
                onChange={(e) => {
                  setFaqQuery(e.target.value);
                  setOpenFaqIndex(0);
                }}
                placeholder="Search a question (e.g. 1–7 stars, 500 words, duplicate, GPS)..."
                aria-label="Search frequently asked questions"
                className="flex-1 bg-transparent py-2 text-sm text-[#08141E] placeholder:text-[#787F8B] focus:outline-none"
              />
              {faqQuery ? (
                <button
                  type="button"
                  onClick={() => setFaqQuery('')}
                  aria-label="Clear question search"
                  className="w-9 h-9 rounded-lg bg-[#EDE722] text-[#08141E] flex items-center justify-center hover:bg-[#F5F049] transition-colors shrink-0"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              ) : (
                <span className="w-9 h-9 rounded-lg bg-[#EDE722] text-[#08141E] flex items-center justify-center shrink-0">
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </span>
              )}
            </div>

            <div className="space-y-2.5">
              {FAQ_ITEMS.filter((faq) => {
                const q = faqQuery.trim().toLowerCase();
                if (!q) return true;
                return (
                  faq.q.toLowerCase().includes(q) ||
                  faq.a.toLowerCase().includes(q) ||
                  faq.tag.toLowerCase().includes(q)
                );
              }).map((faq, idx) => {
                const isOpen = openFaqIndex === idx;
                return (
                  <div
                    key={faq.q}
                    className="bg-white rounded-xl border border-[#E2E0D4] overflow-hidden"
                  >
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                      className="w-full px-5 py-4 flex items-center justify-between gap-4 text-left hover:bg-[#FAF9F5] transition-colors"
                    >
                      <span className="font-bold text-sm sm:text-base text-[#08141E]">
                        {faq.q}
                      </span>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="hidden sm:inline-block text-[10px] font-extrabold uppercase tracking-widest text-[#787F8B]">
                          {faq.tag}
                        </span>
                        <span className="w-7 h-7 rounded-full border border-[#E2E0D4] flex items-center justify-center text-[#5A606B]">
                          <ChevronDown
                            className={`w-4 h-4 transition-transform duration-200 ${
                              isOpen ? 'rotate-180' : ''
                            }`}
                            aria-hidden="true"
                          />
                        </span>
                      </div>
                    </button>
                    {isOpen && (
                      <div className="px-5 pb-5 border-t border-[#F0EFE7] pt-3.5 space-y-3">
                        <p className="text-sm text-[#4B525C] leading-relaxed">
                          {faq.a}
                        </p>
                        <div>
                          {faq.ctaHref.startsWith('/') ? (
                            <Link
                              href={faq.ctaHref}
                              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#08141E] text-white text-xs font-extrabold uppercase tracking-wider hover:bg-[#13293F] transition-colors"
                            >
                              <span>{faq.ctaLabel}</span>
                              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                            </Link>
                          ) : (
                            <a
                              href={faq.ctaHref}
                              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#08141E] text-white text-xs font-extrabold uppercase tracking-wider hover:bg-[#13293F] transition-colors"
                            >
                              <span>{faq.ctaLabel}</span>
                              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                            </a>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}

              {FAQ_ITEMS.filter((faq) => {
                const q = faqQuery.trim().toLowerCase();
                if (!q) return true;
                return (
                  faq.q.toLowerCase().includes(q) ||
                  faq.a.toLowerCase().includes(q) ||
                  faq.tag.toLowerCase().includes(q)
                );
              }).length === 0 && (
                <div className="bg-white rounded-xl border border-[#E2E0D4] p-6 text-center text-sm text-[#4B525C]">
                  No FAQ matches &ldquo;{faqQuery}&rdquo;. Try searching &ldquo;stars&rdquo;, &ldquo;500&rdquo;, or &ldquo;GPS&rdquo;.
                </div>
              )}
            </div>
          </div>
        </section>
      </main>

      <FloatingPaginationDock
        currentPage={safePage}
        totalPages={totalPages}
        totalItems={combinedLiveEntries.length}
        pageSize={pageSize}
        onPageChange={handlePageChange}
        onPageSizeChange={handlePageSizeChange}
        onScrollToDirectory={scrollToDirectory}
      />

      <SiteFooter />
    </div>
  );
}
