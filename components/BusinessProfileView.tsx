'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { doc, getDoc } from 'firebase/firestore';
import {
  ArrowRight,
  Building2,
  Check,
  Edit3,
  Eye,
  EyeOff,
  Film,
  Globe,
  Image as ImageIcon,
  Loader2,
  Lock,
  LogIn,
  MapPin,
  MessageCircle,
  Pin,
  Plus,
  Search,
  Trash2,
  UserCheck,
  Wrench,
  X,
} from 'lucide-react';
import { db } from '@/lib/firebase';
import { useFirebase } from './FirebaseProvider';
import { SiteHeader } from './SiteHeader';
import { SiteFooter } from './SiteFooter';
import { BusinessCard } from './BusinessCard';
import { BusinessMapPicker } from './BusinessMapPicker';
import { AdminGmapsScraperPanel } from './AdminGmapsScraperPanel';
import { BusinessDuplicateAlert } from './BusinessDuplicateAlert';
import {
  BusinessDuplicateError,
  createBusinessListing,
  deleteUnreviewedBusiness,
  extractPhoneDigits,
  findDuplicateBusinesses,
  mapBusinessOwnerContactDoc,
  normalizeBusinessEmail,
  setBusinessPublishStatus,
  updateBusinessListing,
  upsertBusinessProfile,
  type BusinessDuplicateMatch,
} from '@/lib/reviews-service';
import { parsePlatformWebsiteEntry, sanitizeExternalUrl } from '@/lib/geo';
import {
  VALIDATION_LIMITS,
  WEBSITE_PLATFORMS,
  type BusinessCategory,
  type BusinessListing,
  type BusinessListingMode,
  type BusinessStatus,
} from '@/lib/types';

function PhotoPreviewTile({
  url,
  isPrimary,
  onPinPrimary,
  onRemove,
}: {
  url: string;
  isPrimary: boolean;
  onPinPrimary: () => void;
  onRemove: () => void;
}) {
  const [failed, setFailed] = useState(false);

  return (
    <div
      className={`relative rounded-lg border bg-[#FAF9F5] overflow-hidden h-24 group ${
        isPrimary ? 'border-[#08141E] ring-2 ring-[#EDE722]' : 'border-[#DFDDD0]'
      }`}
    >
      {!failed ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={url}
          alt="Business preview"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover"
        />
      ) : (
        <div className="w-full h-full flex flex-col items-center justify-center p-2 text-center text-[11px] text-[#5A606B]">
          <ImageIcon className="w-4 h-4 mb-1" />
          <span className="truncate w-full">Image URL saved</span>
        </div>
      )}
      {isPrimary ? (
        <span className="absolute bottom-1.5 left-1.5 inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#EDE722] text-[#08141E] text-[9px] font-extrabold uppercase tracking-wider">
          <Pin className="w-2.5 h-2.5" aria-hidden="true" />
          <span>Profile</span>
        </span>
      ) : (
        <button
          type="button"
          onClick={onPinPrimary}
          aria-label="Pin as primary profile photo"
          className="absolute bottom-1.5 left-1.5 inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#08141E]/85 hover:bg-[#EDE722] text-white hover:text-[#08141E] text-[9px] font-extrabold uppercase tracking-wider transition-colors"
        >
          <Pin className="w-2.5 h-2.5" aria-hidden="true" />
          <span>Pin</span>
        </button>
      )}
      <button
        type="button"
        onClick={onRemove}
        aria-label="Remove photo"
        className="absolute top-1.5 right-1.5 w-6 h-6 rounded-md bg-[#0B1219]/85 text-white flex items-center justify-center hover:bg-[#E63928]"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}

export function BusinessProfileView({
  initialEditId,
  initialMode,
  initialBusinessName,
}: {
  initialEditId?: string;
  initialMode?: BusinessListingMode;
  initialBusinessName?: string;
}) {
  const router = useRouter();
  const {
    user,
    authReady,
    authBusy,
    isAdmin,
    signInWithGoogle,
    myBusinessProfile,
    businesses,
    myBusinesses,
    businessCategories,
    businessServicesMap,
  } = useFirebase();

  const [gmapsScraperOpen, setGmapsScraperOpen] = useState(false);

  // Profile form draft overrides (clean derived defaults without useEffect)
  const [draftProfileName, setDraftProfileName] = useState<string | null>(null);
  const [draftProfileBio, setDraftProfileBio] = useState<string | null>(null);
  const [draftProfileEmail, setDraftProfileEmail] = useState<string | null>(null);
  const [draftProfilePhone, setDraftProfilePhone] = useState<string | null>(null);
  const [draftProfileWebsite, setDraftProfileWebsite] = useState<string | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileNotice, setProfileNotice] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);

  const profileName =
    draftProfileName ?? myBusinessProfile?.displayName ?? user?.displayName ?? '';
  const profileBio = draftProfileBio ?? myBusinessProfile?.bio ?? '';
  const profileEmail =
    draftProfileEmail ?? myBusinessProfile?.businessEmail ?? user?.email ?? '';
  const profilePhone = draftProfilePhone ?? myBusinessProfile?.phone ?? '';
  const profileWebsite = draftProfileWebsite ?? myBusinessProfile?.website ?? '';

  // Business editor state
  const initialBizToEdit = useMemo(() => {
    if (!initialEditId) return null;
    return myBusinesses.find((b) => b.id === initialEditId) ?? null;
  }, [initialEditId, myBusinesses]);

  const cleanInitialBusinessName = initialBusinessName?.trim() || '';
  const [editingBusinessId, setEditingBusinessId] = useState<string | null>(null);
  const [bizFormOpen, setBizFormOpen] = useState(
    initialMode === 'standalone' || Boolean(cleanInitialBusinessName)
  );
  const [appliedInitialEdit, setAppliedInitialEdit] = useState<string | null>(null);
  const [listFilter, setListFilter] = useState<'all' | BusinessListingMode>('all');

  const [bizListingMode, setBizListingMode] = useState<BusinessListingMode>(
    initialMode ?? 'standalone'
  );
  const [bizName, setBizName] = useState(cleanInitialBusinessName);
  const [bizCategory, setBizCategory] = useState<BusinessCategory>('Plumber');
  const [bizServices, setBizServices] = useState<string[]>([]);
  const [customServiceInput, setCustomServiceInput] = useState('');
  const [bizDescription, setBizDescription] = useState('');
  const [bizAddress, setBizAddress] = useState('');
  const [bizCity, setBizCity] = useState('');
  const [bizLat, setBizLat] = useState(0);
  const [bizLng, setBizLng] = useState(0);
  const [bizPhone, setBizPhone] = useState('');
  const [bizEmail, setBizEmail] = useState('');
  const [bizWebsite, setBizWebsite] = useState('');
  const [bizWhatsapp, setBizWhatsapp] = useState('');
  const [bizAdditionalWebsites, setBizAdditionalWebsites] = useState<string[]>([]);
  const [extraPlatformSelect, setExtraPlatformSelect] = useState<string>('Google');
  const [extraWebsiteInput, setExtraWebsiteInput] = useState('');
  const [ownerContactName, setOwnerContactName] = useState('');
  const [ownerContactEmail, setOwnerContactEmail] = useState('');
  const [ownerContactPhone, setOwnerContactPhone] = useState('');
  const [ownerSocialUrl, setOwnerSocialUrl] = useState('');
  const [bizHours, setBizHours] = useState('');
  const [bizPhotos, setBizPhotos] = useState<string[]>([]);
  const [bizVideos, setBizVideos] = useState<string[]>([]);
  const [photoInput, setPhotoInput] = useState('');
  const [videoInput, setVideoInput] = useState('');
  const [savingBiz, setSavingBiz] = useState(false);
  const [checkingDuplicates, setCheckingDuplicates] = useState(false);
  const [duplicateMatches, setDuplicateMatches] = useState<BusinessDuplicateMatch[]>([]);
  const [duplicateCheckClearMsg, setDuplicateCheckClearMsg] = useState<string | null>(null);
  const [bizError, setBizError] = useState<string | null>(null);
  const [bizNotice, setBizNotice] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const loadBusinessIntoForm = (biz: BusinessListing) => {
    setEditingBusinessId(biz.id);
    setBizListingMode(biz.listingMode);
    setBizName(biz.name);
    setBizCategory(biz.category);
    setBizServices(biz.services || []);
    setCustomServiceInput('');
    setBizDescription(biz.description);
    setBizAddress(biz.address);
    setBizCity(biz.city);
    setBizLat(biz.lat);
    setBizLng(biz.lng);
    setBizPhone(biz.phone);
    setBizEmail(biz.email);
    setBizWebsite(biz.website);
    setBizWhatsapp(biz.whatsappAddress);
    setBizAdditionalWebsites(biz.additionalWebsites);
    setExtraWebsiteInput('');
    setOwnerContactName('');
    setOwnerContactEmail('');
    setOwnerContactPhone('');
    setOwnerSocialUrl('');
    setBizHours(biz.hours);
    setBizPhotos(biz.photos);
    setBizVideos(biz.videos);
    setDuplicateMatches([]);
    setDuplicateCheckClearMsg(null);
    setBizError(null);
    setBizNotice(null);
    setBizFormOpen(true);

    if (biz.hasOwnerContact) {
      void getDoc(doc(db, 'businessOwnerContacts', biz.id))
        .then((snap) => {
          if (!snap.exists()) return;
          const mapped = mapBusinessOwnerContactDoc(snap.id, snap.data());
          setOwnerContactName(mapped.ownerName);
          setOwnerContactEmail(mapped.ownerEmail);
          setOwnerContactPhone(mapped.ownerPhone);
          setOwnerSocialUrl(mapped.ownerSocialUrl);
        })
        .catch(() => {
          // Non-fatal if contact record cannot be fetched
        });
    }
  };

  if (initialBizToEdit && appliedInitialEdit !== initialBizToEdit.id) {
    setAppliedInitialEdit(initialBizToEdit.id);
    loadBusinessIntoForm(initialBizToEdit);
  }

  const resetBusinessForm = (modeOverride?: BusinessListingMode) => {
    const nextMode =
      modeOverride ?? initialMode ?? (myBusinessProfile ? 'profile' : 'standalone');
    setEditingBusinessId(null);
    setBizListingMode(nextMode);
    setBizName('');
    setBizCategory('Plumber');
    setBizServices([]);
    setCustomServiceInput('');
    setBizDescription('');
    setBizAddress('');
    setBizCity('');
    setBizLat(0);
    setBizLng(0);
    setBizPhone(nextMode === 'profile' ? profilePhone : '');
    setBizEmail(nextMode === 'profile' ? profileEmail : '');
    setBizWebsite(nextMode === 'profile' ? profileWebsite : '');
    setBizWhatsapp('');
    setBizAdditionalWebsites([]);
    setExtraPlatformSelect('Google');
    setExtraWebsiteInput('');
    setOwnerContactName('');
    setOwnerContactEmail('');
    setOwnerContactPhone('');
    setOwnerSocialUrl('');
    setBizHours('');
    setBizPhotos([]);
    setBizVideos([]);
    setPhotoInput('');
    setVideoInput('');
    setDuplicateMatches([]);
    setDuplicateCheckClearMsg(null);
    setBizError(null);
  };

  const effectiveBizCategoryOptions = useMemo(() => {
    if (bizCategory && !businessCategories.includes(bizCategory)) {
      return [bizCategory, ...businessCategories];
    }
    return businessCategories;
  }, [businessCategories, bizCategory]);

  const categoryServiceOptions = useMemo(
    () => businessServicesMap[bizCategory] || [],
    [businessServicesMap, bizCategory]
  );

  const toggleBizService = (serviceName: string) => {
    const exists = bizServices.some(
      (s) => s.toLowerCase() === serviceName.toLowerCase()
    );
    if (exists) {
      setBizServices((prev) =>
        prev.filter((s) => s.toLowerCase() !== serviceName.toLowerCase())
      );
      return;
    }
    if (bizServices.length >= VALIDATION_LIMITS.BUSINESS_MAX_SERVICES) {
      setBizError(
        `You can select up to ${VALIDATION_LIMITS.BUSINESS_MAX_SERVICES} services per business.`
      );
      return;
    }
    setBizError(null);
    setBizServices((prev) => [...prev, serviceName]);
  };

  const handleAddCustomService = () => {
    const clean = customServiceInput
      .trim()
      .replace(/\s+/g, ' ')
      .slice(0, VALIDATION_LIMITS.BUSINESS_SERVICE_MAX);
    if (!clean) return;
    if (bizServices.some((s) => s.toLowerCase() === clean.toLowerCase())) {
      setCustomServiceInput('');
      return;
    }
    if (bizServices.length >= VALIDATION_LIMITS.BUSINESS_MAX_SERVICES) {
      setBizError(
        `You can add up to ${VALIDATION_LIMITS.BUSINESS_MAX_SERVICES} services per business.`
      );
      return;
    }
    setBizError(null);
    setBizServices((prev) => [...prev, clean]);
    setCustomServiceInput('');
  };

  const filteredMyBusinesses = useMemo(() => {
    if (listFilter === 'all') return myBusinesses;
    return myBusinesses.filter((b) => b.listingMode === listFilter);
  }, [myBusinesses, listFilter]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSavingProfile(true);
    setProfileNotice(null);
    setProfileError(null);
    try {
      await upsertBusinessProfile({
        user,
        displayName: profileName,
        bio: profileBio,
        businessEmail: profileEmail,
        phone: profilePhone,
        website: profileWebsite,
        existsAlready: Boolean(myBusinessProfile),
      });
      setDraftProfileName(null);
      setDraftProfileBio(null);
      setDraftProfileEmail(null);
      setDraftProfilePhone(null);
      setDraftProfileWebsite(null);
      setProfileNotice('Business profile saved.');
    } catch (err) {
      setProfileError(
        err instanceof Error ? err.message : 'Unable to save business profile.'
      );
    } finally {
      setSavingProfile(false);
    }
  };

  const handleAddPhotoUrl = () => {
    const safe = sanitizeExternalUrl(photoInput);
    if (!safe) {
      setBizError('Enter a valid http/https image URL.');
      return;
    }
    if (bizPhotos.length >= VALIDATION_LIMITS.BUSINESS_MAX_PHOTOS) {
      setBizError(`Maximum ${VALIDATION_LIMITS.BUSINESS_MAX_PHOTOS} photos allowed.`);
      return;
    }
    if (!bizPhotos.includes(safe)) {
      setBizPhotos((prev) => [...prev, safe]);
    }
    setPhotoInput('');
    setBizError(null);
  };

  const handleAddVideoUrl = () => {
    const safe = sanitizeExternalUrl(videoInput);
    if (!safe) {
      setBizError('Enter a valid YouTube, Vimeo, or video URL.');
      return;
    }
    if (bizVideos.length >= VALIDATION_LIMITS.BUSINESS_MAX_VIDEOS) {
      setBizError(`Maximum ${VALIDATION_LIMITS.BUSINESS_MAX_VIDEOS} videos allowed.`);
      return;
    }
    if (!bizVideos.includes(safe)) {
      setBizVideos((prev) => [...prev, safe]);
    }
    setVideoInput('');
    setBizError(null);
  };

  const handleAddExtraWebsite = () => {
    const safeUrl = sanitizeExternalUrl(extraWebsiteInput);
    if (!safeUrl) {
      setBizError('Enter a valid http/https website URL (e.g. WordPress, Google, Wix).');
      return;
    }
    if (bizAdditionalWebsites.length >= VALIDATION_LIMITS.BUSINESS_MAX_EXTRA_WEBSITES) {
      setBizError(
        `Maximum ${VALIDATION_LIMITS.BUSINESS_MAX_EXTRA_WEBSITES} additional websites allowed.`
      );
      return;
    }
    const label = extraPlatformSelect === 'Custom Website' ? 'Website' : extraPlatformSelect;
    const encoded = `${label}::${safeUrl}`.slice(
      0,
      VALIDATION_LIMITS.BUSINESS_EXTRA_WEBSITE_MAX
    );
    if (!bizAdditionalWebsites.includes(encoded)) {
      setBizAdditionalWebsites((prev) => [...prev, encoded]);
    }
    setExtraWebsiteInput('');
    setBizError(null);
  };

  const handleCheckDuplicates = async () => {
    if (!user) return;
    setBizError(null);
    setDuplicateCheckClearMsg(null);

    const hasComparable = Boolean(
      normalizeBusinessEmail(bizEmail) ||
        extractPhoneDigits(bizPhone) ||
        extractPhoneDigits(bizWhatsapp)
    );
    if (!hasComparable) {
      setDuplicateMatches([]);
      setDuplicateCheckClearMsg(
        'Enter a valid email, phone number, or WhatsApp number first to check for duplicates.'
      );
      return;
    }

    setCheckingDuplicates(true);
    try {
      const matches = await findDuplicateBusinesses({
        ownerUid: user.uid,
        email: bizEmail,
        phone: bizPhone,
        whatsappAddress: bizWhatsapp,
        excludeBusinessId: editingBusinessId ?? undefined,
        knownBusinesses: [...myBusinesses, ...businesses],
      });
      setDuplicateMatches(matches);
      if (matches.length === 0) {
        setDuplicateCheckClearMsg(
          'No existing business shares this email or phone/WhatsApp number. Ready to save.'
        );
      }
    } catch (err) {
      setBizError(
        err instanceof Error ? err.message : 'Unable to check for duplicate businesses.'
      );
    } finally {
      setCheckingDuplicates(false);
    }
  };

  const handleSaveBusiness = async (targetStatus: BusinessStatus) => {
    if (!user) return;
    setBizError(null);
    setBizNotice(null);
    setDuplicateMatches([]);
    setDuplicateCheckClearMsg(null);

    if (!bizName.trim()) {
      setBizError('Business name is required (e.g. Gas Busters LTD).');
      return;
    }
    if (!bizAddress.trim()) {
      setBizError('Business address is required. Use the address field or pin on the map.');
      return;
    }

    setSavingBiz(true);
    try {
      const duplicates = await findDuplicateBusinesses({
        ownerUid: user.uid,
        email: bizEmail,
        phone: bizPhone,
        whatsappAddress: bizWhatsapp,
        excludeBusinessId: editingBusinessId ?? undefined,
        knownBusinesses: [...myBusinesses, ...businesses],
      });
      if (duplicates.length > 0) {
        setDuplicateMatches(duplicates);
        setBizError(new BusinessDuplicateError(duplicates).message);
        return;
      }

      // Only auto-initialize a BusinessProfile when the listing is explicitly linked to the owner's profile
      if (bizListingMode === 'profile' && !myBusinessProfile) {
        await upsertBusinessProfile({
          user,
          displayName: profileName || user.displayName || 'Business Owner',
          bio: profileBio,
          businessEmail: profileEmail,
          phone: profilePhone,
          website: profileWebsite,
          existsAlready: false,
        });
      }

      const ownerContactPayload = {
        ownerName: ownerContactName,
        ownerEmail: ownerContactEmail,
        ownerPhone: ownerContactPhone,
        ownerSocialUrl,
      };

      if (editingBusinessId) {
        await updateBusinessListing({
          businessId: editingBusinessId,
          user,
          ownerDisplayName: profileName || user.displayName || 'Business Owner',
          listingMode: bizListingMode,
          name: bizName,
          category: bizCategory,
          allowedBusinessCategories: effectiveBizCategoryOptions,
          services: bizServices,
          description: bizDescription,
          address: bizAddress,
          city: bizCity,
          lat: bizLat,
          lng: bizLng,
          phone: bizPhone,
          email: bizEmail,
          website: bizWebsite,
          additionalWebsites: bizAdditionalWebsites,
          whatsappAddress: bizWhatsapp,
          ownerContact: ownerContactPayload,
          hours: bizHours,
          photos: bizPhotos,
          videos: bizVideos,
          status: targetStatus,
          skipDuplicateCheck: true,
        });
        setBizNotice(
          targetStatus === 'published'
            ? 'Business updated and published publicly!'
            : 'Business saved as a private draft.'
        );
        setBizFormOpen(false);
        const editedId = editingBusinessId;
        resetBusinessForm();
        if (targetStatus === 'published') {
          router.push(`/businesses/${editedId}`);
        }
      } else {
        const newId = await createBusinessListing({
          user,
          ownerDisplayName: profileName || user.displayName || 'Business Owner',
          listingMode: bizListingMode,
          name: bizName,
          category: bizCategory,
          allowedBusinessCategories: effectiveBizCategoryOptions,
          services: bizServices,
          description: bizDescription,
          address: bizAddress,
          city: bizCity,
          lat: bizLat,
          lng: bizLng,
          phone: bizPhone,
          email: bizEmail,
          website: bizWebsite,
          additionalWebsites: bizAdditionalWebsites,
          whatsappAddress: bizWhatsapp,
          ownerContact: ownerContactPayload,
          hours: bizHours,
          photos: bizPhotos,
          videos: bizVideos,
          status: targetStatus,
          skipDuplicateCheck: true,
        });
        setBizFormOpen(false);
        resetBusinessForm();
        router.push(`/businesses/${newId}`);
      }
    } catch (err) {
      if (err instanceof BusinessDuplicateError) {
        setDuplicateMatches(err.matches);
      }
      setBizError(
        err instanceof Error ? err.message : 'Unable to save business listing.'
      );
    } finally {
      setSavingBiz(false);
    }
  };

  const handleTogglePublish = async (biz: BusinessListing) => {
    const nextStatus: BusinessStatus =
      biz.status === 'published' ? 'draft' : 'published';
    setTogglingId(biz.id);
    try {
      await setBusinessPublishStatus({ businessId: biz.id, status: nextStatus });
    } finally {
      setTogglingId(null);
    }
  };

  const handleDeleteDraft = async (bizId: string) => {
    setDeletingId(bizId);
    try {
      await deleteUnreviewedBusiness(bizId);
      setConfirmDeleteId(null);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="min-h-screen flex flex-col">
      <SiteHeader />

      <main className="flex-1">
        {/* Top Dark Hero Header */}
        <section className="contour-dark-bg text-white py-10 sm:py-12">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div className="space-y-2 max-w-2xl">
              <div className="text-xs font-bold uppercase tracking-widest text-[#EDE722]">
                Owner Dashboard · Multi-Business Management
              </div>
              <h1 className="font-display text-4xl sm:text-6xl font-extrabold italic uppercase leading-[0.95]">
                Your Business Profile &amp; Listings
              </h1>
              <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
                Open your business profile and add one or multiple businesses under it. Listings start as private drafts and open to public 1–7 star community reviews the moment you publish.
              </p>
            </div>

            <div className="bg-[#121C26] border border-white/15 rounded-xl p-4 max-w-sm space-y-2">
              <div className="text-xs font-extrabold uppercase tracking-wider text-[#EDE722]">
                100% Free Listings &amp; Sponsors
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                Publishing businesses and sponsored ad spots is completely free.{' '}
                <Link href="/ads" className="text-[#EDE722] font-bold hover:underline">
                  Request a free sponsor slot
                </Link>{' '}
                or{' '}
                <Link href="/donate" className="text-[#16B59C] font-bold hover:underline">
                  support Evereview optionally
                </Link>
                .
              </p>
            </div>
          </div>
        </section>

        <section className="contour-light-bg py-10 sm:py-14">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 space-y-10">
            {!authReady ? (
              <div className="h-56 rounded-2xl bg-white border border-[#DFDDD0] animate-pulse" />
            ) : !user ? (
              <div className="bg-white rounded-2xl border border-[#DFDDD0] p-8 max-w-xl mx-auto text-center space-y-5">
                <div className="w-12 h-12 rounded-xl bg-[#EDE722] text-[#0B1219] flex items-center justify-center mx-auto">
                  <Building2 className="w-6 h-6" aria-hidden="true" />
                </div>
                <h2 className="font-display text-3xl font-extrabold italic uppercase text-[#0B1219]">
                  Sign In to Open Your Business Profile
                </h2>
                <p className="text-sm text-[#5A606B] leading-relaxed">
                  Use your Google account to manage your business profile, add multiple business pages with photos, videos, and interactive map pins, and publish them when ready.
                </p>
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={() => void signInWithGoogle()}
                  className="inline-flex items-center justify-center gap-2 min-h-[44px] px-6 py-3 rounded-lg bg-[#EDE722] text-[#0B1219] text-xs font-extrabold uppercase tracking-wider hover:bg-[#F5F049] transition-colors disabled:opacity-60"
                >
                  <LogIn className="w-4 h-4" aria-hidden="true" />
                  <span>{authBusy ? 'Signing in...' : 'Sign in with Google'}</span>
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                {/* LEFT COLUMN: Business Profile Editor */}
                <div className="lg:col-span-4 space-y-6">
                  <div className="bg-white rounded-2xl border border-[#DFDDD0] p-6 space-y-5">
                    <div className="flex items-center gap-3">
                      <span className="w-10 h-10 rounded-xl bg-[#0B1219] text-[#EDE722] flex items-center justify-center shrink-0">
                        <UserCheck className="w-5 h-5" aria-hidden="true" />
                      </span>
                      <div>
                        <div className="text-[11px] font-bold uppercase tracking-wider text-[#1A5CFF]">
                          Optional Owner Profile
                        </div>
                        <h2 className="font-display text-2xl font-extrabold italic uppercase text-[#0B1219]">
                          Business Profile
                        </h2>
                      </div>
                    </div>

                    <div className="rounded-xl bg-[#FAF9F5] border border-[#E2E0D4] p-3 text-xs text-[#4B525C] leading-relaxed">
                      <strong className="text-[#08141E]">Optional:</strong> Only needed if you want to group multiple businesses under one public owner profile. For client sites, SEO citations, or independent shops, select <strong className="text-[#08141E]">Standalone (No Profile Link)</strong> when adding a listing.
                    </div>

                    <form onSubmit={(e) => void handleSaveProfile(e)} className="space-y-3.5">
                      <div className="space-y-1">
                        <label
                          htmlFor="profile-display-name"
                          className="block text-xs font-bold uppercase tracking-wider text-[#3B424C]"
                        >
                          Profile / Brand Name
                        </label>
                        <input
                          id="profile-display-name"
                          type="text"
                          required
                          maxLength={VALIDATION_LIMITS.DISPLAY_NAME_MAX}
                          value={profileName}
                          onChange={(e) => setDraftProfileName(e.target.value)}
                          placeholder="e.g. Gas Busters Group"
                          className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-[#D6D3C4] bg-[#FAF9F5] text-sm text-[#0B1219] focus:outline-none focus:border-[#0B1219] focus:bg-white"
                        />
                      </div>

                      <div className="space-y-1">
                        <label
                          htmlFor="profile-bio"
                          className="block text-xs font-bold uppercase tracking-wider text-[#3B424C]"
                        >
                          Owner Bio / Overview
                        </label>
                        <textarea
                          id="profile-bio"
                          rows={3}
                          maxLength={VALIDATION_LIMITS.PROFILE_BIO_MAX}
                          value={profileBio}
                          onChange={(e) => setDraftProfileBio(e.target.value)}
                          placeholder="Tell customers about your company or trades..."
                          className="w-full px-3 py-2 rounded-lg border border-[#D6D3C4] bg-[#FAF9F5] text-sm text-[#0B1219] focus:outline-none focus:border-[#0B1219] focus:bg-white"
                        />
                      </div>

                      <div className="space-y-1">
                        <label
                          htmlFor="profile-email"
                          className="block text-xs font-bold uppercase tracking-wider text-[#3B424C]"
                        >
                          Business Contact Email
                        </label>
                        <input
                          id="profile-email"
                          type="email"
                          maxLength={VALIDATION_LIMITS.BUSINESS_EMAIL_MAX}
                          value={profileEmail}
                          onChange={(e) => setDraftProfileEmail(e.target.value)}
                          className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-[#D6D3C4] bg-[#FAF9F5] text-sm text-[#0B1219] focus:outline-none focus:border-[#0B1219] focus:bg-white"
                        />
                      </div>

                      <div className="space-y-1">
                        <label
                          htmlFor="profile-phone"
                          className="block text-xs font-bold uppercase tracking-wider text-[#3B424C]"
                        >
                          Primary Phone
                        </label>
                        <input
                          id="profile-phone"
                          type="tel"
                          maxLength={VALIDATION_LIMITS.BUSINESS_PHONE_MAX}
                          value={profilePhone}
                          onChange={(e) => setDraftProfilePhone(e.target.value)}
                          placeholder="+1 (555) 123-4567"
                          className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-[#D6D3C4] bg-[#FAF9F5] text-sm text-[#0B1219] focus:outline-none focus:border-[#0B1219] focus:bg-white"
                        />
                      </div>

                      <div className="space-y-1">
                        <label
                          htmlFor="profile-website"
                          className="block text-xs font-bold uppercase tracking-wider text-[#3B424C]"
                        >
                          Website (Optional)
                        </label>
                        <input
                          id="profile-website"
                          type="text"
                          maxLength={VALIDATION_LIMITS.BUSINESS_WEBSITE_MAX}
                          value={profileWebsite}
                          onChange={(e) => setDraftProfileWebsite(e.target.value)}
                          placeholder="https://yourcompany.com"
                          className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-[#D6D3C4] bg-[#FAF9F5] text-sm text-[#0B1219] focus:outline-none focus:border-[#0B1219] focus:bg-white"
                        />
                      </div>

                      {profileNotice && (
                        <div className="text-xs font-semibold text-[#148F55]" role="status">
                          {profileNotice}
                        </div>
                      )}
                      {profileError && (
                        <div className="text-xs font-semibold text-[#E63928]" role="alert">
                          {profileError}
                        </div>
                      )}

                      <button
                        type="submit"
                        disabled={savingProfile}
                        className="w-full min-h-[42px] px-4 py-2 rounded-lg bg-[#0B1219] text-white text-xs font-bold uppercase tracking-wider hover:bg-[#1E293B] transition-colors disabled:opacity-60"
                      >
                        {savingProfile
                          ? 'Saving Profile...'
                          : myBusinessProfile
                          ? 'Update Profile'
                          : 'Save Business Profile'}
                      </button>
                    </form>
                  </div>
                </div>

                {/* RIGHT COLUMN: Multiple Businesses Under Profile + Add/Edit Form */}
                <div className="lg:col-span-8 space-y-6">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <div className="text-xs font-bold uppercase tracking-wider text-[#5A606B]">
                        Manage Multiple Listings ({myBusinesses.length})
                      </div>
                      <h2 className="font-display text-3xl sm:text-4xl font-extrabold italic uppercase text-[#0B1219]">
                        Your Businesses
                      </h2>
                      <p className="text-xs text-[#5A606B] mt-0.5">
                        Add or edit a business below to choose its category services (e.g. Gas Line Service, Heating, Boiler Repair) shown on cards.
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => {
                            setBizFormOpen(false);
                            setGmapsScraperOpen((prev) => !prev);
                          }}
                          className={`inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 rounded-lg text-xs font-extrabold uppercase tracking-wider transition-colors whitespace-nowrap ${
                            gmapsScraperOpen
                              ? 'bg-[#0E948C] text-white'
                              : 'bg-[#08141E] border border-[#0E948C] text-[#EDE722] hover:bg-[#13293F]'
                          }`}
                        >
                          <MapPin className="w-4 h-4" aria-hidden="true" />
                          <span>
                            {gmapsScraperOpen
                              ? 'Hide GMaps Scraper'
                              : 'Scrape Google Maps (Admin)'}
                          </span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setGmapsScraperOpen(false);
                          if (bizFormOpen && !editingBusinessId && bizListingMode === 'standalone') {
                            setBizFormOpen(false);
                          } else {
                            resetBusinessForm('standalone');
                            setBizFormOpen(true);
                          }
                        }}
                        className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 rounded-lg bg-[#08141E] text-white text-xs font-extrabold uppercase tracking-wider hover:bg-[#13293F] transition-colors whitespace-nowrap"
                      >
                        <Plus className="w-4 h-4 text-[#EDE722]" aria-hidden="true" />
                        <span>Add Standalone (No Profile)</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setGmapsScraperOpen(false);
                          if (bizFormOpen && !editingBusinessId && bizListingMode === 'profile') {
                            setBizFormOpen(false);
                          } else {
                            resetBusinessForm('profile');
                            setBizFormOpen(true);
                          }
                        }}
                        className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-lg bg-[#EDE722] text-[#0B1219] text-xs font-extrabold uppercase tracking-wider hover:bg-[#F5F049] transition-colors whitespace-nowrap"
                      >
                        <Plus className="w-4 h-4" aria-hidden="true" />
                        <span>Add With Profile</span>
                      </button>
                    </div>
                  </div>

                  {myBusinesses.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2">
                      {(
                        [
                          { key: 'all', label: `All (${myBusinesses.length})` },
                          {
                            key: 'standalone',
                            label: `Standalone · No Profile (${
                              myBusinesses.filter((b) => b.listingMode === 'standalone').length
                            })`,
                          },
                          {
                            key: 'profile',
                            label: `Profile-Linked (${
                              myBusinesses.filter((b) => b.listingMode === 'profile').length
                            })`,
                          },
                        ] as const
                      ).map((tab) => (
                        <button
                          key={tab.key}
                          type="button"
                          onClick={() => setListFilter(tab.key)}
                          className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-colors ${
                            listFilter === tab.key
                              ? 'bg-[#08141E] text-[#EDE722]'
                              : 'bg-white border border-[#DFDDD0] text-[#4B525C] hover:border-[#08141E]'
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>
                  )}

                  {bizNotice && (
                    <div
                      role="status"
                      className="rounded-xl bg-[#148F55]/10 border border-[#148F55]/30 text-[#0B5A34] px-4 py-3 text-xs font-semibold"
                    >
                      {bizNotice}
                    </div>
                  )}

                  {/* Admin-Only Google Maps Auto-Scraper */}
                  {isAdmin && gmapsScraperOpen && <AdminGmapsScraperPanel />}

                  {/* Create / Edit Business Form */}
                  {bizFormOpen && (
                    <div className="bg-white rounded-2xl border-2 border-[#0B1219] p-6 space-y-6">
                      <div className="flex items-start justify-between gap-4">
                        <div className="space-y-1">
                          <div className="text-xs font-bold uppercase tracking-wider text-[#1A5CFF]">
                            {editingBusinessId
                              ? 'Edit Business Page'
                              : bizListingMode === 'standalone'
                              ? 'Standalone Listing · No Business Profile Linked'
                              : 'Profile-Linked Listing · Free Tier'}
                          </div>
                          <h3 className="font-display text-2xl sm:text-3xl font-extrabold italic uppercase text-[#0B1219]">
                            {editingBusinessId
                              ? `Editing ${bizName}`
                              : bizListingMode === 'standalone'
                              ? 'Add Business Without Profile Link'
                              : 'List a Business Under Your Profile'}
                          </h3>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setBizFormOpen(false);
                            resetBusinessForm();
                          }}
                          aria-label="Close business form"
                          className="min-w-[38px] min-h-[38px] rounded-lg border border-[#DFDDD0] flex items-center justify-center text-[#5A606B] hover:text-[#0B1219]"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>

                      {/* Profile Linking Mode Selector */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <button
                          type="button"
                          onClick={() => setBizListingMode('standalone')}
                          className={`text-left rounded-xl border-2 p-3.5 transition-colors space-y-1 ${
                            bizListingMode === 'standalone'
                              ? 'border-[#08141E] bg-[#FAF9F5]'
                              : 'border-[#E2E0D4] bg-white hover:border-[#B8B4A2]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-extrabold uppercase tracking-wider text-[#08141E]">
                              Standalone (No Profile Link)
                            </span>
                            {bizListingMode === 'standalone' && (
                              <span className="px-2 py-0.5 rounded bg-[#EDE722] text-[#08141E] text-[10px] font-extrabold uppercase">
                                Selected
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-[#5A606B] leading-relaxed">
                            Ideal for client sites, SEO citations, or single entries. Never creates or links a Business Profile, and hides your name &amp; other listings.
                          </p>
                        </button>

                        <button
                          type="button"
                          onClick={() => setBizListingMode('profile')}
                          className={`text-left rounded-xl border-2 p-3.5 transition-colors space-y-1 ${
                            bizListingMode === 'profile'
                              ? 'border-[#08141E] bg-[#FAF9F5]'
                              : 'border-[#E2E0D4] bg-white hover:border-[#B8B4A2]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-extrabold uppercase tracking-wider text-[#08141E]">
                              Link to My Business Profile
                            </span>
                            {bizListingMode === 'profile' && (
                              <span className="px-2 py-0.5 rounded bg-[#16B59C] text-[#08141E] text-[10px] font-extrabold uppercase">
                                Selected
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-[#5A606B] leading-relaxed">
                            Displays your Business Profile bio and groups all your profile-linked locations together publicly.
                          </p>
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
                        <div className="sm:col-span-7 space-y-1.5">
                          <label
                            htmlFor="biz-name-input"
                            className="block text-xs font-bold uppercase tracking-wider text-[#3B424C]"
                          >
                            Business Name *
                          </label>
                          <input
                            id="biz-name-input"
                            type="text"
                            required
                            maxLength={VALIDATION_LIMITS.ITEM_NAME_MAX}
                            value={bizName}
                            onChange={(e) => setBizName(e.target.value)}
                            placeholder="e.g. Gas Busters LTD"
                            className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-[#D6D3C4] bg-[#FAF9F5] text-sm font-medium text-[#0B1219] focus:outline-none focus:border-[#0B1219] focus:bg-white"
                          />
                        </div>

                        <div className="sm:col-span-5 space-y-1.5">
                          <label
                            htmlFor="biz-cat-select"
                            className="block text-xs font-bold uppercase tracking-wider text-[#3B424C]"
                          >
                            Category *
                          </label>
                          <select
                            id="biz-cat-select"
                            value={bizCategory}
                            onChange={(e) => setBizCategory(e.target.value as BusinessCategory)}
                            className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-[#D6D3C4] bg-[#FAF9F5] text-sm font-medium text-[#0B1219] focus:outline-none focus:border-[#0B1219] focus:bg-white"
                          >
                            {effectiveBizCategoryOptions.map((cat) => (
                              <option key={cat} value={cat}>
                                {cat}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      {/* Category Services Picker + Custom Service Tags */}
                      <div className="rounded-xl border border-[#DFDDD0] bg-[#FAF9F5] p-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <Wrench
                              className="w-4 h-4 text-[#0E948C] shrink-0"
                              aria-hidden="true"
                            />
                            <span className="text-xs font-bold uppercase tracking-wider text-[#3B424C]">
                              Services Offered ({bizCategory})
                            </span>
                          </div>
                          <span className="text-[11px] font-bold text-[#5A606B] tabular-nums">
                            {bizServices.length}/{VALIDATION_LIMITS.BUSINESS_MAX_SERVICES}{' '}
                            selected
                          </span>
                        </div>

                        {categoryServiceOptions.length > 0 && (
                          <div className="space-y-1.5">
                            <div className="text-[11px] font-semibold text-[#5A606B]">
                              Pick services under {bizCategory} (tap to select):
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {categoryServiceOptions.map((srv) => {
                                const isSelected = bizServices.some(
                                  (s) => s.toLowerCase() === srv.toLowerCase()
                                );
                                return (
                                  <button
                                    key={srv}
                                    type="button"
                                    onClick={() => toggleBizService(srv)}
                                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                                      isSelected
                                        ? 'bg-[#08141E] text-[#EDE722] border-[#08141E]'
                                        : 'bg-white text-[#26323F] border-[#D6D3C4] hover:border-[#08141E]'
                                    }`}
                                  >
                                    {isSelected ? (
                                      <Check className="w-3 h-3 shrink-0" aria-hidden="true" />
                                    ) : (
                                      <Plus className="w-3 h-3 text-[#0E948C] shrink-0" aria-hidden="true" />
                                    )}
                                    <span>{srv}</span>
                                  </button>
                                );
                              })}
                            </div>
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
                            placeholder={`Add custom ${bizCategory} service (e.g. Emergency Repair)...`}
                            className="flex-1 min-w-0 min-h-[38px] px-3 py-1.5 rounded-lg border border-[#D6D3C4] bg-white text-xs font-medium text-[#0B1219] focus:outline-none focus:border-[#0B1219]"
                          />
                          <button
                            type="button"
                            onClick={handleAddCustomService}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#EDE722] text-[#08141E] text-xs font-extrabold uppercase tracking-wider hover:bg-[#F5F049] shrink-0"
                          >
                            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Add Service</span>
                          </button>
                        </div>

                        {bizServices.length > 0 && (
                          <div className="pt-2 border-t border-[#E5E3D8] flex flex-wrap gap-1.5">
                            {bizServices.map((srv) => (
                              <span
                                key={srv}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white border border-[#D6D3C4] text-[11px] font-bold text-[#08141E]"
                              >
                                <span>{srv}</span>
                                <button
                                  type="button"
                                  onClick={() => toggleBizService(srv)}
                                  aria-label={`Remove service ${srv}`}
                                  className="text-[#E63928] hover:text-[#08141E]"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="space-y-1.5">
                        <label
                          htmlFor="biz-desc-input"
                          className="block text-xs font-bold uppercase tracking-wider text-[#3B424C]"
                        >
                          Full Business Description
                        </label>
                        <textarea
                          id="biz-desc-input"
                          rows={3}
                          maxLength={VALIDATION_LIMITS.BUSINESS_DESCRIPTION_MAX}
                          value={bizDescription}
                          onChange={(e) => setBizDescription(e.target.value)}
                          placeholder="Services offered, certifications, service area, specialties..."
                          className="w-full px-3.5 py-2.5 rounded-lg border border-[#D6D3C4] bg-[#FAF9F5] text-sm text-[#0B1219] focus:outline-none focus:border-[#0B1219] focus:bg-white"
                        />
                      </div>

                      {/* Address + Interactive Leaflet Map Pin */}
                      <div className="pt-2 border-t border-[#F0EFE7]">
                        <BusinessMapPicker
                          address={bizAddress}
                          city={bizCity}
                          lat={bizLat}
                          lng={bizLng}
                          onChange={(next) => {
                            setBizAddress(next.address);
                            setBizCity(next.city);
                            setBizLat(next.lat);
                            setBizLng(next.lng);
                          }}
                        />
                      </div>

                      {/* Contact Info */}
                      <div className="pt-2 border-t border-[#F0EFE7] space-y-4">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div className="space-y-0.5">
                            <div className="text-xs font-bold uppercase tracking-wider text-[#3B424C]">
                              Business Contact &amp; Duplicate Check
                            </div>
                            <p className="text-[11px] text-[#5A606B]">
                              Checked automatically before saving using email and phone/WhatsApp (never by name).
                            </p>
                          </div>
                          <button
                            type="button"
                            disabled={checkingDuplicates || savingBiz}
                            onClick={() => void handleCheckDuplicates()}
                            className="inline-flex items-center justify-center gap-1.5 min-h-[36px] px-3.5 py-1.5 rounded-lg border border-[#08141E] bg-[#FAF9F5] hover:bg-[#EDE722] text-[#08141E] text-xs font-extrabold uppercase tracking-wider transition-colors whitespace-nowrap disabled:opacity-60 self-start sm:self-auto"
                          >
                            {checkingDuplicates ? (
                              <>
                                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                                <span>Checking...</span>
                              </>
                            ) : (
                              <>
                                <Search className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Check Email / Number</span>
                              </>
                            )}
                          </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div className="space-y-1.5">
                            <label
                              htmlFor="biz-phone-input"
                              className="block text-xs font-bold uppercase tracking-wider text-[#3B424C]"
                            >
                              Business Phone
                            </label>
                            <input
                              id="biz-phone-input"
                              type="tel"
                              maxLength={VALIDATION_LIMITS.BUSINESS_PHONE_MAX}
                              value={bizPhone}
                              onChange={(e) => {
                                setBizPhone(e.target.value);
                                setDuplicateMatches([]);
                                setDuplicateCheckClearMsg(null);
                              }}
                              placeholder="+1 (555) 987-6543"
                              className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-[#D6D3C4] bg-[#FAF9F5] text-sm text-[#0B1219] focus:outline-none focus:border-[#0B1219] focus:bg-white"
                            />
                          </div>

                          <div className="space-y-1.5">
                            <label
                              htmlFor="biz-email-input"
                              className="block text-xs font-bold uppercase tracking-wider text-[#3B424C]"
                            >
                              Business Email
                            </label>
                            <input
                              id="biz-email-input"
                              type="email"
                              maxLength={VALIDATION_LIMITS.BUSINESS_EMAIL_MAX}
                              value={bizEmail}
                              onChange={(e) => {
                                setBizEmail(e.target.value);
                                setDuplicateMatches([]);
                                setDuplicateCheckClearMsg(null);
                              }}
                              placeholder="hello@gasbusters.co"
                              className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-[#D6D3C4] bg-[#FAF9F5] text-sm text-[#0B1219] focus:outline-none focus:border-[#0B1219] focus:bg-white"
                            />
                          </div>

                          <div className="space-y-1.5">
                            <label
                              htmlFor="biz-website-input"
                              className="block text-xs font-bold uppercase tracking-wider text-[#3B424C]"
                            >
                              Primary Website URL
                            </label>
                            <input
                              id="biz-website-input"
                              type="text"
                              maxLength={VALIDATION_LIMITS.BUSINESS_WEBSITE_MAX}
                              value={bizWebsite}
                              onChange={(e) => setBizWebsite(e.target.value)}
                              placeholder="https://gasbusters.co"
                              className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-[#D6D3C4] bg-[#FAF9F5] text-sm text-[#0B1219] focus:outline-none focus:border-[#0B1219] focus:bg-white"
                            />
                          </div>

                          <div className="space-y-1.5">
                            <label
                              htmlFor="biz-whatsapp-input"
                              className="block text-xs font-bold uppercase tracking-wider text-[#3B424C]"
                            >
                              WhatsApp Address / Number
                            </label>
                            <input
                              id="biz-whatsapp-input"
                              type="text"
                              maxLength={VALIDATION_LIMITS.BUSINESS_WHATSAPP_MAX}
                              value={bizWhatsapp}
                              onChange={(e) => {
                                setBizWhatsapp(e.target.value);
                                setDuplicateMatches([]);
                                setDuplicateCheckClearMsg(null);
                              }}
                              placeholder="+1 555 987 6543 or https://wa.me/15559876543"
                              className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-[#D6D3C4] bg-[#FAF9F5] text-sm text-[#0B1219] focus:outline-none focus:border-[#0B1219] focus:bg-white"
                            />
                          </div>

                          <div className="sm:col-span-2 space-y-1.5">
                            <label
                              htmlFor="biz-hours-input"
                              className="block text-xs font-bold uppercase tracking-wider text-[#3B424C]"
                            >
                              Opening Hours
                            </label>
                            <input
                              id="biz-hours-input"
                              type="text"
                              maxLength={VALIDATION_LIMITS.BUSINESS_HOURS_MAX}
                              value={bizHours}
                              onChange={(e) => setBizHours(e.target.value)}
                              placeholder="Mon–Sat 8:00 AM – 6:00 PM · 24/7 Emergency"
                              className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-[#D6D3C4] bg-[#FAF9F5] text-sm text-[#0B1219] focus:outline-none focus:border-[#0B1219] focus:bg-white"
                            />
                          </div>
                        </div>

                        {duplicateCheckClearMsg && duplicateMatches.length === 0 && (
                          <div
                            role="status"
                            className="rounded-lg bg-[#148F55]/10 border border-[#148F55]/30 text-[#0B5A34] px-3.5 py-2 text-xs font-semibold"
                          >
                            {duplicateCheckClearMsg}
                          </div>
                        )}
                      </div>

                      {/* Additional Platform Websites (Google, WordPress, Wix, Shopify, Etsy, Blogger...) */}
                      <div className="pt-2 border-t border-[#F0EFE7] space-y-3">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#3B424C]">
                            <Globe className="w-3.5 h-3.5 text-[#1A5CFF]" aria-hidden="true" />
                            <span>
                              Additional Websites &amp; Platforms (Google, WordPress, Wix, Shopify, etc.)
                            </span>
                          </div>
                          <p className="text-[11px] text-[#5A606B]">
                            Add up to {VALIDATION_LIMITS.BUSINESS_MAX_EXTRA_WEBSITES} public website links (e.g. Google Business/Sites, WordPress, Wix, Shopify, Blogger, Etsy).
                          </p>
                        </div>

                        <div className="flex flex-col sm:flex-row gap-2">
                          <select
                            aria-label="Website platform"
                            value={extraPlatformSelect}
                            onChange={(e) => setExtraPlatformSelect(e.target.value)}
                            className="sm:w-44 min-h-[40px] px-3 py-2 rounded-lg border border-[#D6D3C4] bg-[#FAF9F5] text-xs font-bold text-[#0B1219] focus:outline-none focus:border-[#0B1219] focus:bg-white"
                          >
                            {WEBSITE_PLATFORMS.map((plat) => (
                              <option key={plat} value={plat}>
                                {plat}
                              </option>
                            ))}
                          </select>
                          <input
                            type="url"
                            value={extraWebsiteInput}
                            onChange={(e) => setExtraWebsiteInput(e.target.value)}
                            placeholder="https://mybusiness.wordpress.com or https://g.page/..."
                            aria-label="Additional website URL"
                            className="flex-1 min-h-[40px] px-3 py-2 rounded-lg border border-[#D6D3C4] bg-[#FAF9F5] text-xs text-[#0B1219] focus:outline-none focus:border-[#0B1219] focus:bg-white"
                          />
                          <button
                            type="button"
                            onClick={handleAddExtraWebsite}
                            className="min-h-[40px] px-4 rounded-lg bg-[#08141E] text-[#EDE722] text-xs font-extrabold uppercase tracking-wider hover:bg-[#13293F] transition-colors shrink-0"
                          >
                            Add Link
                          </button>
                        </div>

                        {bizAdditionalWebsites.length > 0 && (
                          <div className="flex flex-wrap gap-2">
                            {bizAdditionalWebsites.map((entry) => {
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
                                  <span className="truncate max-w-[220px] text-[#0B1219] font-medium">
                                    {parsed.url.replace(/^https?:\/\//, '')}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setBizAdditionalWebsites((prev) =>
                                        prev.filter((w) => w !== entry)
                                      )
                                    }
                                    aria-label={`Remove ${parsed.platform} link`}
                                    className="text-[#5A606B] hover:text-[#E63928] shrink-0"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      {/* Gated Owner Details (Blurred to Public; Premium Account Required) */}
                      <div className="pt-3 border-t border-[#F0EFE7]">
                        <div className="rounded-xl bg-[#08141E] text-white p-5 space-y-4">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div className="space-y-1">
                              <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#EDE722]">
                                <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Owner Details (Premium-Locked for Public)</span>
                              </div>
                              <p className="text-xs text-slate-300 leading-relaxed">
                                Optional contact details for the business owner. Public visitors see these fields blurred — only you and verified Premium Account members can view them.
                              </p>
                            </div>
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#13293F] border border-white/15 text-[10px] font-extrabold uppercase tracking-wider text-[#16B59C] shrink-0 self-start">
                              <MessageCircle className="w-3 h-3" aria-hidden="true" />
                              <span>Blurred Publicly</span>
                            </span>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                            <div className="space-y-1">
                              <label
                                htmlFor="owner-contact-name"
                                className="block text-[11px] font-bold uppercase tracking-wider text-slate-300"
                              >
                                Owner Name
                              </label>
                              <input
                                id="owner-contact-name"
                                type="text"
                                maxLength={VALIDATION_LIMITS.DISPLAY_NAME_MAX}
                                value={ownerContactName}
                                onChange={(e) => setOwnerContactName(e.target.value)}
                                placeholder="e.g. Rahim Uddin"
                                className="w-full min-h-[40px] px-3 py-2 rounded-lg border border-white/15 bg-[#0D1E2E] text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[#EDE722]"
                              />
                            </div>

                            <div className="space-y-1">
                              <label
                                htmlFor="owner-contact-email"
                                className="block text-[11px] font-bold uppercase tracking-wider text-slate-300"
                              >
                                Owner Email
                              </label>
                              <input
                                id="owner-contact-email"
                                type="email"
                                maxLength={VALIDATION_LIMITS.BUSINESS_EMAIL_MAX}
                                value={ownerContactEmail}
                                onChange={(e) => setOwnerContactEmail(e.target.value)}
                                placeholder="owner@clientdomain.com"
                                className="w-full min-h-[40px] px-3 py-2 rounded-lg border border-white/15 bg-[#0D1E2E] text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[#EDE722]"
                              />
                            </div>

                            <div className="space-y-1">
                              <label
                                htmlFor="owner-contact-phone"
                                className="block text-[11px] font-bold uppercase tracking-wider text-slate-300"
                              >
                                Owner Phone
                              </label>
                              <input
                                id="owner-contact-phone"
                                type="tel"
                                maxLength={VALIDATION_LIMITS.BUSINESS_PHONE_MAX}
                                value={ownerContactPhone}
                                onChange={(e) => setOwnerContactPhone(e.target.value)}
                                placeholder="+1 (555) 234-5678"
                                className="w-full min-h-[40px] px-3 py-2 rounded-lg border border-white/15 bg-[#0D1E2E] text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[#EDE722]"
                              />
                            </div>

                            <div className="space-y-1">
                              <label
                                htmlFor="owner-social-url"
                                className="block text-[11px] font-bold uppercase tracking-wider text-slate-300"
                              >
                                Social Platform Address
                              </label>
                              <input
                                id="owner-social-url"
                                type="url"
                                maxLength={VALIDATION_LIMITS.BUSINESS_SOCIAL_MAX}
                                value={ownerSocialUrl}
                                onChange={(e) => setOwnerSocialUrl(e.target.value)}
                                placeholder="https://facebook.com/ownerpage or linkedin.com/in/..."
                                className="w-full min-h-[40px] px-3 py-2 rounded-lg border border-white/15 bg-[#0D1E2E] text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[#EDE722]"
                              />
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Photos & Videos */}
                      <div className="pt-2 border-t border-[#F0EFE7] grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div className="space-y-3">
                          <label
                            htmlFor="biz-photo-url"
                            className="block text-xs font-bold uppercase tracking-wider text-[#3B424C]"
                          >
                            Photos (up to {VALIDATION_LIMITS.BUSINESS_MAX_PHOTOS} URLs)
                          </label>
                          <div className="flex gap-2">
                            <input
                              id="biz-photo-url"
                              type="url"
                              value={photoInput}
                              onChange={(e) => setPhotoInput(e.target.value)}
                              placeholder="https://example.com/work-photo.jpg"
                              className="flex-1 min-h-[40px] px-3 py-2 rounded-lg border border-[#D6D3C4] bg-[#FAF9F5] text-xs text-[#0B1219] focus:outline-none focus:border-[#0B1219] focus:bg-white"
                            />
                            <button
                              type="button"
                              onClick={handleAddPhotoUrl}
                              className="min-h-[40px] px-3.5 rounded-lg bg-[#0B1219] text-white text-xs font-bold uppercase tracking-wider"
                            >
                              Add
                            </button>
                          </div>
                          {bizPhotos.length > 0 && (
                            <div className="grid grid-cols-3 gap-2">
                              {bizPhotos.map((url, idx) => (
                                <PhotoPreviewTile
                                  key={url}
                                  url={url}
                                  isPrimary={idx === 0}
                                  onPinPrimary={() =>
                                    setBizPhotos((prev) => [
                                      url,
                                      ...prev.filter((p) => p !== url),
                                    ])
                                  }
                                  onRemove={() =>
                                    setBizPhotos((prev) => prev.filter((p) => p !== url))
                                  }
                                />
                              ))}
                            </div>
                          )}
                        </div>

                        <div className="space-y-3">
                          <label
                            htmlFor="biz-video-url"
                            className="block text-xs font-bold uppercase tracking-wider text-[#3B424C]"
                          >
                            Videos (YouTube, Vimeo, or MP4 · up to {VALIDATION_LIMITS.BUSINESS_MAX_VIDEOS})
                          </label>
                          <div className="flex gap-2">
                            <input
                              id="biz-video-url"
                              type="url"
                              value={videoInput}
                              onChange={(e) => setVideoInput(e.target.value)}
                              placeholder="https://youtube.com/watch?v=..."
                              className="flex-1 min-h-[40px] px-3 py-2 rounded-lg border border-[#D6D3C4] bg-[#FAF9F5] text-xs text-[#0B1219] focus:outline-none focus:border-[#0B1219] focus:bg-white"
                            />
                            <button
                              type="button"
                              onClick={handleAddVideoUrl}
                              className="min-h-[40px] px-3.5 rounded-lg bg-[#0B1219] text-white text-xs font-bold uppercase tracking-wider"
                            >
                              Add
                            </button>
                          </div>
                          {bizVideos.length > 0 && (
                            <div className="space-y-1.5">
                              {bizVideos.map((url) => (
                                <div
                                  key={url}
                                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#FAF9F5] border border-[#DFDDD0] text-xs"
                                >
                                  <span className="inline-flex items-center gap-1.5 truncate text-[#0B1219]">
                                    <Film className="w-3.5 h-3.5 text-[#1A5CFF] shrink-0" />
                                    <span className="truncate">{url}</span>
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setBizVideos((prev) => prev.filter((v) => v !== url))
                                    }
                                    aria-label="Remove video"
                                    className="text-[#5A606B] hover:text-[#E63928]"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>

                      <BusinessDuplicateAlert
                        matches={duplicateMatches}
                        currentUserUid={user.uid}
                        onEditExisting={(existingBiz) => loadBusinessIntoForm(existingBiz)}
                      />

                      {bizError && duplicateMatches.length === 0 && (
                        <div
                          role="alert"
                          className="rounded-lg bg-[#E63928]/10 border border-[#E63928]/30 text-[#9E1C10] px-4 py-2.5 text-xs font-semibold"
                        >
                          {bizError}
                        </div>
                      )}

                      <div className="pt-2 border-t border-[#F0EFE7] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <p className="text-xs text-[#5A606B]">
                          Listing is free now (future listings or promotion may require payment). Drafts stay private to you until published.
                        </p>
                        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                          <button
                            type="button"
                            disabled={savingBiz}
                            onClick={() => void handleSaveBusiness('draft')}
                            className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2.5 rounded-lg border border-[#0B1219] text-[#0B1219] text-xs font-bold uppercase tracking-wider hover:bg-[#FAF9F5] transition-colors disabled:opacity-60"
                          >
                            <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Save as Private Draft</span>
                          </button>
                          <button
                            type="button"
                            disabled={savingBiz}
                            onClick={() => void handleSaveBusiness('published')}
                            className="inline-flex items-center gap-1.5 min-h-[44px] px-5 py-2.5 rounded-lg bg-[#EDE722] text-[#0B1219] text-xs font-extrabold uppercase tracking-wider hover:bg-[#F5F049] transition-colors disabled:opacity-60"
                          >
                            <Check className="w-4 h-4" aria-hidden="true" />
                            <span>
                              {savingBiz ? 'Saving...' : 'Publish Business Publicly'}
                            </span>
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Owner's Businesses List */}
                  {myBusinesses.length === 0 ? (
                    <div className="bg-white rounded-2xl border border-[#DFDDD0] p-8 text-center space-y-4">
                      <h3 className="font-display text-2xl font-extrabold italic uppercase text-[#0B1219]">
                        No Businesses Listed Yet
                      </h3>
                      <p className="text-sm text-[#5A606B] max-w-md mx-auto">
                        Create your first business listing (for example, &ldquo;Gas Busters LTD — Plumber&rdquo;). Keep it as a private draft while editing, then publish to make it searchable and reviewable by everyone.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          resetBusinessForm();
                          setBizFormOpen(true);
                        }}
                        className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 rounded-lg bg-[#EDE722] text-[#0B1219] text-xs font-extrabold uppercase tracking-wider hover:bg-[#F5F049]"
                      >
                        <Plus className="w-4 h-4" />
                        <span>Add Your First Business</span>
                      </button>
                    </div>
                  ) : filteredMyBusinesses.length === 0 ? (
                    <div className="bg-white rounded-2xl border border-[#DFDDD0] p-8 text-center space-y-3">
                      <p className="text-sm font-semibold text-[#0B1219]">
                        No {listFilter === 'standalone' ? 'standalone' : 'profile-linked'} businesses yet.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          resetBusinessForm(listFilter === 'all' ? 'standalone' : listFilter);
                          setBizFormOpen(true);
                        }}
                        className="inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-lg bg-[#EDE722] text-[#0B1219] text-xs font-extrabold uppercase tracking-wider hover:bg-[#F5F049]"
                      >
                        <Plus className="w-4 h-4" />
                        <span>
                          Add {listFilter === 'standalone' ? 'Standalone' : 'Profile-Linked'} Business
                        </span>
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {filteredMyBusinesses.map((biz) => {
                        const isPublished = biz.status === 'published';
                        const isStandalone = biz.listingMode === 'standalone';
                        return (
                          <div
                            key={biz.id}
                            className="bg-white rounded-2xl border border-[#DFDDD0] p-4 space-y-3"
                          >
                            <BusinessCard business={biz} showStatus />

                            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#F0EFE7]">
                              <div className="text-xs text-[#5A606B] flex flex-wrap items-center gap-2">
                                <span
                                  className={`px-2 py-0.5 rounded text-[10px] font-extrabold uppercase tracking-wider ${
                                    isStandalone
                                      ? 'bg-[#08141E] text-[#EDE722]'
                                      : 'bg-[#DDF4F1] text-[#0B6D67]'
                                  }`}
                                >
                                  {isStandalone ? 'Standalone · No Profile Link' : 'Linked to Profile'}
                                </span>
                                <span>
                                  {isPublished
                                    ? 'Publicly searchable & open for 1–7 star reviews'
                                    : 'Private draft (only visible to you)'}
                                </span>
                              </div>

                              <div className="flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  disabled={togglingId === biz.id}
                                  onClick={() => void handleTogglePublish(biz)}
                                  className={`inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider transition-colors ${
                                    isPublished
                                      ? 'border border-[#D6D3C4] text-[#0B1219] hover:border-[#0B1219]'
                                      : 'bg-[#148F55] text-white hover:bg-[#0B5A34]'
                                  }`}
                                >
                                  {isPublished ? (
                                    <>
                                      <EyeOff className="w-3.5 h-3.5" />
                                      <span>Move to Draft</span>
                                    </>
                                  ) : (
                                    <>
                                      <Eye className="w-3.5 h-3.5" />
                                      <span>Publish Now</span>
                                    </>
                                  )}
                                </button>

                                <button
                                  type="button"
                                  onClick={() => loadBusinessIntoForm(biz)}
                                  className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-lg border border-[#D6D3C4] text-xs font-bold text-[#0B1219] hover:border-[#0B1219]"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                  <span>
                                    {biz.services.length === 0 ? 'Edit / Add Services' : 'Edit'}
                                  </span>
                                </button>

                                <Link
                                  href={`/businesses/${biz.id}`}
                                  className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-lg bg-[#0B1219] text-[#EDE722] text-xs font-bold uppercase tracking-wider"
                                >
                                  <span>Open Page</span>
                                  <ArrowRight className="w-3.5 h-3.5" />
                                </Link>

                                {biz.reviewCount === 0 &&
                                  (confirmDeleteId === biz.id ? (
                                    <div className="inline-flex items-center gap-1.5">
                                      <button
                                        type="button"
                                        disabled={deletingId === biz.id}
                                        onClick={() => void handleDeleteDraft(biz.id)}
                                        className="min-h-[36px] px-2.5 py-1 rounded-lg bg-[#E63928] text-white text-xs font-bold"
                                      >
                                        {deletingId === biz.id ? '...' : 'Confirm'}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setConfirmDeleteId(null)}
                                        className="min-h-[36px] px-2.5 py-1 rounded-lg border border-[#D6D3C4] text-xs font-bold"
                                      >
                                        Cancel
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteId(biz.id)}
                                      aria-label={`Delete ${biz.name}`}
                                      className="min-h-[36px] px-2.5 py-1.5 rounded-lg border border-[#DFDDD0] text-xs font-bold text-[#5A606B] hover:border-[#E63928] hover:text-[#E63928]"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  ))}
                              </div>
                            </div>
                          </div>
                        );
                      })}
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
