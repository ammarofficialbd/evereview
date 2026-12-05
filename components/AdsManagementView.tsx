'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Building2,
  Check,
  Code2,
  Edit3,
  ExternalLink,
  FolderTree,
  Heart,
  Image as ImageIcon,
  Layers,
  LogIn,
  MapPin,
  Megaphone,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  Tag,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { useFirebase } from './FirebaseProvider';
import { SiteHeader } from './SiteHeader';
import { SiteFooter } from './SiteFooter';
import { AddItemPanel } from './AddItemPanel';
import { AdminGmapsScraperPanel } from './AdminGmapsScraperPanel';
import { CategoryIcon } from './CategoryIcon';
import { BusinessCategoryIcon } from './BusinessCategoryIcon';
import {
  adminDeleteUnreviewedItem,
  adminSetBusinessPromoted,
  adminSetItemSponsored,
  createAdRequest,
  createSiteAd,
  DEFAULT_CATALOG_CONFIG,
  deleteAdRequest,
  deleteDonationRecord,
  deleteSiteAd,
  setSiteAdStatus,
  updateAdRequestStatus,
  updateItemDetails,
  updateSiteAd,
  upsertCatalogConfig,
  upsertDonationConfig,
} from '@/lib/reviews-service';
import { sanitizeAdDestinationUrl, sanitizeExternalUrl } from '@/lib/geo';
import {
  AD_PLACEMENTS,
  BUSINESS_CATEGORIES,
  DEFAULT_COUNTRIES,
  getBusinessCategoryTheme,
  getCategoryTheme,
  getPersonSubCategoryGroups,
  ITEM_CATEGORIES,
  MAX_SERVICES_PER_BUSINESS_CATEGORY,
  MAX_SUBCATEGORIES_PER_CATEGORY,
  VALIDATION_LIMITS,
  type AdLinkedTargetType,
  type AdPlacement,
  type AdRequest,
  type AdStatus,
  type ReviewItem,
  type SiteAd,
} from '@/lib/types';

type AdminTab =
  | 'campaigns'
  | 'categories'
  | 'business-services'
  | 'gmaps-import'
  | 'json'
  | 'directory'
  | 'requests'
  | 'donations';

function resolveAdminTab(tab?: string): AdminTab {
  if (
    tab === 'campaigns' ||
    tab === 'categories' ||
    tab === 'business-services' ||
    tab === 'gmaps-import' ||
    tab === 'json' ||
    tab === 'directory' ||
    tab === 'requests' ||
    tab === 'donations'
  ) {
    return tab;
  }
  return 'campaigns';
}

const PLACEMENT_META: Record<
  AdPlacement,
  { label: string; short: string; description: string }
> = {
  hero: {
    label: 'Hero Spotlight Card',
    short: 'Hero',
    description: 'Top-right hero card in the main search banner (with Sponsored eyebrow & product image).',
  },
  map_slot_1: {
    label: 'Map Finder Slot 01',
    short: 'Map #1',
    description: 'First sponsored card right beside the interactive Local Business Leaflet map.',
  },
  map_slot_2: {
    label: 'Map Finder Slot 02',
    short: 'Map #2',
    description: 'Second sponsored card beside the interactive Local Business Leaflet map.',
  },
  directory_banner: {
    label: 'Directory Sponsored Banner',
    short: 'Directory',
    description: 'Wide editorial sponsored banner inside the Live Directory section.',
  },
};

export function AdsManagementView({ initialTab }: { initialTab?: string }) {
  const {
    user,
    authReady,
    authBusy,
    signInWithGoogle,
    isAdmin,
    items,
    businesses,
    allSiteAds,
    adRequests,
    donationConfig,
    publicDonations,
    categories,
    subCategoriesMap,
    brands,
    businessCategories,
    businessServicesMap,
  } = useFirebase();

  const resolvedTab = resolveAdminTab(initialTab);
  const [activeTab, setActiveTab] = useState<AdminTab>(resolvedTab);
  const [prevInitialTab, setPrevInitialTab] = useState<string | undefined>(initialTab);
  if (initialTab !== prevInitialTab) {
    setPrevInitialTab(initialTab);
    setActiveTab(resolveAdminTab(initialTab));
  }

  // Admin Campaign Form State
  const [editingAdId, setEditingAdId] = useState<string | null>(null);
  const [adTitle, setAdTitle] = useState('');
  const [adEyebrow, setAdEyebrow] = useState('Sponsored');
  const [adDescription, setAdDescription] = useState('');
  const [adImageUrl, setAdImageUrl] = useState('');
  const [adCtaLabel, setAdCtaLabel] = useState('Open Now');
  const [adTargetUrl, setAdTargetUrl] = useState('/');
  const [adPlacement, setAdPlacement] = useState<AdPlacement>('hero');
  const [adBadgeText, setAdBadgeText] = useState('Featured');
  const [adStatus, setAdStatus] = useState<AdStatus>('active');
  const [adPriority, setAdPriority] = useState<number>(60);
  const [adLinkedType, setAdLinkedType] = useState<AdLinkedTargetType>('custom');
  const [adLinkedId, setAdLinkedId] = useState('');
  const [adBusy, setAdBusy] = useState(false);
  const [adError, setAdError] = useState<string | null>(null);
  const [adNotice, setAdNotice] = useState<string | null>(null);

  // Admin Categories, Sub-Categories & Brands Manager State
  const [selectedCatalogCat, setSelectedCatalogCat] = useState<string>('Product');
  const [newCategoryName, setNewCategoryName] = useState('');
  const [newSubCategoryName, setNewSubCategoryName] = useState('');
  const [catalogSubFilter, setCatalogSubFilter] = useState('');
  const [newBrandName, setNewBrandName] = useState('');
  const [selectedCatalogBizCat, setSelectedCatalogBizCat] = useState<string>('Plumber');
  const [newBusinessCategoryName, setNewBusinessCategoryName] = useState('');
  const [newBizServiceName, setNewBizServiceName] = useState('');
  const [catalogBizServiceFilter, setCatalogBizServiceFilter] = useState('');
  const [catalogBusy, setCatalogBusy] = useState(false);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [catalogNotice, setCatalogNotice] = useState<string | null>(null);
  const [confirmResetCatalog, setConfirmResetCatalog] = useState(false);

  // Admin Directory Sponsor & Item Moderation State
  const [dirSearch, setDirSearch] = useState('');
  const [togglingItemId, setTogglingItemId] = useState<string | null>(null);
  const [togglingBizId, setTogglingBizId] = useState<string | null>(null);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [editItemCat, setEditItemCat] = useState<string>('Product');
  const [editItemSubCat, setEditItemSubCat] = useState<string>('');
  const [editItemBrand, setEditItemBrand] = useState<string>('');
  const [editItemCountry, setEditItemCountry] = useState<string>('');
  const [savingItemId, setSavingItemId] = useState<string | null>(null);
  const [confirmDeleteItemId, setConfirmDeleteItemId] = useState<string | null>(null);
  const [deletingItemId, setDeletingItemId] = useState<string | null>(null);
  const [dirModNotice, setDirModNotice] = useState<string | null>(null);
  const [dirModError, setDirModError] = useState<string | null>(null);

  // Admin Requests Action State
  const [reqBusyId, setReqBusyId] = useState<string | null>(null);

  // Admin Donation Config Draft Overrides
  const [donEnabled, setDonEnabled] = useState<boolean | null>(null);
  const [donHeadline, setDonHeadline] = useState<string | null>(null);
  const [donDescription, setDonDescription] = useState<string | null>(null);
  const [donPrimaryLabel, setDonPrimaryLabel] = useState<string | null>(null);
  const [donPrimaryUrl, setDonPrimaryUrl] = useState<string | null>(null);
  const [donSecondaryLabel, setDonSecondaryLabel] = useState<string | null>(null);
  const [donSecondaryUrl, setDonSecondaryUrl] = useState<string | null>(null);
  const [donDirectNote, setDonDirectNote] = useState<string | null>(null);
  const [donAmountsText, setDonAmountsText] = useState<string | null>(null);
  const [donBusy, setDonBusy] = useState(false);
  const [donNotice, setDonNotice] = useState<string | null>(null);
  const [donError, setDonError] = useState<string | null>(null);

  // Public User Free Sponsor Request Form State
  const [reqTitle, setReqTitle] = useState('');
  const [reqPlacement, setReqPlacement] = useState<AdPlacement>('hero');
  const [reqTargetUrl, setReqTargetUrl] = useState('');
  const [reqImageUrl, setReqImageUrl] = useState('');
  const [reqNotes, setReqNotes] = useState('');
  const [reqSubmitting, setReqSubmitting] = useState(false);
  const [reqNotice, setReqNotice] = useState<string | null>(null);
  const [reqError, setReqError] = useState<string | null>(null);

  const effectiveDonEnabled = donEnabled ?? donationConfig.enabled;
  const effectiveDonHeadline = donHeadline ?? donationConfig.headline;
  const effectiveDonDescription = donDescription ?? donationConfig.description;
  const effectiveDonPrimaryLabel = donPrimaryLabel ?? donationConfig.primaryLinkLabel;
  const effectiveDonPrimaryUrl = donPrimaryUrl ?? donationConfig.primaryLinkUrl;
  const effectiveDonSecondaryLabel = donSecondaryLabel ?? donationConfig.secondaryLinkLabel;
  const effectiveDonSecondaryUrl = donSecondaryUrl ?? donationConfig.secondaryLinkUrl;
  const effectiveDonDirectNote = donDirectNote ?? donationConfig.directNote;
  const effectiveDonAmountsText =
    donAmountsText ?? donationConfig.suggestedAmounts.join(', ');

  const sponsoredItemsCount = useMemo(
    () => items.filter((it) => it.isSponsored).length,
    [items]
  );
  const promotedBizCount = useMemo(
    () =>
      businesses.filter(
        (b) =>
          b.isPromoted ||
          b.isPaid ||
          b.listingTier === 'featured' ||
          b.listingTier === 'paid'
      ).length,
    [businesses]
  );
  const pendingRequestsCount = useMemo(
    () => adRequests.filter((r) => r.status === 'pending').length,
    [adRequests]
  );

  const filteredItemsForAdmin = useMemo(() => {
    const q = dirSearch.trim().toLowerCase();
    const list = q
      ? items.filter(
          (i) =>
            i.name.toLowerCase().includes(q) ||
            i.category.toLowerCase().includes(q) ||
            i.brand.toLowerCase().includes(q) ||
            i.country.toLowerCase().includes(q)
        )
      : items;
    return [...list].sort((a, b) => Number(b.isSponsored) - Number(a.isSponsored));
  }, [items, dirSearch]);

  const filteredBizForAdmin = useMemo(() => {
    const q = dirSearch.trim().toLowerCase();
    const list = q
      ? businesses.filter(
          (b) =>
            b.name.toLowerCase().includes(q) ||
            b.category.toLowerCase().includes(q) ||
            b.city.toLowerCase().includes(q)
        )
      : businesses;
    return [...list].sort((a, b) => Number(b.isPromoted) - Number(a.isPromoted));
  }, [businesses, dirSearch]);

  const resetAdForm = () => {
    setEditingAdId(null);
    setAdTitle('');
    setAdEyebrow('Sponsored');
    setAdDescription('');
    setAdImageUrl('');
    setAdCtaLabel('Open Now');
    setAdTargetUrl('/');
    setAdPlacement('hero');
    setAdBadgeText('Featured');
    setAdStatus('active');
    setAdPriority(60);
    setAdLinkedType('custom');
    setAdLinkedId('');
    setAdError(null);
  };

  const loadAdIntoForm = (ad: SiteAd) => {
    setEditingAdId(ad.id);
    setAdTitle(ad.title);
    setAdEyebrow(ad.eyebrow || 'Sponsored');
    setAdDescription(ad.description);
    setAdImageUrl(ad.imageUrl);
    setAdCtaLabel(ad.ctaLabel || 'Open Now');
    setAdTargetUrl(ad.targetUrl);
    setAdPlacement(ad.placement);
    setAdBadgeText(ad.badgeText);
    setAdStatus(ad.status);
    setAdPriority(ad.priority);
    setAdLinkedType(ad.linkedTargetType);
    setAdLinkedId(ad.linkedTargetId);
    setAdError(null);
    setAdNotice(null);
  };

  const handleLinkPreset = (type: 'item' | 'business', id: string) => {
    if (!id) {
      setAdLinkedType('custom');
      setAdLinkedId('');
      return;
    }
    if (type === 'item') {
      const found = items.find((i) => i.id === id);
      if (!found) return;
      setAdLinkedType('item');
      setAdLinkedId(found.id);
      setAdTitle(found.name);
      setAdDescription(found.description.slice(0, 220));
      setAdImageUrl(found.imageUrl || '');
      setAdTargetUrl(`/items/${found.id}`);
      setAdBadgeText(found.category);
      setAdCtaLabel('Open & Rate');
    } else {
      const found = businesses.find((b) => b.id === id);
      if (!found) return;
      setAdLinkedType('business');
      setAdLinkedId(found.id);
      setAdTitle(found.name);
      setAdDescription(found.description.slice(0, 220) || found.address);
      setAdImageUrl(found.photos[0] || '');
      setAdTargetUrl(`/businesses/${found.id}`);
      setAdBadgeText(found.category);
      setAdCtaLabel('View Business');
    }
  };

  const handleSaveAd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !isAdmin) return;
    setAdError(null);
    setAdNotice(null);
    setAdBusy(true);

    try {
      if (editingAdId) {
        await updateSiteAd({
          adId: editingAdId,
          title: adTitle,
          eyebrow: adEyebrow,
          description: adDescription,
          imageUrl: adImageUrl,
          ctaLabel: adCtaLabel,
          targetUrl: adTargetUrl,
          placement: adPlacement,
          badgeText: adBadgeText,
          status: adStatus,
          priority: adPriority,
          linkedTargetType: adLinkedType,
          linkedTargetId: adLinkedId,
        });
        setAdNotice('Ad campaign updated live across the site.');
      } else {
        await createSiteAd({
          user,
          title: adTitle,
          eyebrow: adEyebrow,
          description: adDescription,
          imageUrl: adImageUrl,
          ctaLabel: adCtaLabel,
          targetUrl: adTargetUrl,
          placement: adPlacement,
          badgeText: adBadgeText,
          status: adStatus,
          priority: adPriority,
          linkedTargetType: adLinkedType,
          linkedTargetId: adLinkedId,
        });
        setAdNotice('New sponsored ad published!');
      }
      resetAdForm();
    } catch (err) {
      setAdError(err instanceof Error ? err.message : 'Unable to save ad campaign.');
    } finally {
      setAdBusy(false);
    }
  };

  const activeCatalogCategory = categories.includes(selectedCatalogCat)
    ? selectedCatalogCat
    : categories[0] || 'Product';
  const activeCatalogSubs = subCategoriesMap[activeCatalogCategory] || [];

  const activeCatalogBizCat = businessCategories.includes(selectedCatalogBizCat)
    ? selectedCatalogBizCat
    : businessCategories[0] || 'Plumber';
  const activeCatalogBizServices = businessServicesMap[activeCatalogBizCat] || [];

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !isAdmin) return;
    setCatalogError(null);
    setCatalogNotice(null);

    const clean = newCategoryName.trim().slice(0, VALIDATION_LIMITS.CATEGORY_MAX);
    if (!clean) {
      setCatalogError('Enter a category name.');
      return;
    }
    if (categories.some((c) => c.toLowerCase() === clean.toLowerCase())) {
      setCatalogError(`Category "${clean}" already exists.`);
      return;
    }
    if (categories.length >= 40) {
      setCatalogError('Maximum of 40 categories reached.');
      return;
    }

    const nextCategories = [...categories, clean];
    const nextMap = { ...subCategoriesMap, [clean]: [] };

    setCatalogBusy(true);
    try {
      await upsertCatalogConfig({
        user,
        categories: nextCategories,
        subCategoriesByCategory: nextMap,
        brands,
        businessCategories,
        businessServicesByCategory: businessServicesMap,
      });
      setSelectedCatalogCat(clean);
      setNewCategoryName('');
      setCatalogNotice(`Added category "${clean}". Now add sub-categories or start using it live.`);
    } catch (err) {
      setCatalogError(err instanceof Error ? err.message : 'Unable to add category.');
    } finally {
      setCatalogBusy(false);
    }
  };

  const handleRemoveCategory = async (catToRemove: string) => {
    if (!user || !isAdmin) return;
    if (categories.length <= 1) {
      setCatalogError('At least one category must remain active.');
      return;
    }
    setCatalogError(null);
    setCatalogNotice(null);

    const nextCategories = categories.filter((c) => c !== catToRemove);
    const nextMap: Record<string, string[]> = {};
    for (const c of nextCategories) {
      nextMap[c] = subCategoriesMap[c] || [];
    }

    setCatalogBusy(true);
    try {
      await upsertCatalogConfig({
        user,
        categories: nextCategories,
        subCategoriesByCategory: nextMap,
        brands,
        businessCategories,
        businessServicesByCategory: businessServicesMap,
      });
      if (selectedCatalogCat === catToRemove) {
        setSelectedCatalogCat(nextCategories[0] || 'Product');
      }
      setCatalogNotice(`Removed category "${catToRemove}" from active user selection.`);
    } catch (err) {
      setCatalogError(err instanceof Error ? err.message : 'Unable to remove category.');
    } finally {
      setCatalogBusy(false);
    }
  };

  const handleAddSubCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !isAdmin) return;
    setCatalogError(null);
    setCatalogNotice(null);

    const clean = newSubCategoryName.trim().slice(0, VALIDATION_LIMITS.SUBCATEGORY_MAX);
    if (!clean) {
      setCatalogError('Enter a sub-category name.');
      return;
    }
    if (activeCatalogSubs.some((s) => s.toLowerCase() === clean.toLowerCase())) {
      setCatalogError(`Sub-category "${clean}" already exists under ${activeCatalogCategory}.`);
      return;
    }
    if (activeCatalogSubs.length >= MAX_SUBCATEGORIES_PER_CATEGORY) {
      setCatalogError(
        `Maximum of ${MAX_SUBCATEGORIES_PER_CATEGORY} sub-categories reached for ${activeCatalogCategory}.`
      );
      return;
    }

    const nextMap = {
      ...subCategoriesMap,
      [activeCatalogCategory]: [...activeCatalogSubs, clean],
    };

    setCatalogBusy(true);
    try {
      await upsertCatalogConfig({
        user,
        categories,
        subCategoriesByCategory: nextMap,
        brands,
        businessCategories,
        businessServicesByCategory: businessServicesMap,
      });
      setNewSubCategoryName('');
      setCatalogNotice(`Added "${clean}" under ${activeCatalogCategory}.`);
    } catch (err) {
      setCatalogError(err instanceof Error ? err.message : 'Unable to add sub-category.');
    } finally {
      setCatalogBusy(false);
    }
  };

  const handleRemoveSubCategory = async (subToRemove: string) => {
    if (!user || !isAdmin) return;
    setCatalogError(null);
    setCatalogNotice(null);

    const nextMap = {
      ...subCategoriesMap,
      [activeCatalogCategory]: activeCatalogSubs.filter((s) => s !== subToRemove),
    };

    setCatalogBusy(true);
    try {
      await upsertCatalogConfig({
        user,
        categories,
        subCategoriesByCategory: nextMap,
        brands,
        businessCategories,
        businessServicesByCategory: businessServicesMap,
      });
      setCatalogNotice(`Removed sub-category "${subToRemove}" from ${activeCatalogCategory}.`);
    } catch (err) {
      setCatalogError(err instanceof Error ? err.message : 'Unable to remove sub-category.');
    } finally {
      setCatalogBusy(false);
    }
  };

  const handleAddBrand = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !isAdmin) return;
    setCatalogError(null);
    setCatalogNotice(null);

    const clean = newBrandName.trim().slice(0, VALIDATION_LIMITS.BRAND_MAX);
    if (!clean) {
      setCatalogError('Enter a brand name.');
      return;
    }
    if (brands.some((b) => b.toLowerCase() === clean.toLowerCase())) {
      setCatalogError(`Brand "${clean}" already exists.`);
      return;
    }
    if (brands.length >= 80) {
      setCatalogError('Maximum of 80 brands reached.');
      return;
    }

    const nextBrands = [...brands, clean];

    setCatalogBusy(true);
    try {
      await upsertCatalogConfig({
        user,
        categories,
        subCategoriesByCategory: subCategoriesMap,
        brands: nextBrands,
        businessCategories,
        businessServicesByCategory: businessServicesMap,
      });
      setNewBrandName('');
      setCatalogNotice(`Added brand "${clean}". Users can now select and filter by ${clean}.`);
    } catch (err) {
      setCatalogError(err instanceof Error ? err.message : 'Unable to add brand.');
    } finally {
      setCatalogBusy(false);
    }
  };

  const handleRemoveBrand = async (brandToRemove: string) => {
    if (!user || !isAdmin) return;
    setCatalogError(null);
    setCatalogNotice(null);

    const nextBrands = brands.filter((b) => b !== brandToRemove);

    setCatalogBusy(true);
    try {
      await upsertCatalogConfig({
        user,
        categories,
        subCategoriesByCategory: subCategoriesMap,
        brands: nextBrands,
        businessCategories,
        businessServicesByCategory: businessServicesMap,
      });
      setCatalogNotice(`Removed brand "${brandToRemove}" from active selection.`);
    } catch (err) {
      setCatalogError(err instanceof Error ? err.message : 'Unable to remove brand.');
    } finally {
      setCatalogBusy(false);
    }
  };

  const handleAddBusinessCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !isAdmin) return;
    setCatalogError(null);
    setCatalogNotice(null);

    const clean = newBusinessCategoryName
      .trim()
      .slice(0, VALIDATION_LIMITS.CATEGORY_MAX);
    if (!clean) {
      setCatalogError('Enter a business category name.');
      return;
    }
    if (businessCategories.some((c) => c.toLowerCase() === clean.toLowerCase())) {
      setCatalogError(`Business category "${clean}" already exists.`);
      return;
    }
    if (businessCategories.length >= 40) {
      setCatalogError('Maximum of 40 business categories reached.');
      return;
    }

    const nextBusinessCategories = [...businessCategories, clean];
    const nextBizServicesMap = { ...businessServicesMap, [clean]: [] };

    setCatalogBusy(true);
    try {
      await upsertCatalogConfig({
        user,
        categories,
        subCategoriesByCategory: subCategoriesMap,
        brands,
        businessCategories: nextBusinessCategories,
        businessServicesByCategory: nextBizServicesMap,
      });
      setSelectedCatalogBizCat(clean);
      setNewBusinessCategoryName('');
      setCatalogNotice(
        `Added business category "${clean}". Now add category services on the right or let businesses list under ${clean}.`
      );
    } catch (err) {
      setCatalogError(
        err instanceof Error ? err.message : 'Unable to add business category.'
      );
    } finally {
      setCatalogBusy(false);
    }
  };

  const handleRemoveBusinessCategory = async (bizCatToRemove: string) => {
    if (!user || !isAdmin) return;
    if (businessCategories.length <= 1) {
      setCatalogError('At least one business category must remain active.');
      return;
    }
    setCatalogError(null);
    setCatalogNotice(null);

    const nextBusinessCategories = businessCategories.filter(
      (c) => c !== bizCatToRemove
    );
    const nextBizServicesMap: Record<string, string[]> = {};
    for (const c of nextBusinessCategories) {
      nextBizServicesMap[c] = businessServicesMap[c] || [];
    }

    setCatalogBusy(true);
    try {
      await upsertCatalogConfig({
        user,
        categories,
        subCategoriesByCategory: subCategoriesMap,
        brands,
        businessCategories: nextBusinessCategories,
        businessServicesByCategory: nextBizServicesMap,
      });
      if (selectedCatalogBizCat === bizCatToRemove) {
        setSelectedCatalogBizCat(nextBusinessCategories[0] || 'Plumber');
      }
      setCatalogNotice(
        `Removed business category "${bizCatToRemove}" from active user selection.`
      );
    } catch (err) {
      setCatalogError(
        err instanceof Error ? err.message : 'Unable to remove business category.'
      );
    } finally {
      setCatalogBusy(false);
    }
  };

  const handleAddBusinessService = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !isAdmin) return;
    setCatalogError(null);
    setCatalogNotice(null);

    const clean = newBizServiceName
      .trim()
      .replace(/\s+/g, ' ')
      .slice(0, VALIDATION_LIMITS.BUSINESS_SERVICE_MAX);
    if (!clean) {
      setCatalogError('Enter a service name.');
      return;
    }
    if (
      activeCatalogBizServices.some(
        (s) => s.toLowerCase() === clean.toLowerCase()
      )
    ) {
      setCatalogError(
        `Service "${clean}" already exists under ${activeCatalogBizCat}.`
      );
      return;
    }
    if (activeCatalogBizServices.length >= MAX_SERVICES_PER_BUSINESS_CATEGORY) {
      setCatalogError(
        `Maximum of ${MAX_SERVICES_PER_BUSINESS_CATEGORY} services reached for ${activeCatalogBizCat}.`
      );
      return;
    }

    const nextBizServicesMap = {
      ...businessServicesMap,
      [activeCatalogBizCat]: [...activeCatalogBizServices, clean],
    };

    setCatalogBusy(true);
    try {
      await upsertCatalogConfig({
        user,
        categories,
        subCategoriesByCategory: subCategoriesMap,
        brands,
        businessCategories,
        businessServicesByCategory: nextBizServicesMap,
      });
      setNewBizServiceName('');
      setCatalogNotice(
        `Added service "${clean}" under ${activeCatalogBizCat}.`
      );
    } catch (err) {
      setCatalogError(
        err instanceof Error ? err.message : 'Unable to add service.'
      );
    } finally {
      setCatalogBusy(false);
    }
  };

  const handleRemoveBusinessService = async (serviceToRemove: string) => {
    if (!user || !isAdmin) return;
    setCatalogError(null);
    setCatalogNotice(null);

    const nextBizServicesMap = {
      ...businessServicesMap,
      [activeCatalogBizCat]: activeCatalogBizServices.filter(
        (s) => s !== serviceToRemove
      ),
    };

    setCatalogBusy(true);
    try {
      await upsertCatalogConfig({
        user,
        categories,
        subCategoriesByCategory: subCategoriesMap,
        brands,
        businessCategories,
        businessServicesByCategory: nextBizServicesMap,
      });
      setCatalogNotice(
        `Removed service "${serviceToRemove}" from ${activeCatalogBizCat}.`
      );
    } catch (err) {
      setCatalogError(
        err instanceof Error ? err.message : 'Unable to remove service.'
      );
    } finally {
      setCatalogBusy(false);
    }
  };

  const handleResetDefaultCatalog = async () => {
    if (!user || !isAdmin) return;
    setCatalogError(null);
    setCatalogNotice(null);
    setCatalogBusy(true);
    try {
      await upsertCatalogConfig({
        user,
        categories: DEFAULT_CATALOG_CONFIG.categories,
        subCategoriesByCategory: DEFAULT_CATALOG_CONFIG.subCategoriesByCategory,
        brands: DEFAULT_CATALOG_CONFIG.brands,
        businessCategories: DEFAULT_CATALOG_CONFIG.businessCategories,
        businessServicesByCategory:
          DEFAULT_CATALOG_CONFIG.businessServicesByCategory,
      });
      setConfirmResetCatalog(false);
      setSelectedCatalogCat('Product');
      setSelectedCatalogBizCat('Plumber');
      setCatalogNotice(
        'Restored default Categories, Sub-Categories, Brands, Business Categories, and Category Services.'
      );
    } catch (err) {
      setCatalogError(err instanceof Error ? err.message : 'Unable to reset catalog.');
    } finally {
      setCatalogBusy(false);
    }
  };

  const handleStartEditItemCategory = (item: ReviewItem) => {
    setDirModError(null);
    setDirModNotice(null);
    setEditingItemId(item.id);
    setEditItemCat(categories.includes(item.category) ? item.category : categories[0] || 'Product');
    setEditItemSubCat(item.subCategory || '');
    setEditItemBrand(item.brand || '');
    setEditItemCountry(item.country || '');
  };

  const handleSaveItemCategory = async (item: ReviewItem) => {
    if (!isAdmin) return;
    setDirModError(null);
    setDirModNotice(null);
    if (editItemCat === 'Person' && !editItemCountry.trim()) {
      setDirModError('Please select a country when saving a Person item.');
      return;
    }
    setSavingItemId(item.id);
    try {
      await updateItemDetails({
        itemId: item.id,
        category: editItemCat,
        subCategory: editItemSubCat,
        brand: editItemCat === 'Person' ? '' : editItemBrand,
        country: editItemCat === 'Person' ? editItemCountry : '',
        description: item.description,
        imageUrl: item.imageUrl,
        allowedCategories: categories,
        subCategoriesMap,
        allowedBrands: brands,
      });
      setEditingItemId(null);
      setDirModNotice(`Updated catalog tags for "${item.name}".`);
    } catch (err) {
      setDirModError(err instanceof Error ? err.message : 'Unable to update item details.');
    } finally {
      setSavingItemId(null);
    }
  };

  const handleDeleteUnreviewedItem = async (item: ReviewItem) => {
    if (!isAdmin || item.reviewCount > 0) return;
    setDirModError(null);
    setDirModNotice(null);
    setDeletingItemId(item.id);
    try {
      await adminDeleteUnreviewedItem(item.id);
      setConfirmDeleteItemId(null);
      setDirModNotice(`Deleted unreviewed item "${item.name}".`);
    } catch (err) {
      setDirModError(err instanceof Error ? err.message : 'Unable to delete item.');
    } finally {
      setDeletingItemId(null);
    }
  };

  const handleToggleItemSponsored = async (itemId: string, nextVal: boolean) => {
    setTogglingItemId(itemId);
    try {
      await adminSetItemSponsored({ itemId, isSponsored: nextVal });
    } finally {
      setTogglingItemId(null);
    }
  };

  const handleToggleBizPromoted = async (businessId: string, nextVal: boolean) => {
    setTogglingBizId(businessId);
    try {
      await adminSetBusinessPromoted({
        businessId,
        isPromoted: nextVal,
        listingTier: nextVal ? 'featured' : 'free',
      });
    } finally {
      setTogglingBizId(null);
    }
  };

  const handleApproveRequestAndCreateAd = async (req: AdRequest) => {
    if (!user || !isAdmin) return;
    setReqBusyId(req.id);
    try {
      await createSiteAd({
        user,
        title: req.title,
        eyebrow: 'Sponsored',
        description: req.notes || 'Community featured placement',
        imageUrl: req.imageUrl,
        ctaLabel: 'Open Now',
        targetUrl: req.targetUrl,
        placement: req.placement,
        badgeText: 'Community Sponsor',
        status: 'active',
        priority: 55,
        linkedTargetType: 'custom',
        linkedTargetId: '',
      });
      await updateAdRequestStatus({ requestId: req.id, status: 'approved' });
    } finally {
      setReqBusyId(null);
    }
  };

  const handleSaveDonationConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !isAdmin) return;
    setDonError(null);
    setDonNotice(null);
    setDonBusy(true);

    const parsedAmounts = effectiveDonAmountsText
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isFinite(n) && n > 0);

    try {
      await upsertDonationConfig({
        user,
        enabled: effectiveDonEnabled,
        headline: effectiveDonHeadline,
        description: effectiveDonDescription,
        primaryLinkLabel: effectiveDonPrimaryLabel,
        primaryLinkUrl: effectiveDonPrimaryUrl,
        secondaryLinkLabel: effectiveDonSecondaryLabel,
        secondaryLinkUrl: effectiveDonSecondaryUrl,
        directNote: effectiveDonDirectNote,
        suggestedAmounts: parsedAmounts,
      });
      setDonNotice('Donation settings saved and updated live on /donate.');
    } catch (err) {
      setDonError(err instanceof Error ? err.message : 'Unable to save donation settings.');
    } finally {
      setDonBusy(false);
    }
  };

  const handleSubmitPublicAdRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setReqError(null);
    setReqNotice(null);

    let activeUser = user;
    if (!activeUser) {
      activeUser = await signInWithGoogle();
      if (!activeUser) return;
    }

    setReqSubmitting(true);
    try {
      await createAdRequest({
        user: activeUser,
        title: reqTitle,
        placement: reqPlacement,
        targetUrl: reqTargetUrl,
        imageUrl: reqImageUrl,
        notes: reqNotes,
      });
      setReqTitle('');
      setReqTargetUrl('');
      setReqImageUrl('');
      setReqNotes('');
      setReqNotice(
        'Your free sponsored ad request has been submitted for review!'
      );
    } catch (err) {
      setReqError(err instanceof Error ? err.message : 'Unable to submit request.');
    } finally {
      setReqSubmitting(false);
    }
  };

  const safePreviewImg = sanitizeExternalUrl(adImageUrl);

  return (
    <div className="min-h-screen flex flex-col">
      <SiteHeader />

      <main className="flex-1">
        {/* TOP DARK CONSOLE HEADER */}
        <section className="contour-dark-bg text-white py-10 sm:py-12">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="space-y-2.5 max-w-2xl">
              <div className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-widest">
                <span className="px-2 py-0.5 rounded bg-[#EDE722] text-[#08141E]">
                  {isAdmin ? 'ads.evereview' : 'Free Sponsors'}
                </span>
                <span className="text-[#16B59C]">
                  {isAdmin
                    ? 'Admin Site Control Console'
                    : 'Community Spotlight Program'}
                </span>
              </div>
              <h1 className="font-display text-4xl sm:text-6xl font-extrabold italic uppercase leading-[0.94]">
                {isAdmin ? 'Admin Site Manager' : 'Apply for Free Ads'}
              </h1>
              <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
                {isAdmin
                  ? 'Full site administration — manage Categories & Sub-Categories, Bulk JSON Import, Sponsored Ads, Item & Business moderation, Sponsor Requests, and Donation settings.'
                  : 'Sponsored placements on Evereview are 100% free right now. Submit your product, website, or local business to apply for a featured spot.'}
              </p>
            </div>

            {isAdmin ? (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 shrink-0">
                <div className="rounded-xl bg-[#0D1E2E] border border-white/15 px-4 py-3">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Active Ads
                  </div>
                  <div className="font-display text-2xl font-extrabold italic text-[#EDE722] tabular-nums">
                    {allSiteAds.filter((a) => a.status === 'active').length}
                  </div>
                </div>
                <div className="rounded-xl bg-[#0D1E2E] border border-white/15 px-4 py-3">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Hero Items
                  </div>
                  <div className="font-display text-2xl font-extrabold italic text-[#16B59C] tabular-nums">
                    {sponsoredItemsCount}
                  </div>
                </div>
                <div className="rounded-xl bg-[#0D1E2E] border border-white/15 px-4 py-3">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Map Biz Ads
                  </div>
                  <div className="font-display text-2xl font-extrabold italic text-white tabular-nums">
                    {promotedBizCount}
                  </div>
                </div>
                <div className="rounded-xl bg-[#0D1E2E] border border-white/15 px-4 py-3">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Requests
                  </div>
                  <div className="font-display text-2xl font-extrabold italic text-[#EDE722] tabular-nums">
                    {pendingRequestsCount}
                  </div>
                </div>
              </div>
            ) : (
              <div className="bg-[#0D1E2E] border border-white/15 rounded-xl p-4 max-w-sm space-y-2">
                <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#EDE722]">
                  <ShieldCheck className="w-4 h-4" />
                  <span>100% Free Sponsors</span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  No pricing plans required right now. Want to support Evereview instead?{' '}
                  <Link href="/donate" className="text-[#16B59C] font-bold underline">
                    Make a voluntary donation
                  </Link>
                  .
                </p>
              </div>
            )}
          </div>
        </section>

        {/* MAIN CONSOLE OR PUBLIC REQUEST AREA */}
        <section className="contour-light-bg py-10 sm:py-14">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 space-y-8">
            {!authReady ? (
              <div className="h-64 rounded-2xl bg-white border border-[#DFDDD0] animate-pulse" />
            ) : isAdmin ? (
              <>
                {/* ADMIN TAB BAR */}
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex flex-wrap items-center gap-2">
                    {(
                      [
                        {
                          id: 'campaigns',
                          label: `Site Ads (${allSiteAds.length})`,
                          icon: Megaphone,
                        },
                        {
                          id: 'categories',
                          label: `Item Categories & Brands (${categories.length}/${brands.length})`,
                          icon: FolderTree,
                        },
                        {
                          id: 'business-services',
                          label: `Business & Services (${businessCategories.length})`,
                          icon: Wrench,
                        },
                        {
                          id: 'gmaps-import',
                          label: 'GMaps Scraper',
                          icon: MapPin,
                        },
                        {
                          id: 'json',
                          label: 'JSON Import',
                          icon: Code2,
                        },
                        {
                          id: 'directory',
                          label: `Items & Businesses (${items.length + businesses.length})`,
                          icon: Layers,
                        },
                        {
                          id: 'requests',
                          label: `Requests (${pendingRequestsCount} Pending)`,
                          icon: Sparkles,
                        },
                        {
                          id: 'donations',
                          label: 'Donations',
                          icon: Heart,
                        },
                      ] as const
                    ).map((tab) => {
                      const Icon = tab.icon;
                      const active = activeTab === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setActiveTab(tab.id)}
                          className={`inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-lg text-xs font-extrabold uppercase tracking-wider transition-colors ${
                            active
                              ? 'bg-[#08141E] text-[#EDE722]'
                              : 'bg-white border border-[#E2E0D4] text-[#26323F] hover:border-[#08141E]'
                          }`}
                        >
                          <Icon className="w-4 h-4" aria-hidden="true" />
                          <span>{tab.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  <Link
                    href="/"
                    className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#0E948C] hover:underline"
                  >
                    <span>View Live Site</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>

                {/* TAB 1: SITE AD CAMPAIGNS */}
                {activeTab === 'campaigns' && (
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                    {/* Create / Edit Ad Form */}
                    <div className="lg:col-span-5 bg-white rounded-2xl border-2 border-[#08141E] p-6 space-y-5">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#0E948C]">
                            {editingAdId ? 'Editing Campaign' : 'Create Site-Wide Ad'}
                          </div>
                          <h2 className="font-display text-2xl font-extrabold italic uppercase text-[#08141E]">
                            {editingAdId ? 'Update Sponsored Ad' : 'New Sponsored Placement'}
                          </h2>
                        </div>
                        {editingAdId && (
                          <button
                            type="button"
                            onClick={resetAdForm}
                            className="p-2 rounded-lg border border-[#E2E0D4] text-[#5A606B] hover:text-[#08141E]"
                            aria-label="Cancel edit"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        )}
                      </div>

                      {/* Quick Prefill from Existing Item or Business */}
                      <div className="rounded-xl bg-[#FAF9F5] border border-[#E2E0D4] p-3.5 space-y-2.5">
                        <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#26323F]">
                          Quick Fill From Directory (Optional)
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <select
                            aria-label="Prefill from item"
                            value={adLinkedType === 'item' ? adLinkedId : ''}
                            onChange={(e) => handleLinkPreset('item', e.target.value)}
                            className="min-h-[38px] px-2.5 py-1.5 rounded-lg border border-[#D6D3C4] bg-white text-xs text-[#08141E]"
                          >
                            <option value="">Pick an Item...</option>
                            {items.map((it) => (
                              <option key={it.id} value={it.id}>
                                {it.name} ({it.category})
                              </option>
                            ))}
                          </select>

                          <select
                            aria-label="Prefill from business"
                            value={adLinkedType === 'business' ? adLinkedId : ''}
                            onChange={(e) => handleLinkPreset('business', e.target.value)}
                            className="min-h-[38px] px-2.5 py-1.5 rounded-lg border border-[#D6D3C4] bg-white text-xs text-[#08141E]"
                          >
                            <option value="">Pick a Business...</option>
                            {businesses.map((b) => (
                              <option key={b.id} value={b.id}>
                                {b.name} ({b.category})
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <form onSubmit={(e) => void handleSaveAd(e)} className="space-y-4">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div className="space-y-1">
                            <label
                              htmlFor="ad-placement"
                              className="block text-xs font-bold uppercase tracking-wider text-[#26323F]"
                            >
                              Placement Slot *
                            </label>
                            <select
                              id="ad-placement"
                              value={adPlacement}
                              onChange={(e) => setAdPlacement(e.target.value as AdPlacement)}
                              className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-[#D6D3C4] bg-[#FAF9F5] text-sm text-[#08141E]"
                            >
                              {AD_PLACEMENTS.map((p) => (
                                <option key={p} value={p}>
                                  {PLACEMENT_META[p].label}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="space-y-1">
                            <label
                              htmlFor="ad-status"
                              className="block text-xs font-bold uppercase tracking-wider text-[#26323F]"
                            >
                              Status
                            </label>
                            <select
                              id="ad-status"
                              value={adStatus}
                              onChange={(e) => setAdStatus(e.target.value as AdStatus)}
                              className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-[#D6D3C4] bg-[#FAF9F5] text-sm text-[#08141E]"
                            >
                              <option value="active">Active (Live)</option>
                              <option value="paused">Paused (Hidden)</option>
                            </select>
                          </div>
                        </div>

                        <div className="space-y-1">
                          <label
                            htmlFor="ad-title"
                            className="block text-xs font-bold uppercase tracking-wider text-[#26323F]"
                          >
                            Ad Title *
                          </label>
                          <input
                            id="ad-title"
                            type="text"
                            required
                            maxLength={VALIDATION_LIMITS.AD_TITLE_MAX}
                            value={adTitle}
                            onChange={(e) => setAdTitle(e.target.value)}
                            placeholder="e.g. Sony WH-1000XM5 or Apex Plumbing"
                            className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-[#D6D3C4] bg-[#FAF9F5] text-sm text-[#08141E]"
                          />
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div className="space-y-1">
                            <label
                              htmlFor="ad-eyebrow"
                              className="block text-xs font-bold uppercase tracking-wider text-[#26323F]"
                            >
                              Top Eyebrow
                            </label>
                            <input
                              id="ad-eyebrow"
                              type="text"
                              maxLength={VALIDATION_LIMITS.AD_EYEBROW_MAX}
                              value={adEyebrow}
                              onChange={(e) => setAdEyebrow(e.target.value)}
                              placeholder="Sponsored"
                              className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-[#D6D3C4] bg-[#FAF9F5] text-sm text-[#08141E]"
                            />
                          </div>
                          <div className="space-y-1">
                            <label
                              htmlFor="ad-badge"
                              className="block text-xs font-bold uppercase tracking-wider text-[#26323F]"
                            >
                              Category / Label
                            </label>
                            <input
                              id="ad-badge"
                              type="text"
                              maxLength={VALIDATION_LIMITS.AD_BADGE_MAX}
                              value={adBadgeText}
                              onChange={(e) => setAdBadgeText(e.target.value)}
                              placeholder="Product / Local Sponsor"
                              className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-[#D6D3C4] bg-[#FAF9F5] text-sm text-[#08141E]"
                            />
                          </div>
                        </div>

                        <div className="space-y-1">
                          <label
                            htmlFor="ad-image-url"
                            className="block text-xs font-bold uppercase tracking-wider text-[#26323F]"
                          >
                            Product / Banner Image URL
                          </label>
                          <input
                            id="ad-image-url"
                            type="url"
                            maxLength={VALIDATION_LIMITS.MEDIA_URL_MAX}
                            value={adImageUrl}
                            onChange={(e) => setAdImageUrl(e.target.value)}
                            placeholder="https://example.com/product-image.jpg"
                            className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-[#D6D3C4] bg-[#FAF9F5] text-sm text-[#08141E]"
                          />
                          {safePreviewImg && (
                            <div className="mt-2 h-28 rounded-lg overflow-hidden border border-[#E2E0D4] bg-[#08141E]">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={safePreviewImg}
                                alt="Ad creative preview"
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                            </div>
                          )}
                        </div>

                        <div className="space-y-1">
                          <label
                            htmlFor="ad-target-url"
                            className="block text-xs font-bold uppercase tracking-wider text-[#26323F]"
                          >
                            Destination Link (https://... or /items/...) *
                          </label>
                          <input
                            id="ad-target-url"
                            type="text"
                            required
                            maxLength={VALIDATION_LIMITS.MEDIA_URL_MAX}
                            value={adTargetUrl}
                            onChange={(e) => setAdTargetUrl(e.target.value)}
                            placeholder="/items/my-product or https://partner.com"
                            className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-[#D6D3C4] bg-[#FAF9F5] text-sm text-[#08141E]"
                          />
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div className="space-y-1">
                            <label
                              htmlFor="ad-cta"
                              className="block text-xs font-bold uppercase tracking-wider text-[#26323F]"
                            >
                              CTA Button Label
                            </label>
                            <input
                              id="ad-cta"
                              type="text"
                              maxLength={VALIDATION_LIMITS.AD_CTA_MAX}
                              value={adCtaLabel}
                              onChange={(e) => setAdCtaLabel(e.target.value)}
                              placeholder="Open & Rate"
                              className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-[#D6D3C4] bg-[#FAF9F5] text-sm text-[#08141E]"
                            />
                          </div>
                          <div className="space-y-1">
                            <label
                              htmlFor="ad-priority"
                              className="block text-xs font-bold uppercase tracking-wider text-[#26323F]"
                            >
                              Priority (1–100)
                            </label>
                            <input
                              id="ad-priority"
                              type="number"
                              min={1}
                              max={100}
                              value={adPriority}
                              onChange={(e) => setAdPriority(Number(e.target.value) || 50)}
                              className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-[#D6D3C4] bg-[#FAF9F5] text-sm text-[#08141E]"
                            />
                          </div>
                        </div>

                        <div className="space-y-1">
                          <label
                            htmlFor="ad-desc"
                            className="block text-xs font-bold uppercase tracking-wider text-[#26323F]"
                          >
                            Short Ad Copy
                          </label>
                          <textarea
                            id="ad-desc"
                            rows={3}
                            maxLength={VALIDATION_LIMITS.AD_DESCRIPTION_MAX}
                            value={adDescription}
                            onChange={(e) => setAdDescription(e.target.value)}
                            placeholder="Concise description shown inside the sponsored card..."
                            className="w-full px-3 py-2 rounded-lg border border-[#D6D3C4] bg-[#FAF9F5] text-sm text-[#08141E]"
                          />
                        </div>

                        {adError && (
                          <div role="alert" className="text-xs font-semibold text-[#E63928]">
                            {adError}
                          </div>
                        )}
                        {adNotice && (
                          <div role="status" className="text-xs font-semibold text-[#148F55]">
                            {adNotice}
                          </div>
                        )}

                        <button
                          type="submit"
                          disabled={adBusy}
                          className="w-full inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-lg bg-[#EDE722] text-[#08141E] text-xs font-extrabold uppercase tracking-wider hover:bg-[#F5F049] transition-colors disabled:opacity-60"
                        >
                          <Plus className="w-4 h-4" />
                          <span>
                            {adBusy
                              ? 'Saving...'
                              : editingAdId
                              ? 'Save Ad Campaign'
                              : 'Publish Sponsored Ad'}
                          </span>
                        </button>
                      </form>
                    </div>

                    {/* Active & Paused Campaigns List */}
                    <div className="lg:col-span-7 space-y-5">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {AD_PLACEMENTS.map((slot) => {
                          const count = allSiteAds.filter(
                            (a) => a.placement === slot && a.status === 'active'
                          ).length;
                          return (
                            <div
                              key={slot}
                              className="bg-white rounded-xl border border-[#E2E0D4] p-4 space-y-1"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-extrabold uppercase tracking-wider text-[#08141E]">
                                  {PLACEMENT_META[slot].label}
                                </span>
                                <span
                                  className={`px-2 py-0.5 rounded text-[10px] font-extrabold uppercase ${
                                    count > 0
                                      ? 'bg-[#16B59C]/20 text-[#0B5A34]'
                                      : 'bg-[#F4F3EC] text-[#5A606B]'
                                  }`}
                                >
                                  {count} Active
                                </span>
                              </div>
                              <p className="text-[11px] text-[#5A606B]">
                                {PLACEMENT_META[slot].description}
                              </p>
                            </div>
                          );
                        })}
                      </div>

                      {allSiteAds.length === 0 ? (
                        <div className="bg-white rounded-2xl border border-[#E2E0D4] p-8 text-center space-y-2">
                          <Megaphone className="w-8 h-8 mx-auto text-[#0E948C]" />
                          <h3 className="font-display text-2xl font-extrabold italic uppercase text-[#08141E]">
                            No Custom Site Ads Yet
                          </h3>
                          <p className="text-xs text-[#5A606B] max-w-md mx-auto">
                            Create a campaign on the left to place custom sponsored ads in the Hero Spotlight, Map Finder Slots, or Directory Banner — or toggle existing Items &amp; Businesses in the next tab.
                          </p>
                        </div>
                      ) : (
                        <div className="space-y-3">
                          {allSiteAds.map((ad) => {
                            const thumb = sanitizeExternalUrl(ad.imageUrl);
                            const dest = sanitizeAdDestinationUrl(ad.targetUrl);
                            return (
                              <div
                                key={ad.id}
                                className="bg-white rounded-xl border border-[#E2E0D4] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                              >
                                <div className="flex items-start gap-3.5 min-w-0">
                                  <div className="w-16 h-16 rounded-lg overflow-hidden border border-[#E2E0D4] bg-[#08141E] shrink-0 flex items-center justify-center">
                                    {thumb ? (
                                      // eslint-disable-next-line @next/next/no-img-element
                                      <img
                                        src={thumb}
                                        alt={ad.title}
                                        referrerPolicy="no-referrer"
                                        className="w-full h-full object-cover"
                                      />
                                    ) : (
                                      <ImageIcon className="w-5 h-5 text-slate-400" />
                                    )}
                                  </div>
                                  <div className="min-w-0 space-y-1">
                                    <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider">
                                      <span className="px-1.5 py-0.5 rounded bg-[#EDE722] text-[#08141E]">
                                        {ad.eyebrow}
                                      </span>
                                      <span className="px-1.5 py-0.5 rounded bg-[#08141E] text-white">
                                        {PLACEMENT_META[ad.placement].short}
                                      </span>
                                      <span
                                        className={`px-1.5 py-0.5 rounded ${
                                          ad.status === 'active'
                                            ? 'bg-[#148F55]/15 text-[#0B5A34]'
                                            : 'bg-slate-200 text-slate-700'
                                        }`}
                                      >
                                        {ad.status} · P{ad.priority}
                                      </span>
                                    </div>
                                    <div className="font-display text-xl font-extrabold italic uppercase text-[#08141E] truncate">
                                      {ad.title}
                                    </div>
                                    <div className="text-xs text-[#5A606B] truncate">
                                      {dest.url || ad.targetUrl}
                                    </div>
                                  </div>
                                </div>

                                <div className="flex items-center gap-2 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void setSiteAdStatus({
                                        adId: ad.id,
                                        status: ad.status === 'active' ? 'paused' : 'active',
                                      })
                                    }
                                    className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-[#E2E0D4] text-xs font-bold text-[#08141E] hover:border-[#08141E]"
                                  >
                                    {ad.status === 'active' ? (
                                      <>
                                        <Pause className="w-3.5 h-3.5" />
                                        <span>Pause</span>
                                      </>
                                    ) : (
                                      <>
                                        <Play className="w-3.5 h-3.5" />
                                        <span>Activate</span>
                                      </>
                                    )}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => loadAdIntoForm(ad)}
                                    className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-[#E2E0D4] text-xs font-bold text-[#08141E] hover:border-[#08141E]"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                    <span>Edit</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void deleteSiteAd(ad.id)}
                                    aria-label="Delete ad"
                                    className="p-2 rounded-lg border border-[#E2E0D4] text-[#E63928] hover:border-[#E63928]"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* TAB 1B: ADMIN-ONLY CATEGORIES & SUB-CATEGORIES MANAGER */}
                {activeTab === 'categories' && (
                  <div className="space-y-6">
                    <div className="bg-[#08141E] text-white rounded-2xl border border-white/15 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="space-y-1">
                        <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#EDE722]">
                          Admin-Only Catalog Control
                        </div>
                        <h2 className="font-display text-2xl sm:text-3xl font-extrabold italic uppercase">
                          Manage Categories, Sub-Categories, Brands &amp; Businesses
                        </h2>
                        <p className="text-xs text-slate-300 max-w-2xl">
                          Only you (Admin) can add, edit, or remove item categories, sub-categories, brands, and local business categories. Normal users select from this catalog across the site.
                        </p>
                      </div>

                      {!confirmResetCatalog ? (
                        <button
                          type="button"
                          onClick={() => setConfirmResetCatalog(true)}
                          className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-2 rounded-lg border border-white/25 text-xs font-bold text-slate-200 hover:border-[#EDE722] hover:text-[#EDE722] whitespace-nowrap shrink-0"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Reset Defaults</span>
                        </button>
                      ) : (
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={catalogBusy}
                            onClick={() => void handleResetDefaultCatalog()}
                            className="min-h-[36px] px-3 py-1.5 rounded-lg bg-[#EDE722] text-[#08141E] text-xs font-extrabold uppercase"
                          >
                            {catalogBusy ? 'Resetting...' : 'Confirm Reset'}
                          </button>
                          <button
                            type="button"
                            disabled={catalogBusy}
                            onClick={() => setConfirmResetCatalog(false)}
                            className="min-h-[36px] px-3 py-1.5 rounded-lg border border-white/25 text-xs font-bold text-white"
                          >
                            Cancel
                          </button>
                        </div>
                      )}
                    </div>

                    {catalogError && (
                      <div
                        role="alert"
                        className="rounded-xl bg-[#E63928]/10 border border-[#E63928]/40 px-4 py-3 text-xs font-semibold text-[#9E1C10]"
                      >
                        {catalogError}
                      </div>
                    )}
                    {catalogNotice && (
                      <div
                        role="status"
                        className="rounded-xl bg-[#148F55]/10 border border-[#148F55]/40 px-4 py-3 text-xs font-semibold text-[#0B5A34]"
                      >
                        {catalogNotice}
                      </div>
                    )}

                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                      {/* Left: Categories CRUD */}
                      <div className="lg:col-span-5 bg-white rounded-2xl border-2 border-[#08141E] p-5 space-y-5">
                        <div>
                          <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#0E948C]">
                            Top-Level Categories ({categories.length}/40)
                          </div>
                          <h3 className="font-display text-2xl font-extrabold italic uppercase text-[#08141E]">
                            Add or Select Category
                          </h3>
                        </div>

                        <form
                          onSubmit={(e) => void handleAddCategory(e)}
                          className="flex items-stretch gap-2"
                        >
                          <input
                            type="text"
                            maxLength={VALIDATION_LIMITS.CATEGORY_MAX}
                            value={newCategoryName}
                            onChange={(e) => setNewCategoryName(e.target.value)}
                            placeholder="e.g. Vehicles, Courses, Gadgets..."
                            className="flex-1 min-h-[42px] px-3 py-2 rounded-lg border border-[#D6D3C4] bg-[#FAF9F5] text-sm text-[#08141E] focus:outline-none focus:border-[#08141E]"
                          />
                          <button
                            type="submit"
                            disabled={catalogBusy}
                            className="inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 rounded-lg bg-[#EDE722] text-[#08141E] text-xs font-extrabold uppercase tracking-wider hover:bg-[#F5F049] whitespace-nowrap disabled:opacity-60"
                          >
                            <Plus className="w-4 h-4" />
                            <span>Add</span>
                          </button>
                        </form>

                        <div className="space-y-2 max-h-[480px] overflow-y-auto pr-1">
                          {categories.map((cat) => {
                            const theme = getCategoryTheme(cat);
                            const isSelected = activeCatalogCategory === cat;
                            const isBuiltIn = (ITEM_CATEGORIES as readonly string[]).includes(cat);
                            const subCount = (subCategoriesMap[cat] || []).length;
                            const itemCount = items.filter((it) => it.category === cat).length;

                            return (
                              <div
                                key={cat}
                                className={`rounded-xl border p-3 flex items-center justify-between gap-2 transition-colors ${
                                  isSelected
                                    ? 'border-[#08141E] bg-[#FAF9F5] ring-1 ring-[#08141E]'
                                    : 'border-[#E2E0D4] bg-white hover:border-[#08141E]'
                                }`}
                              >
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedCatalogCat(cat);
                                    setCatalogSubFilter('');
                                  }}
                                  className="flex items-center gap-3 min-w-0 flex-1 text-left"
                                >
                                  <span
                                    className={`w-9 h-9 rounded-lg bg-gradient-to-br ${theme.gradient} text-white flex items-center justify-center shrink-0`}
                                  >
                                    <CategoryIcon category={cat} className="w-4 h-4" />
                                  </span>
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5">
                                      <span className="font-bold text-sm text-[#08141E] truncate">
                                        {cat}
                                      </span>
                                      <span className="px-1.5 py-0.5 rounded bg-[#F4F3EC] text-[9px] font-extrabold uppercase text-[#5A606B]">
                                        {isBuiltIn ? 'Core' : 'Custom'}
                                      </span>
                                    </div>
                                    <div className="text-[11px] text-[#5A606B] tabular-nums">
                                      {subCount} sub-categories · {itemCount} items
                                    </div>
                                  </div>
                                </button>

                                {categories.length > 1 && (
                                  <button
                                    type="button"
                                    disabled={catalogBusy}
                                    onClick={() => void handleRemoveCategory(cat)}
                                    aria-label={`Remove category ${cat}`}
                                    title={`Remove ${cat}`}
                                    className="p-2 rounded-lg border border-[#E2E0D4] text-[#E63928] hover:border-[#E63928] shrink-0 disabled:opacity-50"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* Right: Sub-Categories CRUD for Selected Category */}
                      <div className="lg:col-span-7 bg-white rounded-2xl border border-[#E2E0D4] p-5 sm:p-6 space-y-5">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#0E948C]">
                              Sub-Categories for {activeCatalogCategory} ({activeCatalogSubs.length}/{MAX_SUBCATEGORIES_PER_CATEGORY})
                            </div>
                            <h3 className="font-display text-2xl font-extrabold italic uppercase text-[#08141E]">
                              {activeCatalogCategory} Sub-Categories
                            </h3>
                          </div>
                          <span
                            className={`px-3 py-1 rounded-lg bg-gradient-to-r ${getCategoryTheme(activeCatalogCategory).gradient} text-white text-xs font-extrabold uppercase tracking-wider`}
                          >
                            {activeCatalogCategory}
                          </span>
                        </div>

                        <form
                          onSubmit={(e) => void handleAddSubCategory(e)}
                          className="flex items-stretch gap-2"
                        >
                          <input
                            type="text"
                            maxLength={VALIDATION_LIMITS.SUBCATEGORY_MAX}
                            value={newSubCategoryName}
                            onChange={(e) => setNewSubCategoryName(e.target.value)}
                            placeholder={
                              activeCatalogCategory === 'Person'
                                ? 'Add person role (e.g. Astronaut, Robotics Engineer)...'
                                : `Add sub-category under ${activeCatalogCategory} (e.g. Smart TV, Smartwatch)...`
                            }
                            className="flex-1 min-h-[42px] px-3 py-2 rounded-lg border border-[#D6D3C4] bg-[#FAF9F5] text-sm text-[#08141E] focus:outline-none focus:border-[#08141E]"
                          />
                          <button
                            type="submit"
                            disabled={catalogBusy}
                            className="inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 rounded-lg bg-[#08141E] text-[#EDE722] text-xs font-extrabold uppercase tracking-wider hover:bg-[#13293D] whitespace-nowrap disabled:opacity-60"
                          >
                            <Plus className="w-4 h-4" />
                            <span>Add Sub-Category</span>
                          </button>
                        </form>

                        {activeCatalogSubs.length > 16 && (
                          <div className="flex items-center gap-2 rounded-lg border border-[#E2E0D4] bg-[#FAF9F5] px-3 py-1.5">
                            <Search className="w-4 h-4 text-[#5A606B] shrink-0" aria-hidden="true" />
                            <input
                              type="search"
                              value={catalogSubFilter}
                              onChange={(e) => setCatalogSubFilter(e.target.value)}
                              placeholder={`Search ${activeCatalogSubs.length} ${activeCatalogCategory} sub-categories...`}
                              className="w-full min-h-[32px] bg-transparent text-xs text-[#08141E] placeholder:text-[#787F8B] focus:outline-none"
                            />
                            {catalogSubFilter && (
                              <button
                                type="button"
                                onClick={() => setCatalogSubFilter('')}
                                aria-label="Clear sub-category filter"
                                className="text-[#5A606B] hover:text-[#08141E]"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        )}

                        {activeCatalogSubs.length === 0 ? (
                          <div className="rounded-xl bg-[#FAF9F5] border border-dashed border-[#D6D3C4] p-6 text-center text-xs text-[#5A606B]">
                            No sub-categories yet under <strong>{activeCatalogCategory}</strong>. Add one above so users can filter and tag items accurately.
                          </div>
                        ) : activeCatalogCategory === 'Person' ? (
                          <div className="space-y-4 max-h-[460px] overflow-y-auto pr-1">
                            {getPersonSubCategoryGroups(activeCatalogSubs)
                              .map((grp) => {
                                const q = catalogSubFilter.trim().toLowerCase();
                                const visibleItems = q
                                  ? grp.items.filter(
                                      (s) =>
                                        s.toLowerCase().includes(q) ||
                                        grp.label.toLowerCase().includes(q)
                                    )
                                  : grp.items;
                                return { label: grp.label, items: visibleItems };
                              })
                              .filter((grp) => grp.items.length > 0)
                              .map((grp, grpIdx) => (
                                <div key={grp.label} className="space-y-2">
                                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#0E948C] border-b border-[#F0EFE7] pb-1">
                                    {grpIdx + 1}. {grp.label} ({grp.items.length})
                                  </div>
                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                    {grp.items.map((sub) => {
                                      const subItemCount = items.filter(
                                        (it) =>
                                          it.category === activeCatalogCategory &&
                                          it.subCategory === sub
                                      ).length;
                                      return (
                                        <div
                                          key={`${grp.label}-${sub}`}
                                          className="rounded-xl border border-[#E2E0D4] bg-[#FAF9F5] px-3.5 py-2 flex items-center justify-between gap-2"
                                        >
                                          <div className="min-w-0">
                                            <div className="text-xs font-extrabold text-[#08141E] truncate">
                                              {sub}
                                            </div>
                                            <div className="text-[10px] text-[#5A606B] tabular-nums">
                                              {subItemCount} {subItemCount === 1 ? 'item' : 'items'}
                                            </div>
                                          </div>
                                          <button
                                            type="button"
                                            disabled={catalogBusy}
                                            onClick={() => void handleRemoveSubCategory(sub)}
                                            aria-label={`Remove sub-category ${sub}`}
                                            className="p-1.5 rounded-md border border-[#E2E0D4] bg-white text-[#E63928] hover:border-[#E63928] shrink-0 disabled:opacity-50"
                                          >
                                            <X className="w-3.5 h-3.5" />
                                          </button>
                                        </div>
                                      );
                                    })}
                                  </div>
                                </div>
                              ))}
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[460px] overflow-y-auto pr-1">
                            {activeCatalogSubs
                              .filter((sub) => {
                                const q = catalogSubFilter.trim().toLowerCase();
                                return !q || sub.toLowerCase().includes(q);
                              })
                              .map((sub) => {
                                const subItemCount = items.filter(
                                  (it) =>
                                    it.category === activeCatalogCategory &&
                                    it.subCategory === sub
                                ).length;
                                return (
                                  <div
                                    key={sub}
                                    className="rounded-xl border border-[#E2E0D4] bg-[#FAF9F5] px-3.5 py-2.5 flex items-center justify-between gap-2"
                                  >
                                    <div className="min-w-0">
                                      <div className="text-xs font-extrabold text-[#08141E] truncate">
                                        {sub}
                                      </div>
                                      <div className="text-[10px] text-[#5A606B] tabular-nums">
                                        {subItemCount} {subItemCount === 1 ? 'item' : 'items'}
                                      </div>
                                    </div>
                                    <button
                                      type="button"
                                      disabled={catalogBusy}
                                      onClick={() => void handleRemoveSubCategory(sub)}
                                      aria-label={`Remove sub-category ${sub}`}
                                      className="p-1.5 rounded-md border border-[#E2E0D4] bg-white text-[#E63928] hover:border-[#E63928] shrink-0 disabled:opacity-50"
                                    >
                                      <X className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                );
                              })}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Admin-Only Brands Manager Card */}
                    <div className="bg-white rounded-2xl border-2 border-[#08141E] p-5 sm:p-6 space-y-5">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                          <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#0E948C]">
                            Admin-Only Brands Directory ({brands.length}/80)
                          </div>
                          <h3 className="font-display text-2xl font-extrabold italic uppercase text-[#08141E]">
                            Manage Product &amp; Item Brands
                          </h3>
                          <p className="text-xs text-[#5A606B] mt-0.5">
                            Add or remove brands (e.g. Apple, Samsung, Sony, Logitech, Ninja). Visitors can filter the homepage directory and review all products by brand.
                          </p>
                        </div>
                      </div>

                      <form
                        onSubmit={(e) => void handleAddBrand(e)}
                        className="flex flex-col sm:flex-row items-stretch gap-2 max-w-xl"
                      >
                        <input
                          type="text"
                          maxLength={VALIDATION_LIMITS.BRAND_MAX}
                          value={newBrandName}
                          onChange={(e) => setNewBrandName(e.target.value)}
                          placeholder="Add brand name (e.g. Anker, Razer, Bose, Panasonic)..."
                          className="flex-1 min-h-[42px] px-3 py-2 rounded-lg border border-[#D6D3C4] bg-[#FAF9F5] text-sm text-[#08141E] focus:outline-none focus:border-[#08141E]"
                        />
                        <button
                          type="submit"
                          disabled={catalogBusy}
                          className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-4 py-2 rounded-lg bg-[#EDE722] text-[#08141E] text-xs font-extrabold uppercase tracking-wider hover:bg-[#F5F049] whitespace-nowrap disabled:opacity-60"
                        >
                          <Plus className="w-4 h-4" />
                          <span>Add Brand</span>
                        </button>
                      </form>

                      {brands.length === 0 ? (
                        <div className="rounded-xl bg-[#FAF9F5] border border-dashed border-[#D6D3C4] p-6 text-center text-xs text-[#5A606B]">
                          No brands configured yet. Add brands above or click Reset Defaults.
                        </div>
                      ) : (
                        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2.5">
                          {brands.map((brandName) => {
                            const brandItemCount = items.filter(
                              (it) => it.brand.toLowerCase() === brandName.toLowerCase()
                            ).length;
                            return (
                              <div
                                key={brandName}
                                className="rounded-xl border border-[#E2E0D4] bg-[#FAF9F5] px-3 py-2.5 flex items-center justify-between gap-2"
                              >
                                <div className="min-w-0 flex items-center gap-2">
                                  <Tag
                                    className="w-3.5 h-3.5 text-[#0E948C] shrink-0"
                                    aria-hidden="true"
                                  />
                                  <div className="min-w-0">
                                    <div className="text-xs font-extrabold text-[#08141E] truncate">
                                      {brandName}
                                    </div>
                                    <div className="text-[10px] text-[#5A606B] tabular-nums">
                                      {brandItemCount} {brandItemCount === 1 ? 'item' : 'items'}
                                    </div>
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  disabled={catalogBusy}
                                  onClick={() => void handleRemoveBrand(brandName)}
                                  aria-label={`Remove brand ${brandName}`}
                                  className="p-1 rounded-md border border-[#E2E0D4] bg-white text-[#E63928] hover:border-[#E63928] shrink-0 disabled:opacity-50"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* Shortcut banner to Business Categories & Services Tab */}
                    <div className="bg-white rounded-2xl border border-[#E2E0D4] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#0E948C]">
                          Local Business Trades &amp; Services
                        </div>
                        <div className="text-sm font-bold text-[#08141E]">
                          Looking to manage business categories and services (e.g. Plumbing → Gas, Heating, Boiler Repair)?
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveTab('business-services')}
                        className="inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-lg bg-[#08141E] text-[#EDE722] text-xs font-extrabold uppercase tracking-wider hover:bg-[#13293D] whitespace-nowrap shrink-0"
                      >
                        <Wrench className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Open Business &amp; Services</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* TAB 1B2: ADMIN-ONLY BUSINESS CATEGORIES & SERVICES MANAGER */}
                {activeTab === 'business-services' && (
                  <div className="space-y-6">
                    <div className="bg-[#08141E] text-white rounded-2xl border border-white/15 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="space-y-1">
                        <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#EDE722]">
                          Admin-Only Business Catalog Control
                        </div>
                        <h2 className="font-display text-2xl sm:text-3xl font-extrabold italic uppercase">
                          Manage Business Categories &amp; Category Services
                        </h2>
                        <p className="text-xs text-slate-300 max-w-2xl">
                          Add or select a business category on the left (e.g. Plumber), then add its services on the right (e.g. Gas Line Service, Heating, Boiler Repair). Business owners pick from these services when adding or editing listings.
                        </p>
                      </div>

                      {!confirmResetCatalog ? (
                        <button
                          type="button"
                          onClick={() => setConfirmResetCatalog(true)}
                          className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-2 rounded-lg border border-white/25 text-xs font-bold text-slate-200 hover:border-[#EDE722] hover:text-[#EDE722] whitespace-nowrap shrink-0"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Reset Defaults</span>
                        </button>
                      ) : (
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={catalogBusy}
                            onClick={() => void handleResetDefaultCatalog()}
                            className="min-h-[36px] px-3 py-1.5 rounded-lg bg-[#EDE722] text-[#08141E] text-xs font-extrabold uppercase"
                          >
                            {catalogBusy ? 'Resetting...' : 'Confirm Reset'}
                          </button>
                          <button
                            type="button"
                            disabled={catalogBusy}
                            onClick={() => setConfirmResetCatalog(false)}
                            className="min-h-[36px] px-3 py-1.5 rounded-lg border border-white/25 text-xs font-bold text-white"
                          >
                            Cancel
                          </button>
                        </div>
                      )}
                    </div>

                    {catalogError && (
                      <div
                        role="alert"
                        className="rounded-xl bg-[#E63928]/10 border border-[#E63928]/40 px-4 py-3 text-xs font-semibold text-[#9E1C10]"
                      >
                        {catalogError}
                      </div>
                    )}
                    {catalogNotice && (
                      <div
                        role="status"
                        className="rounded-xl bg-[#148F55]/10 border border-[#148F55]/40 px-4 py-3 text-xs font-semibold text-[#0B5A34]"
                      >
                        {catalogNotice}
                      </div>
                    )}

                    {/* Admin-Only Business Categories & Services Manager Grid */}
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                      {/* Left: Business Categories */}
                      <div className="lg:col-span-5 bg-white rounded-2xl border-2 border-[#08141E] p-5 space-y-4">
                        <div>
                          <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#0E948C]">
                            Business Categories ({businessCategories.length}/40)
                          </div>
                          <h3 className="font-display text-2xl font-extrabold italic uppercase text-[#08141E]">
                            Manage Business Categories
                          </h3>
                          <p className="text-xs text-[#5A606B] mt-0.5">
                            Add or select a business trade to manage its offered services on the right.
                          </p>
                        </div>

                        <form
                          onSubmit={(e) => void handleAddBusinessCategory(e)}
                          className="flex items-stretch gap-2"
                        >
                          <input
                            type="text"
                            maxLength={VALIDATION_LIMITS.CATEGORY_MAX}
                            value={newBusinessCategoryName}
                            onChange={(e) => setNewBusinessCategoryName(e.target.value)}
                            placeholder="Add business category (e.g. Bakery, Gym)..."
                            className="flex-1 min-w-0 min-h-[40px] px-3 py-2 rounded-lg border border-[#D6D3C4] bg-[#FAF9F5] text-sm text-[#08141E] focus:outline-none focus:border-[#08141E]"
                          />
                          <button
                            type="submit"
                            disabled={catalogBusy}
                            className="inline-flex items-center justify-center gap-1 min-h-[40px] px-3.5 py-2 rounded-lg bg-[#EDE722] text-[#08141E] text-xs font-extrabold uppercase tracking-wider hover:bg-[#F5F049] whitespace-nowrap disabled:opacity-60"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Add</span>
                          </button>
                        </form>

                        <div className="space-y-2 max-h-[480px] overflow-y-auto pr-1">
                          {businessCategories.map((bizCat) => {
                            const theme = getBusinessCategoryTheme(bizCat);
                            const isSelected = bizCat === activeCatalogBizCat;
                            const isBuiltIn = (
                              BUSINESS_CATEGORIES as readonly string[]
                            ).includes(bizCat);
                            const serviceCount = (businessServicesMap[bizCat] || []).length;
                            const bizCount = businesses.filter(
                              (b) => b.category === bizCat
                            ).length;
                            return (
                              <div
                                key={bizCat}
                                className={`flex items-center justify-between gap-2 rounded-xl border p-2.5 transition-colors ${
                                  isSelected
                                    ? 'bg-[#08141E] text-white border-[#08141E]'
                                    : 'bg-[#FAF9F5] text-[#08141E] border-[#E2E0D4] hover:border-[#08141E]'
                                }`}
                              >
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedCatalogBizCat(bizCat);
                                    setCatalogBizServiceFilter('');
                                  }}
                                  className="flex-1 min-w-0 flex items-center gap-2.5 text-left"
                                >
                                  <span
                                    className={`w-8 h-8 rounded-lg bg-gradient-to-br ${theme.gradient} text-white flex items-center justify-center shrink-0`}
                                  >
                                    <BusinessCategoryIcon
                                      category={bizCat}
                                      className="w-4 h-4"
                                    />
                                  </span>
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5">
                                      <span className="text-sm font-extrabold truncate">
                                        {bizCat}
                                      </span>
                                      <span
                                        className={`px-1.5 py-0.5 rounded text-[9px] font-extrabold uppercase shrink-0 ${
                                          isSelected
                                            ? 'bg-white/15 text-[#EDE722]'
                                            : 'bg-white border border-[#E2E0D4] text-[#5A606B]'
                                        }`}
                                      >
                                        {isBuiltIn ? 'Core' : 'Custom'}
                                      </span>
                                    </div>
                                    <div
                                      className={`text-[11px] tabular-nums ${
                                        isSelected ? 'text-slate-300' : 'text-[#5A606B]'
                                      }`}
                                    >
                                      {serviceCount} {serviceCount === 1 ? 'service' : 'services'} ·{' '}
                                      {bizCount} {bizCount === 1 ? 'business' : 'businesses'}
                                    </div>
                                  </div>
                                </button>

                                {businessCategories.length > 1 && (
                                  <button
                                    type="button"
                                    disabled={catalogBusy}
                                    onClick={() => void handleRemoveBusinessCategory(bizCat)}
                                    aria-label={`Remove business category ${bizCat}`}
                                    className={`p-1.5 rounded-md border shrink-0 transition-colors ${
                                      isSelected
                                        ? 'border-white/20 text-slate-300 hover:text-white hover:border-[#E63928]'
                                        : 'border-[#E2E0D4] bg-white text-[#E63928] hover:border-[#E63928]'
                                    } disabled:opacity-50`}
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* Right: Category Services for Selected Business Category */}
                      <div className="lg:col-span-7 bg-white rounded-2xl border-2 border-[#08141E] p-5 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#0E948C]">
                              Category Services ({activeCatalogBizServices.length}/
                              {MAX_SERVICES_PER_BUSINESS_CATEGORY})
                            </div>
                            <h3 className="font-display text-2xl font-extrabold italic uppercase text-[#08141E] flex items-center gap-2">
                              <Wrench className="w-5 h-5 text-[#0E948C]" aria-hidden="true" />
                              <span>Services for {activeCatalogBizCat}</span>
                            </h3>
                            <p className="text-xs text-[#5A606B] mt-0.5">
                              Business owners listing under <strong>{activeCatalogBizCat}</strong> can pick these services (e.g. Gas Line Service, Heating, Boiler Repair) to display on their cards.
                            </p>
                          </div>
                        </div>

                        <form
                          onSubmit={(e) => void handleAddBusinessService(e)}
                          className="flex flex-col sm:flex-row items-stretch gap-2"
                        >
                          <input
                            type="text"
                            maxLength={VALIDATION_LIMITS.BUSINESS_SERVICE_MAX}
                            value={newBizServiceName}
                            onChange={(e) => setNewBizServiceName(e.target.value)}
                            placeholder={`Add service under ${activeCatalogBizCat} (e.g. Gas, Heating, Boiler Repair)...`}
                            className="flex-1 min-h-[42px] px-3 py-2 rounded-lg border border-[#D6D3C4] bg-[#FAF9F5] text-sm text-[#08141E] focus:outline-none focus:border-[#08141E]"
                          />
                          <button
                            type="submit"
                            disabled={catalogBusy}
                            className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-4 py-2 rounded-lg bg-[#08141E] text-[#EDE722] text-xs font-extrabold uppercase tracking-wider hover:bg-[#13293D] whitespace-nowrap disabled:opacity-60"
                          >
                            <Plus className="w-4 h-4" />
                            <span>Add Service</span>
                          </button>
                        </form>

                        {activeCatalogBizServices.length > 10 && (
                          <div className="relative">
                            <Search
                              className="w-3.5 h-3.5 text-[#5A606B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                              aria-hidden="true"
                            />
                            <input
                              type="text"
                              value={catalogBizServiceFilter}
                              onChange={(e) => setCatalogBizServiceFilter(e.target.value)}
                              placeholder={`Filter ${activeCatalogBizServices.length} services...`}
                              className="w-full min-h-[38px] pl-8 pr-8 py-1.5 rounded-lg border border-[#D6D3C4] bg-[#FAF9F5] text-xs text-[#08141E] focus:outline-none focus:border-[#08141E]"
                            />
                            {catalogBizServiceFilter && (
                              <button
                                type="button"
                                onClick={() => setCatalogBizServiceFilter('')}
                                aria-label="Clear service filter"
                                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#5A606B] hover:text-[#08141E]"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        )}

                        {activeCatalogBizServices.length === 0 ? (
                          <div className="rounded-xl bg-[#FAF9F5] border border-dashed border-[#D6D3C4] p-6 text-center text-xs text-[#5A606B]">
                            No services yet for <strong>{activeCatalogBizCat}</strong>. Add one above so businesses in this trade can select it.
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[440px] overflow-y-auto pr-1">
                            {activeCatalogBizServices
                              .filter((srv) => {
                                const q = catalogBizServiceFilter.trim().toLowerCase();
                                return !q || srv.toLowerCase().includes(q);
                              })
                              .map((srv) => {
                                const srvBizCount = businesses.filter(
                                  (b) =>
                                    b.category === activeCatalogBizCat &&
                                    b.services.some(
                                      (s) => s.toLowerCase() === srv.toLowerCase()
                                    )
                                ).length;
                                return (
                                  <div
                                    key={srv}
                                    className="rounded-xl border border-[#E2E0D4] bg-[#FAF9F5] px-3.5 py-2.5 flex items-center justify-between gap-2"
                                  >
                                    <div className="min-w-0">
                                      <div className="text-xs font-extrabold text-[#08141E] truncate">
                                        {srv}
                                      </div>
                                      <div className="text-[10px] text-[#5A606B] tabular-nums">
                                        {srvBizCount}{' '}
                                        {srvBizCount === 1 ? 'business' : 'businesses'}
                                      </div>
                                    </div>
                                    <button
                                      type="button"
                                      disabled={catalogBusy}
                                      onClick={() => void handleRemoveBusinessService(srv)}
                                      aria-label={`Remove service ${srv}`}
                                      className="p-1.5 rounded-md border border-[#E2E0D4] bg-white text-[#E63928] hover:border-[#E63928] shrink-0 disabled:opacity-50"
                                    >
                                      <X className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                );
                              })}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* TAB 1C-BIS: ADMIN-ONLY GOOGLE MAPS SCRAPER */}
                {activeTab === 'gmaps-import' && <AdminGmapsScraperPanel />}

                {/* TAB 1C: ADMIN-ONLY BULK JSON IMPORT */}
                {activeTab === 'json' && (
                  <AddItemPanel
                    initialMode="json"
                    title="Admin Bulk JSON Import"
                  />
                )}

                {/* TAB 2: ITEMS & BUSINESSES SPONSOR TOGGLES & MODERATION */}
                {activeTab === 'directory' && (
                  <div className="space-y-6">
                    <div className="bg-white rounded-xl border border-[#E2E0D4] p-4 flex items-center gap-3">
                      <Search className="w-4 h-4 text-[#5A606B]" />
                      <input
                        type="search"
                        value={dirSearch}
                        onChange={(e) => setDirSearch(e.target.value)}
                        placeholder="Filter items or businesses by name, category, or city..."
                        className="flex-1 text-sm text-[#08141E] focus:outline-none"
                      />
                    </div>

                    {dirModError && (
                      <div
                        role="alert"
                        className="rounded-xl bg-[#E63928]/10 border border-[#E63928]/40 px-4 py-3 text-xs font-semibold text-[#9E1C10]"
                      >
                        {dirModError}
                      </div>
                    )}
                    {dirModNotice && (
                      <div
                        role="status"
                        className="rounded-xl bg-[#148F55]/10 border border-[#148F55]/40 px-4 py-3 text-xs font-semibold text-[#0B5A34]"
                      >
                        {dirModNotice}
                      </div>
                    )}

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
                      {/* Items Hero Sponsorship & Category Moderation */}
                      <div className="bg-white rounded-2xl border border-[#E2E0D4] p-5 space-y-4">
                        <div>
                          <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#0E948C]">
                            Hero Spotlight &amp; Moderation ({sponsoredItemsCount} Sponsored)
                          </div>
                          <h2 className="font-display text-2xl font-extrabold italic uppercase text-[#08141E]">
                            Universal Items
                          </h2>
                        </div>

                        <div className="space-y-2.5 max-h-[540px] overflow-y-auto pr-1">
                          {filteredItemsForAdmin.map((item) => {
                            const thumb = sanitizeExternalUrl(item.imageUrl || '');
                            const isEditing = editingItemId === item.id;
                            const isConfirmDelete = confirmDeleteItemId === item.id;
                            const editSubOptions = subCategoriesMap[editItemCat] || [];

                            return (
                              <div
                                key={item.id}
                                className="rounded-xl border border-[#E2E0D4] p-3 space-y-2.5"
                              >
                                <div className="flex items-center justify-between gap-3">
                                  <div className="flex items-center gap-3 min-w-0">
                                    <div className="w-11 h-11 rounded-lg overflow-hidden bg-[#08141E] shrink-0 flex items-center justify-center text-white text-[10px] font-bold">
                                      {thumb ? (
                                        // eslint-disable-next-line @next/next/no-img-element
                                        <img
                                          src={thumb}
                                          alt={item.name}
                                          referrerPolicy="no-referrer"
                                          className="w-full h-full object-cover"
                                        />
                                      ) : (
                                        <span>{getCategoryTheme(item.category).shortCode}</span>
                                      )}
                                    </div>
                                    <div className="min-w-0">
                                      <Link
                                        href={`/items/${item.id}`}
                                        className="font-bold text-sm text-[#08141E] hover:underline truncate block"
                                      >
                                        {item.name}
                                      </Link>
                                      <div className="text-[11px] text-[#5A606B] truncate">
                                        {item.brand ? `${item.brand} · ` : ''}
                                        {item.category === 'Person' && item.country
                                          ? `${item.country} · `
                                          : ''}
                                        {item.category}
                                        {item.subCategory ? ` › ${item.subCategory}` : ''} ·{' '}
                                        {item.reviewCount} reviews
                                      </div>
                                    </div>
                                  </div>

                                  <div className="flex items-center gap-1.5 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        isEditing
                                          ? setEditingItemId(null)
                                          : handleStartEditItemCategory(item)
                                      }
                                      aria-label={`Edit category for ${item.name}`}
                                      title="Edit Category / Sub-Category"
                                      className="p-1.5 rounded-lg border border-[#E2E0D4] text-[#26323F] hover:border-[#08141E]"
                                    >
                                      <Edit3 className="w-3.5 h-3.5" />
                                    </button>
                                    {item.reviewCount === 0 && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setConfirmDeleteItemId(isConfirmDelete ? null : item.id)
                                        }
                                        aria-label={`Delete unreviewed item ${item.name}`}
                                        title="Delete unreviewed item"
                                        className="p-1.5 rounded-lg border border-[#E2E0D4] text-[#E63928] hover:border-[#E63928]"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      disabled={togglingItemId === item.id}
                                      onClick={() =>
                                        void handleToggleItemSponsored(
                                          item.id,
                                          !item.isSponsored
                                        )
                                      }
                                      className={`px-3 py-1.5 rounded-lg text-[11px] font-extrabold uppercase tracking-wider whitespace-nowrap shrink-0 transition-colors ${
                                        item.isSponsored
                                          ? 'bg-[#EDE722] text-[#08141E]'
                                          : 'bg-[#F4F3EC] text-[#26323F] hover:bg-[#08141E] hover:text-white'
                                      }`}
                                    >
                                      {togglingItemId === item.id
                                        ? '...'
                                        : item.isSponsored
                                        ? 'Sponsored ✓'
                                        : 'Feature in Hero'}
                                    </button>
                                  </div>
                                </div>

                                {isEditing && (
                                  <div className="pt-2 border-t border-[#F0EFE7] grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                                    <select
                                      aria-label="Admin item category"
                                      value={editItemCat}
                                      onChange={(e) => {
                                        const nextCat = e.target.value;
                                        setEditItemCat(nextCat);
                                        if (nextCat !== 'Person') {
                                          setEditItemCountry('');
                                        } else {
                                          setEditItemBrand('');
                                        }
                                        if (!(subCategoriesMap[nextCat] || []).includes(editItemSubCat)) {
                                          setEditItemSubCat('');
                                        }
                                      }}
                                      className="sm:col-span-3 min-h-[36px] px-2 py-1 rounded-lg border border-[#D6D3C4] bg-[#FAF9F5] text-xs font-semibold text-[#08141E]"
                                    >
                                      {categories.map((cat) => (
                                        <option key={cat} value={cat}>
                                          {cat}
                                        </option>
                                      ))}
                                    </select>
                                    <select
                                      aria-label="Admin item sub-category"
                                      value={editSubOptions.includes(editItemSubCat) ? editItemSubCat : ''}
                                      onChange={(e) => setEditItemSubCat(e.target.value)}
                                      className="sm:col-span-3 min-h-[36px] px-2 py-1 rounded-lg border border-[#D6D3C4] bg-[#FAF9F5] text-xs font-semibold text-[#08141E]"
                                    >
                                      <option value="">General</option>
                                      {editItemCat === 'Person'
                                        ? getPersonSubCategoryGroups(editSubOptions).map((grp) => (
                                            <optgroup key={grp.label} label={grp.label}>
                                              {grp.items.map((sub) => (
                                                <option key={`${grp.label}-${sub}`} value={sub}>
                                                  {sub}
                                                </option>
                                              ))}
                                            </optgroup>
                                          ))
                                        : editSubOptions.map((sub) => (
                                            <option key={sub} value={sub}>
                                              {sub}
                                            </option>
                                          ))}
                                    </select>
                                    {editItemCat === 'Person' ? (
                                      <select
                                        aria-label="Admin person country"
                                        value={
                                          DEFAULT_COUNTRIES.find(
                                            (c) =>
                                              c.toLowerCase() ===
                                              editItemCountry.trim().toLowerCase()
                                          ) || ''
                                        }
                                        onChange={(e) => setEditItemCountry(e.target.value)}
                                        className="sm:col-span-3 min-h-[36px] px-2 py-1 rounded-lg border border-[#D6D3C4] bg-[#FAF9F5] text-xs font-semibold text-[#08141E]"
                                      >
                                        <option value="">Select Country *</option>
                                        {DEFAULT_COUNTRIES.map((c) => (
                                          <option key={c} value={c}>
                                            {c}
                                          </option>
                                        ))}
                                      </select>
                                    ) : (
                                      <select
                                        aria-label="Admin item brand"
                                        value={brands.includes(editItemBrand) ? editItemBrand : ''}
                                        onChange={(e) => setEditItemBrand(e.target.value)}
                                        className="sm:col-span-3 min-h-[36px] px-2 py-1 rounded-lg border border-[#D6D3C4] bg-[#FAF9F5] text-xs font-semibold text-[#08141E]"
                                      >
                                        <option value="">No Brand</option>
                                        {brands.map((b) => (
                                          <option key={b} value={b}>
                                            {b}
                                          </option>
                                        ))}
                                      </select>
                                    )}
                                    <button
                                      type="button"
                                      disabled={savingItemId === item.id}
                                      onClick={() => void handleSaveItemCategory(item)}
                                      className="sm:col-span-3 min-h-[36px] px-3 py-1 rounded-lg bg-[#08141E] text-[#EDE722] text-[11px] font-extrabold uppercase tracking-wider disabled:opacity-60"
                                    >
                                      {savingItemId === item.id ? 'Saving...' : 'Save'}
                                    </button>
                                  </div>
                                )}

                                {isConfirmDelete && (
                                  <div className="pt-2 border-t border-[#F0EFE7] flex items-center justify-between gap-2 text-xs">
                                    <span className="font-semibold text-[#9E1C10]">
                                      Delete &ldquo;{item.name}&rdquo; permanently?
                                    </span>
                                    <div className="flex items-center gap-1.5">
                                      <button
                                        type="button"
                                        disabled={deletingItemId === item.id}
                                        onClick={() => void handleDeleteUnreviewedItem(item)}
                                        className="px-2.5 py-1 rounded bg-[#E63928] text-white font-extrabold uppercase text-[10px]"
                                      >
                                        {deletingItemId === item.id ? 'Deleting...' : 'Confirm'}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setConfirmDeleteItemId(null)}
                                        className="px-2.5 py-1 rounded border border-[#D6D3C4] font-bold text-[10px] text-[#08141E]"
                                      >
                                        Cancel
                                      </button>
                                    </div>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* Businesses Map Slot Sponsorship */}
                      <div className="bg-white rounded-2xl border border-[#E2E0D4] p-5 space-y-4">
                        <div>
                          <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#1A5CFF]">
                            Map Finder Slots ({promotedBizCount} Promoted)
                          </div>
                          <h2 className="font-display text-2xl font-extrabold italic uppercase text-[#08141E]">
                            Published Businesses
                          </h2>
                        </div>

                        <div className="space-y-2.5 max-h-[540px] overflow-y-auto pr-1">
                          {filteredBizForAdmin.map((biz) => {
                            const thumb = sanitizeExternalUrl(biz.photos[0] || '');
                            const promoted =
                              biz.isPromoted ||
                              biz.listingTier === 'featured' ||
                              biz.listingTier === 'paid';
                            return (
                              <div
                                key={biz.id}
                                className="rounded-xl border border-[#E2E0D4] p-3 flex items-center justify-between gap-3"
                              >
                                <div className="flex items-center gap-3 min-w-0">
                                  <div className="w-11 h-11 rounded-lg overflow-hidden bg-[#08141E] shrink-0 flex items-center justify-center text-white">
                                    {thumb ? (
                                      // eslint-disable-next-line @next/next/no-img-element
                                      <img
                                        src={thumb}
                                        alt={biz.name}
                                        referrerPolicy="no-referrer"
                                        className="w-full h-full object-cover"
                                      />
                                    ) : (
                                      <Building2 className="w-4 h-4 text-[#16B59C]" />
                                    )}
                                  </div>
                                  <div className="min-w-0">
                                    <Link
                                      href={`/businesses/${biz.id}`}
                                      className="font-bold text-sm text-[#08141E] hover:underline truncate block"
                                    >
                                      {biz.name}
                                    </Link>
                                    <div className="text-[11px] text-[#5A606B] truncate">
                                      {biz.category}
                                      {biz.city ? ` · ${biz.city}` : ''}
                                    </div>
                                  </div>
                                </div>

                                <button
                                  type="button"
                                  disabled={togglingBizId === biz.id}
                                  onClick={() =>
                                    void handleToggleBizPromoted(biz.id, !promoted)
                                  }
                                  className={`px-3 py-1.5 rounded-lg text-[11px] font-extrabold uppercase tracking-wider whitespace-nowrap shrink-0 transition-colors ${
                                    promoted
                                      ? 'bg-[#16B59C] text-[#08141E]'
                                      : 'bg-[#F4F3EC] text-[#26323F] hover:bg-[#08141E] hover:text-white'
                                  }`}
                                >
                                  {togglingBizId === biz.id
                                    ? '...'
                                    : promoted
                                    ? 'Promoted ✓'
                                    : 'Promote in Map'}
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* TAB 3: FREE SPONSOR REQUESTS */}
                {activeTab === 'requests' && (
                  <div className="space-y-4">
                    {adRequests.length === 0 ? (
                      <div className="bg-white rounded-2xl border border-[#E2E0D4] p-8 text-center space-y-2">
                        <Sparkles className="w-8 h-8 mx-auto text-[#0E948C]" />
                        <h2 className="font-display text-2xl font-extrabold italic uppercase text-[#08141E]">
                          No Sponsor Requests Yet
                        </h2>
                        <p className="text-xs text-[#5A606B]">
                          Community members can submit free placement requests from this page when signed in as regular users.
                        </p>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {adRequests.map((req) => (
                          <div
                            key={req.id}
                            className="bg-white rounded-xl border border-[#E2E0D4] p-5 flex flex-col justify-between gap-4"
                          >
                            <div className="space-y-2">
                              <div className="flex items-center justify-between gap-2 text-[11px] font-extrabold uppercase tracking-wider">
                                <span className="px-2 py-0.5 rounded bg-[#08141E] text-[#EDE722]">
                                  {PLACEMENT_META[req.placement].label}
                                </span>
                                <span
                                  className={`px-2 py-0.5 rounded ${
                                    req.status === 'approved'
                                      ? 'bg-[#148F55]/15 text-[#0B5A34]'
                                      : req.status === 'declined'
                                      ? 'bg-[#E63928]/15 text-[#9E1C10]'
                                      : 'bg-[#EDE722] text-[#08141E]'
                                  }`}
                                >
                                  {req.status}
                                </span>
                              </div>
                              <h3 className="font-display text-2xl font-extrabold italic uppercase text-[#08141E]">
                                {req.title}
                              </h3>
                              <div className="text-xs text-[#5A606B]">
                                Requested by <strong className="text-[#08141E]">{req.requesterName}</strong>
                              </div>
                              <div className="text-xs text-[#1A5CFF] break-all">
                                {req.targetUrl}
                              </div>
                              {req.notes && (
                                <p className="text-xs text-[#26323F] leading-relaxed">
                                  {req.notes}
                                </p>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[#F0EFE7]">
                              {req.status !== 'approved' && (
                                <button
                                  type="button"
                                  disabled={reqBusyId === req.id}
                                  onClick={() => void handleApproveRequestAndCreateAd(req)}
                                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#EDE722] text-[#08141E] text-xs font-extrabold uppercase tracking-wider hover:bg-[#F5F049]"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                  <span>Approve &amp; Publish Ad</span>
                                </button>
                              )}
                              {req.status === 'pending' && (
                                <button
                                  type="button"
                                  disabled={reqBusyId === req.id}
                                  onClick={() =>
                                    void updateAdRequestStatus({
                                      requestId: req.id,
                                      status: 'declined',
                                    })
                                  }
                                  className="px-3.5 py-2 rounded-lg border border-[#E2E0D4] text-xs font-bold text-[#5A606B] hover:border-[#E63928] hover:text-[#E63928]"
                                >
                                  Decline
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => void deleteAdRequest(req.id)}
                                className="ml-auto p-2 rounded-lg border border-[#E2E0D4] text-[#E63928] hover:border-[#E63928]"
                                aria-label="Delete request"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* TAB 4: DONATIONS SETTINGS & SUPPORTERS */}
                {activeTab === 'donations' && (
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                    <form
                      onSubmit={(e) => void handleSaveDonationConfig(e)}
                      className="lg:col-span-6 bg-white rounded-2xl border-2 border-[#08141E] p-6 space-y-4"
                    >
                      <div>
                        <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#0E948C]">
                          Voluntary Support Config
                        </div>
                        <h2 className="font-display text-2xl font-extrabold italic uppercase text-[#08141E]">
                          Donation Page Settings
                        </h2>
                      </div>

                      <label className="flex items-center gap-2.5 text-xs font-bold text-[#08141E] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={effectiveDonEnabled}
                          onChange={(e) => setDonEnabled(e.target.checked)}
                          className="w-4 h-4 accent-[#08141E]"
                        />
                        <span>Show Donation &amp; Support Calls-to-Action</span>
                      </label>

                      <div className="space-y-1">
                        <label
                          htmlFor="don-headline"
                          className="block text-xs font-bold uppercase tracking-wider text-[#26323F]"
                        >
                          Headline
                        </label>
                        <input
                          id="don-headline"
                          type="text"
                          required
                          maxLength={VALIDATION_LIMITS.DONATION_HEADLINE_MAX}
                          value={effectiveDonHeadline}
                          onChange={(e) => setDonHeadline(e.target.value)}
                          className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-[#D6D3C4] bg-[#FAF9F5] text-sm text-[#08141E]"
                        />
                      </div>

                      <div className="space-y-1">
                        <label
                          htmlFor="don-desc"
                          className="block text-xs font-bold uppercase tracking-wider text-[#26323F]"
                        >
                          Description
                        </label>
                        <textarea
                          id="don-desc"
                          rows={3}
                          maxLength={VALIDATION_LIMITS.DONATION_DESCRIPTION_MAX}
                          value={effectiveDonDescription}
                          onChange={(e) => setDonDescription(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-[#D6D3C4] bg-[#FAF9F5] text-sm text-[#08141E]"
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <label
                            htmlFor="don-p-label"
                            className="block text-xs font-bold uppercase tracking-wider text-[#26323F]"
                          >
                            Primary Link Label (e.g. Buy Me a Coffee)
                          </label>
                          <input
                            id="don-p-label"
                            type="text"
                            maxLength={VALIDATION_LIMITS.AD_CTA_MAX}
                            value={effectiveDonPrimaryLabel}
                            onChange={(e) => setDonPrimaryLabel(e.target.value)}
                            placeholder="Donate via PayPal / Ko-fi"
                            className="w-full min-h-[40px] px-3 py-2 rounded-lg border border-[#D6D3C4] bg-[#FAF9F5] text-sm text-[#08141E]"
                          />
                        </div>
                        <div className="space-y-1">
                          <label
                            htmlFor="don-p-url"
                            className="block text-xs font-bold uppercase tracking-wider text-[#26323F]"
                          >
                            Primary Donation URL
                          </label>
                          <input
                            id="don-p-url"
                            type="url"
                            maxLength={VALIDATION_LIMITS.MEDIA_URL_MAX}
                            value={effectiveDonPrimaryUrl}
                            onChange={(e) => setDonPrimaryUrl(e.target.value)}
                            placeholder="https://buymeacoffee.com/yourhandle"
                            className="w-full min-h-[40px] px-3 py-2 rounded-lg border border-[#D6D3C4] bg-[#FAF9F5] text-sm text-[#08141E]"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <label
                            htmlFor="don-s-label"
                            className="block text-xs font-bold uppercase tracking-wider text-[#26323F]"
                          >
                            Secondary Link Label (Optional)
                          </label>
                          <input
                            id="don-s-label"
                            type="text"
                            maxLength={VALIDATION_LIMITS.AD_CTA_MAX}
                            value={effectiveDonSecondaryLabel}
                            onChange={(e) => setDonSecondaryLabel(e.target.value)}
                            placeholder="Stripe / Patreon"
                            className="w-full min-h-[40px] px-3 py-2 rounded-lg border border-[#D6D3C4] bg-[#FAF9F5] text-sm text-[#08141E]"
                          />
                        </div>
                        <div className="space-y-1">
                          <label
                            htmlFor="don-s-url"
                            className="block text-xs font-bold uppercase tracking-wider text-[#26323F]"
                          >
                            Secondary Donation URL
                          </label>
                          <input
                            id="don-s-url"
                            type="url"
                            maxLength={VALIDATION_LIMITS.MEDIA_URL_MAX}
                            value={effectiveDonSecondaryUrl}
                            onChange={(e) => setDonSecondaryUrl(e.target.value)}
                            placeholder="https://paypal.me/yourhandle"
                            className="w-full min-h-[40px] px-3 py-2 rounded-lg border border-[#D6D3C4] bg-[#FAF9F5] text-sm text-[#08141E]"
                          />
                        </div>
                      </div>

                      <div className="space-y-1">
                        <label
                          htmlFor="don-note"
                          className="block text-xs font-bold uppercase tracking-wider text-[#26323F]"
                        >
                          Direct Support Instructions (bKash / Nagad / Note)
                        </label>
                        <textarea
                          id="don-note"
                          rows={2}
                          maxLength={VALIDATION_LIMITS.DONATION_NOTE_MAX}
                          value={effectiveDonDirectNote}
                          onChange={(e) => setDonDirectNote(e.target.value)}
                          placeholder="Optional: bKash / Nagad / PayPal email or instructions for direct supporters..."
                          className="w-full px-3 py-2 rounded-lg border border-[#D6D3C4] bg-[#FAF9F5] text-sm text-[#08141E]"
                        />
                      </div>

                      <div className="space-y-1">
                        <label
                          htmlFor="don-amounts"
                          className="block text-xs font-bold uppercase tracking-wider text-[#26323F]"
                        >
                          Suggested Amounts (comma-separated)
                        </label>
                        <input
                          id="don-amounts"
                          type="text"
                          value={effectiveDonAmountsText}
                          onChange={(e) => setDonAmountsText(e.target.value)}
                          placeholder="3, 5, 10, 25"
                          className="w-full min-h-[40px] px-3 py-2 rounded-lg border border-[#D6D3C4] bg-[#FAF9F5] text-sm text-[#08141E]"
                        />
                      </div>

                      {donError && (
                        <div role="alert" className="text-xs font-semibold text-[#E63928]">
                          {donError}
                        </div>
                      )}
                      {donNotice && (
                        <div role="status" className="text-xs font-semibold text-[#148F55]">
                          {donNotice}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-3 pt-1">
                        <button
                          type="submit"
                          disabled={donBusy}
                          className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 rounded-lg bg-[#EDE722] text-[#08141E] text-xs font-extrabold uppercase tracking-wider hover:bg-[#F5F049] disabled:opacity-60"
                        >
                          <Check className="w-4 h-4" />
                          <span>{donBusy ? 'Saving...' : 'Save Donation Settings'}</span>
                        </button>
                        <Link
                          href="/donate"
                          className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0E948C] hover:underline"
                        >
                          <span>Open /donate Page</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </Link>
                      </div>
                    </form>

                    <div className="lg:col-span-6 bg-white rounded-2xl border border-[#E2E0D4] p-6 space-y-4">
                      <div>
                        <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#0E948C]">
                          Supporter Wall Moderation
                        </div>
                        <h2 className="font-display text-2xl font-extrabold italic uppercase text-[#08141E]">
                          Recent Community Supporters ({publicDonations.length})
                        </h2>
                      </div>

                      {publicDonations.length === 0 ? (
                        <p className="text-xs text-[#5A606B]">
                          No supporter pledges recorded yet.
                        </p>
                      ) : (
                        <div className="space-y-2.5">
                          {publicDonations.map((d) => (
                            <div
                              key={d.id}
                              className="rounded-xl border border-[#E2E0D4] p-3.5 flex items-start justify-between gap-3"
                            >
                              <div className="space-y-1">
                                <div className="flex items-center gap-2">
                                  <span className="font-bold text-sm text-[#08141E]">
                                    {d.donorName}
                                  </span>
                                  <span className="px-2 py-0.5 rounded bg-[#EDE722] text-[#08141E] text-[10px] font-extrabold tabular-nums">
                                    {d.amount} {d.currency}
                                  </span>
                                  <span className="text-[10px] font-bold uppercase text-[#5A606B]">
                                    {d.method}
                                  </span>
                                </div>
                                {d.message && (
                                  <p className="text-xs text-[#26323F]">{d.message}</p>
                                )}
                              </div>
                              <button
                                type="button"
                                onClick={() => void deleteDonationRecord(d.id)}
                                aria-label="Remove donation record"
                                className="p-1.5 rounded-lg border border-[#E2E0D4] text-[#E63928] hover:border-[#E63928]"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </>
            ) : (
              /* NON-ADMIN VIEW: REQUEST FREE SPONSORED PLACEMENT */
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                <div className="lg:col-span-7 bg-white rounded-2xl border-2 border-[#08141E] p-6 sm:p-8 space-y-5">
                  <div className="space-y-1">
                    <div className="text-xs font-extrabold uppercase tracking-wider text-[#0E948C]">
                      Free Community Sponsorship
                    </div>
                    <h2 className="font-display text-3xl font-extrabold italic uppercase text-[#08141E]">
                      Request a Free Sponsored Ad Slot
                    </h2>
                    <p className="text-xs sm:text-sm text-[#4B525C]">
                      Sponsored placements across the Hero Spotlight, Map Finder, and Directory Banner are free right now. Apply below to have your listing reviewed.
                    </p>
                  </div>

                  <form
                    onSubmit={(e) => void handleSubmitPublicAdRequest(e)}
                    className="space-y-4"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-1">
                        <label
                          htmlFor="req-title"
                          className="block text-xs font-bold uppercase tracking-wider text-[#26323F]"
                        >
                          Product / Business / Ad Title *
                        </label>
                        <input
                          id="req-title"
                          type="text"
                          required
                          maxLength={VALIDATION_LIMITS.AD_TITLE_MAX}
                          value={reqTitle}
                          onChange={(e) => setReqTitle(e.target.value)}
                          placeholder="e.g. Sony WH-1000XM5 or Local Bakery"
                          className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-[#D6D3C4] bg-[#FAF9F5] text-sm text-[#08141E]"
                        />
                      </div>

                      <div className="space-y-1">
                        <label
                          htmlFor="req-placement"
                          className="block text-xs font-bold uppercase tracking-wider text-[#26323F]"
                        >
                          Preferred Slot
                        </label>
                        <select
                          id="req-placement"
                          value={reqPlacement}
                          onChange={(e) => setReqPlacement(e.target.value as AdPlacement)}
                          className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-[#D6D3C4] bg-[#FAF9F5] text-sm text-[#08141E]"
                        >
                          {AD_PLACEMENTS.map((p) => (
                            <option key={p} value={p}>
                              {PLACEMENT_META[p].label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label
                        htmlFor="req-target-url"
                        className="block text-xs font-bold uppercase tracking-wider text-[#26323F]"
                      >
                        Item, Business, or Website URL *
                      </label>
                      <input
                        id="req-target-url"
                        type="text"
                        required
                        maxLength={VALIDATION_LIMITS.MEDIA_URL_MAX}
                        value={reqTargetUrl}
                        onChange={(e) => setReqTargetUrl(e.target.value)}
                        placeholder="https://yourwebsite.com or /items/your-item"
                        className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-[#D6D3C4] bg-[#FAF9F5] text-sm text-[#08141E]"
                      />
                    </div>

                    <div className="space-y-1">
                      <label
                        htmlFor="req-image-url"
                        className="block text-xs font-bold uppercase tracking-wider text-[#26323F]"
                      >
                        Product / Ad Image URL (Optional)
                      </label>
                      <input
                        id="req-image-url"
                        type="url"
                        maxLength={VALIDATION_LIMITS.MEDIA_URL_MAX}
                        value={reqImageUrl}
                        onChange={(e) => setReqImageUrl(e.target.value)}
                        placeholder="https://example.com/product-photo.jpg"
                        className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-[#D6D3C4] bg-[#FAF9F5] text-sm text-[#08141E]"
                      />
                    </div>

                    <div className="space-y-1">
                      <label
                        htmlFor="req-notes"
                        className="block text-xs font-bold uppercase tracking-wider text-[#26323F]"
                      >
                        Short Description / Notes
                      </label>
                      <textarea
                        id="req-notes"
                        rows={3}
                        maxLength={VALIDATION_LIMITS.AD_NOTES_MAX}
                        value={reqNotes}
                        onChange={(e) => setReqNotes(e.target.value)}
                        placeholder="Tell us what makes this product or business worth featuring..."
                        className="w-full px-3 py-2 rounded-lg border border-[#D6D3C4] bg-[#FAF9F5] text-sm text-[#08141E]"
                      />
                    </div>

                    {reqError && (
                      <div role="alert" className="text-xs font-semibold text-[#E63928]">
                        {reqError}
                      </div>
                    )}
                    {reqNotice && (
                      <div role="status" className="text-xs font-semibold text-[#148F55]">
                        {reqNotice}
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={reqSubmitting || authBusy}
                      className="inline-flex items-center justify-center gap-2 min-h-[44px] px-6 py-2.5 rounded-lg bg-[#EDE722] text-[#08141E] text-xs font-extrabold uppercase tracking-wider hover:bg-[#F5F049] transition-colors disabled:opacity-60"
                    >
                      {user ? (
                        <>
                          <Megaphone className="w-4 h-4" />
                          <span>
                            {reqSubmitting ? 'Submitting...' : 'Submit Free Ad Request'}
                          </span>
                        </>
                      ) : (
                        <>
                          <LogIn className="w-4 h-4" />
                          <span>
                            {authBusy ? 'Signing in...' : 'Sign in & Submit Request'}
                          </span>
                        </>
                      )}
                    </button>
                  </form>
                </div>

                <div className="lg:col-span-5 space-y-5">
                  <div className="bg-[#08141E] text-white rounded-2xl border border-white/15 p-6 space-y-4">
                    <div className="text-xs font-extrabold uppercase tracking-wider text-[#EDE722]">
                      Free Placement Spots
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      Every sponsored spot on Evereview is currently free for the community. Choose where you want your product, item, or local business featured:
                    </p>
                    <ul className="space-y-2.5 text-xs text-slate-200">
                      <li className="flex items-start gap-2">
                        <Check className="w-4 h-4 text-[#16B59C] shrink-0 mt-0.5" aria-hidden="true" />
                        <span>
                          <strong className="text-white">Hero Spotlight:</strong> Product photo and direct link at the top of Evereview.
                        </span>
                      </li>
                      <li className="flex items-start gap-2">
                        <Check className="w-4 h-4 text-[#16B59C] shrink-0 mt-0.5" aria-hidden="true" />
                        <span>
                          <strong className="text-white">Map Finder Slots:</strong> Highlighted right beside the local proximity map.
                        </span>
                      </li>
                      <li className="flex items-start gap-2">
                        <Check className="w-4 h-4 text-[#16B59C] shrink-0 mt-0.5" aria-hidden="true" />
                        <span>
                          <strong className="text-white">Directory Banner:</strong> Wide editorial banner inside the Live Directory.
                        </span>
                      </li>
                    </ul>
                  </div>

                  {user && adRequests.length > 0 && (
                    <div className="bg-white rounded-2xl border border-[#E2E0D4] p-5 space-y-3">
                      <h3 className="font-display text-xl font-extrabold italic uppercase text-[#08141E]">
                        Your Submitted Requests ({adRequests.length})
                      </h3>
                      <div className="space-y-2.5">
                        {adRequests.map((r) => (
                          <div
                            key={r.id}
                            className="rounded-xl border border-[#E2E0D4] p-3 flex items-center justify-between gap-3"
                          >
                            <div className="min-w-0">
                              <div className="font-bold text-sm text-[#08141E] truncate">
                                {r.title}
                              </div>
                              <div className="text-[11px] text-[#5A606B]">
                                {PLACEMENT_META[r.placement].short}
                              </div>
                            </div>
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-extrabold uppercase ${
                                r.status === 'approved'
                                  ? 'bg-[#148F55]/15 text-[#0B5A34]'
                                  : r.status === 'declined'
                                  ? 'bg-[#E63928]/15 text-[#9E1C10]'
                                  : 'bg-[#EDE722] text-[#08141E]'
                              }`}
                            >
                              {r.status}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
