'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  Clock,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  Globe,
  Image as ImageIcon,
  Lock,
  LogIn,
  Mail,
  MapPin,
  MessageCircle,
  MessageSquare,
  Phone,
  Pin,
  Share2,
  ShieldCheck,
  Trash2,
  UserCheck,
  Wrench,
} from 'lucide-react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '@/lib/firebase';
import {
  deleteBusinessPhoto,
  deleteOwnReview,
  mapBusinessDoc,
  mapBusinessOwnerContactDoc,
  mapBusinessProfileDoc,
  pinBusinessPrimaryPhoto,
  setBusinessPublishStatus,
  submitOrUpdateReview,
} from '@/lib/reviews-service';
import {
  formatWhatsAppHref,
  getVideoEmbedInfo,
  parsePlatformWebsiteEntry,
  sanitizeExternalUrl,
} from '@/lib/geo';
import {
  getBusinessCategoryTheme,
  VALIDATION_LIMITS,
  type BusinessListing,
  type BusinessOwnerContact,
  type BusinessProfile,
} from '@/lib/types';
import { useFirebase } from './FirebaseProvider';
import { SiteHeader } from './SiteHeader';
import { SiteFooter } from './SiteFooter';
import { BusinessCategoryIcon } from './BusinessCategoryIcon';
import { BusinessLocationMap } from './BusinessLocationMap';
import { StarDisplay, StarInput } from './StarRating';

const STAR_BUCKETS = [7, 6, 5, 4, 3, 2, 1] as const;

function formatDate(ms: number): string {
  try {
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }).format(new Date(ms));
  } catch {
    return '';
  }
}

function BusinessHeroAvatar({
  url,
  name,
  category,
  gradient,
}: {
  url: string;
  name: string;
  category: string;
  gradient: string;
}) {
  const [failed, setFailed] = useState(false);

  if (url && !failed) {
    return (
      <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-xl overflow-hidden border-2 border-[#EDE722]/75 bg-[#08141E] shrink-0 shadow-sm">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={url}
          alt={`${name} profile photo`}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  return (
    <span
      className={`w-12 h-12 rounded-xl bg-gradient-to-br ${gradient} text-white flex items-center justify-center shrink-0`}
    >
      <BusinessCategoryIcon category={category} className="w-6 h-6" />
    </span>
  );
}

function BusinessPhotoItem({
  url,
  alt,
  isPrimary,
  canManage,
  isPinning,
  isDeleting,
  isBusy,
  onPinPrimary,
  onDelete,
}: {
  url: string;
  alt: string;
  isPrimary: boolean;
  canManage: boolean;
  isPinning: boolean;
  isDeleting: boolean;
  isBusy: boolean;
  onPinPrimary: () => void;
  onDelete: () => void;
}) {
  const [failed, setFailed] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);

  return (
    <div
      className={`relative h-48 rounded-xl overflow-hidden border bg-[#FAF9F5] transition-colors ${
        canManage && isPrimary
          ? 'border-[#08141E] ring-2 ring-[#EDE722]'
          : 'border-[#DFDDD0] hover:border-[#0B1219]'
      }`}
    >
      {failed ? (
        <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center text-xs text-[#5A606B]">
          <ImageIcon className="w-6 h-6 mb-1.5 text-[#8A8778]" aria-hidden="true" />
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="underline font-semibold text-[#1A5CFF] truncate max-w-full"
          >
            Open Photo Link
          </a>
        </div>
      ) : (
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`View ${alt} in new tab`}
          className="block w-full h-full"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={url}
            alt={alt}
            referrerPolicy="no-referrer"
            onError={() => setFailed(true)}
            className="w-full h-full object-cover"
          />
        </a>
      )}

      {canManage && (
        <div className="absolute top-2.5 right-2.5 z-10 flex items-center gap-1.5">
          {confirmRemove ? (
            <div className="flex items-center gap-1 rounded-md bg-[#08141E]/95 border border-[#E63928] p-1 shadow-sm">
              <button
                type="button"
                disabled={isBusy}
                onClick={onDelete}
                className="min-h-[26px] px-2 py-0.5 rounded bg-[#E63928] hover:bg-[#C92D1E] text-white text-[10px] font-extrabold uppercase tracking-wider transition-colors disabled:opacity-60"
              >
                {isDeleting ? 'Deleting...' : 'Delete'}
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => setConfirmRemove(false)}
                className="min-h-[26px] px-2 py-0.5 rounded bg-white/15 hover:bg-white/25 text-white text-[10px] font-bold uppercase tracking-wider transition-colors disabled:opacity-60"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => setConfirmRemove(true)}
              aria-label={`Delete ${alt}`}
              className="inline-flex items-center gap-1 min-h-[28px] px-2.5 py-1 rounded-md bg-[#08141E]/85 hover:bg-[#E63928] text-white border border-white/20 text-[10px] font-extrabold uppercase tracking-wider shadow-xs transition-colors disabled:opacity-60"
            >
              <Trash2 className="w-3 h-3" aria-hidden="true" />
              <span>Delete</span>
            </button>
          )}
        </div>
      )}

      {canManage && (
        <div className="absolute inset-x-0 bottom-0 p-2.5 bg-gradient-to-t from-[#08141E]/90 via-[#08141E]/45 to-transparent flex items-center justify-between gap-2 pointer-events-none">
          {isPrimary ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#EDE722] text-[#08141E] text-[10px] font-extrabold uppercase tracking-wider shadow-xs pointer-events-auto">
              <Pin className="w-3 h-3" aria-hidden="true" />
              <span>Pinned · Profile Photo</span>
            </span>
          ) : (
            <button
              type="button"
              disabled={isBusy}
              onClick={onPinPrimary}
              className="inline-flex items-center gap-1.5 min-h-[30px] px-2.5 py-1 rounded-md bg-[#08141E]/90 hover:bg-[#EDE722] text-white hover:text-[#08141E] border border-white/25 text-[10px] font-extrabold uppercase tracking-wider shadow-xs transition-colors disabled:opacity-60 pointer-events-auto"
            >
              <Pin className="w-3 h-3" aria-hidden="true" />
              <span>{isPinning ? 'Pinning...' : 'Pin as Profile Photo'}</span>
            </button>
          )}

          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Open full photo"
            className="w-7 h-7 rounded-md bg-[#08141E]/85 text-white hover:text-[#EDE722] border border-white/20 flex items-center justify-center pointer-events-auto shrink-0"
          >
            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
          </a>
        </div>
      )}
    </div>
  );
}

export function BusinessDetailView({ businessId }: { businessId: string }) {
  const {
    user,
    authReady,
    authBusy,
    isAdmin,
    signInWithGoogle,
    businesses,
    myBusinesses,
    isPremiumAccount,
    reviews,
    loadingData,
  } = useFirebase();

  const contextBusiness = useMemo(
    () =>
      myBusinesses.find((b) => b.id === businessId) ??
      businesses.find((b) => b.id === businessId) ??
      null,
    [myBusinesses, businesses, businessId]
  );

  const [directBusiness, setDirectBusiness] = useState<BusinessListing | null>(null);
  const [directChecked, setDirectChecked] = useState(false);

  useEffect(() => {
    if (!authReady || !businessId || contextBusiness) return;

    const bizRef = doc(db, 'businesses', businessId);
    const unsub = onSnapshot(
      bizRef,
      (snap) => {
        if (snap.exists()) {
          setDirectBusiness(mapBusinessDoc(snap.id, snap.data()));
        } else {
          setDirectBusiness(null);
        }
        setDirectChecked(true);
      },
      () => {
        setDirectBusiness(null);
        setDirectChecked(true);
      }
    );
    return () => unsub();
  }, [authReady, businessId, contextBusiness]);

  const business = contextBusiness ?? directBusiness;
  const isResolved = Boolean(contextBusiness) || directChecked;

  const [ownerProfile, setOwnerProfile] = useState<BusinessProfile | null>(null);
  const [ownerContactRecord, setOwnerContactRecord] = useState<{
    businessId: string;
    data: BusinessOwnerContact;
  } | null>(null);

  const isStandalone = business?.listingMode === 'standalone' || !business?.profileId;
  const canViewOwnerContact = Boolean(
    business?.hasOwnerContact &&
      user &&
      (user.uid === business.ownerUid || isPremiumAccount)
  );

  useEffect(() => {
    if (!authReady || !business || isStandalone || !business.profileId) return;
    const profileRef = doc(db, 'businessProfiles', business.profileId);
    const unsub = onSnapshot(
      profileRef,
      (snap) => {
        if (snap.exists()) {
          setOwnerProfile(mapBusinessProfileDoc(snap.id, snap.data()));
        }
      },
      (error) => {
        try {
          handleFirestoreError(
            error,
            OperationType.GET,
            `businessProfiles/${business.profileId}`
          );
        } catch (wrapped) {
          console.error(wrapped);
        }
      }
    );
    return () => unsub();
  }, [authReady, business, isStandalone]);

  useEffect(() => {
    if (!authReady || !business?.id || !canViewOwnerContact) return;
    const contactRef = doc(db, 'businessOwnerContacts', business.id);
    const unsub = onSnapshot(
      contactRef,
      (snap) => {
        if (snap.exists()) {
          setOwnerContactRecord({
            businessId: business.id,
            data: mapBusinessOwnerContactDoc(snap.id, snap.data()),
          });
        } else {
          setOwnerContactRecord(null);
        }
      },
      () => {
        setOwnerContactRecord(null);
      }
    );
    return () => unsub();
  }, [authReady, business?.id, canViewOwnerContact]);

  const otherProfileBusinesses = useMemo(() => {
    if (!business || isStandalone || !business.profileId) return [];
    return businesses.filter(
      (b) =>
        b.listingMode !== 'standalone' &&
        b.profileId === business.profileId &&
        b.id !== business.id
    );
  }, [businesses, business, isStandalone]);

  const bizReviews = useMemo(() => {
    return reviews
      .filter(
        (r) =>
          r.targetType === 'business' &&
          (r.targetId === businessId || r.itemId === businessId)
      )
      .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  }, [reviews, businessId]);

  const myExistingReview = useMemo(() => {
    if (!user) return null;
    return bizReviews.find((r) => r.userId === user.uid) ?? null;
  }, [bizReviews, user]);

  const [draftRating, setDraftRating] = useState<number | null>(null);
  const [draftText, setDraftText] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [togglingPublish, setTogglingPublish] = useState(false);
  const [pinningPhotoUrl, setPinningPhotoUrl] = useState<string | null>(null);
  const [deletingPhotoUrl, setDeletingPhotoUrl] = useState<string | null>(null);
  const [photoNotice, setPhotoNotice] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const rating = draftRating ?? myExistingReview?.rating ?? 6;
  const text = draftText ?? myExistingReview?.text ?? '';

  const distribution = useMemo(() => {
    const counts: Record<number, number> = { 7: 0, 6: 0, 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
    for (const r of bizReviews) {
      if (r.rating >= 1 && r.rating <= 7) {
        counts[r.rating] = (counts[r.rating] || 0) + 1;
      }
    }
    return counts;
  }, [bizReviews]);

  const handleTogglePublish = async () => {
    if (!business) return;
    setTogglingPublish(true);
    try {
      await setBusinessPublishStatus({
        businessId: business.id,
        status: business.status === 'published' ? 'draft' : 'published',
      });
    } finally {
      setTogglingPublish(false);
    }
  };

  const handlePinPrimaryPhoto = async (targetPhotoUrl: string) => {
    if (!business || !user) return;
    setPinningPhotoUrl(targetPhotoUrl);
    setPhotoNotice(null);
    setPhotoError(null);
    try {
      await pinBusinessPrimaryPhoto({
        businessId: business.id,
        currentPhotos: business.photos,
        targetPhotoUrl,
      });
      setPhotoNotice('Pinned as primary profile photo.');
    } catch (err) {
      setPhotoError(
        err instanceof Error ? err.message : 'Unable to update primary photo.'
      );
    } finally {
      setPinningPhotoUrl(null);
    }
  };

  const handleDeletePhoto = async (targetPhotoUrl: string) => {
    if (!business || !user) return;
    setDeletingPhotoUrl(targetPhotoUrl);
    setPhotoNotice(null);
    setPhotoError(null);
    try {
      await deleteBusinessPhoto({
        businessId: business.id,
        currentPhotos: business.photos,
        targetPhotoUrl,
      });
      setPhotoNotice('Photo removed from business listing.');
    } catch (err) {
      setPhotoError(
        err instanceof Error ? err.message : 'Unable to delete photo.'
      );
    } finally {
      setDeletingPhotoUrl(null);
    }
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!business || business.status !== 'published') return;
    setErrorMsg(null);
    setFeedbackMsg(null);

    if (!user) {
      await signInWithGoogle();
      return;
    }

    setSubmitting(true);
    try {
      const mode = await submitOrUpdateReview({
        user,
        targetType: 'business',
        targetId: business.id,
        rating,
        text,
      });
      setDraftRating(null);
      setDraftText(null);
      setFeedbackMsg(
        mode === 'updated'
          ? 'Your existing review has been updated.'
          : 'Your review is now live on this business page.'
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Could not save your review. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteReview = async () => {
    if (!user || !business) return;
    setDeleting(true);
    setErrorMsg(null);
    setFeedbackMsg(null);
    try {
      await deleteOwnReview({
        user,
        targetType: 'business',
        targetId: business.id,
      });
      setConfirmDelete(false);
      setDraftRating(null);
      setDraftText(null);
      setFeedbackMsg('Your review has been removed.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to delete review.');
    } finally {
      setDeleting(false);
    }
  };

  if (loadingData || (!business && !isResolved)) {
    return (
      <div className="min-h-screen flex flex-col">
        <SiteHeader />
        <main className="flex-1 contour-light-bg py-12">
          <div className="max-w-[1120px] mx-auto px-4 sm:px-6 space-y-6">
            <div className="h-60 rounded-2xl bg-[#0B1219]/10 animate-pulse" />
            <div className="h-64 rounded-2xl bg-white border border-[#DFDDD0] animate-pulse" />
          </div>
        </main>
        <SiteFooter />
      </div>
    );
  }

  if (!business) {
    return (
      <div className="min-h-screen flex flex-col">
        <SiteHeader />
        <main className="flex-1 contour-light-bg py-16">
          <div className="max-w-[680px] mx-auto px-4 sm:px-6">
            <div className="bg-white rounded-2xl border border-[#DFDDD0] p-8 text-center space-y-4">
              <h1 className="font-display text-4xl font-extrabold italic uppercase text-[#0B1219]">
                Business Not Found or Private Draft
              </h1>
              <p className="text-sm text-[#5A606B]">
                This business either does not exist or has not been published publicly by its owner yet.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3">
                <Link
                  href="/businesses"
                  className="inline-flex items-center gap-2 min-h-[44px] px-6 py-2.5 rounded-lg bg-[#EDE722] text-[#0B1219] text-xs font-extrabold uppercase tracking-wider hover:bg-[#F5F049]"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Browse Businesses</span>
                </Link>
                <Link
                  href="/profile"
                  className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 rounded-lg border border-[#0B1219] text-xs font-bold uppercase tracking-wider text-[#0B1219]"
                >
                  <span>My Business Profile</span>
                </Link>
              </div>
            </div>
          </div>
        </main>
        <SiteFooter />
      </div>
    );
  }

  const theme = getBusinessCategoryTheme(business.category);
  const isOwner = Boolean(user && user.uid === business.ownerUid);
  const canManagePhotos = Boolean(isOwner || isAdmin);
  const primaryPhoto = sanitizeExternalUrl(business.photos[0] || '');
  const isPublished = business.status === 'published';
  const totalCount = business.reviewCount;
  const displayAvg = totalCount > 0 ? business.averageRating.toFixed(1) : '—';
  const safeWebsite = sanitizeExternalUrl(business.website);
  const whatsappHref = formatWhatsAppHref(business.whatsappAddress);
  const parsedAdditionalWebsites = business.additionalWebsites
    .map(parsePlatformWebsiteEntry)
    .filter((entry): entry is { platform: string; url: string } => Boolean(entry));
  const visibleOwnerContact =
    canViewOwnerContact && ownerContactRecord?.businessId === business.id
      ? ownerContactRecord.data
      : null;
  const safeOwnerSocial = visibleOwnerContact
    ? sanitizeExternalUrl(visibleOwnerContact.ownerSocialUrl)
    : '';

  return (
    <div className="min-h-screen flex flex-col">
      <SiteHeader />

      <main className="flex-1">
        {/* Owner Draft Notice Strip */}
        {!isPublished && isOwner && (
          <div className="bg-[#EDE722] text-[#0B1219] border-b border-[#D8D219]">
            <div className="max-w-[1120px] mx-auto px-4 sm:px-6 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider">
                <EyeOff className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>
                  Private Draft — Only you can view this page. Publish when ready so everyone can discover and review it.
                </span>
              </div>
              <button
                type="button"
                disabled={togglingPublish}
                onClick={() => void handleTogglePublish()}
                className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-4 py-1.5 rounded-lg bg-[#0B1219] text-[#EDE722] text-xs font-extrabold uppercase tracking-wider whitespace-nowrap shrink-0"
              >
                <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{togglingPublish ? 'Publishing...' : 'Publish Business Now'}</span>
              </button>
            </div>
          </div>
        )}

        {/* DARK HERO SUMMARY */}
        <section className="contour-dark-bg text-white py-8 sm:py-12">
          <div className="max-w-[1120px] mx-auto px-4 sm:px-6 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Link
                href="/businesses"
                className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-300 hover:text-[#EDE722] transition-colors"
              >
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                <span>Back to Find Businesses</span>
              </Link>

              {isOwner && (
                <div className="flex items-center gap-2">
                  <Link
                    href={`/profile?edit=${business.id}`}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-white/20 text-xs font-bold uppercase tracking-wider text-white hover:border-[#EDE722] hover:text-[#EDE722] transition-colors"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Edit Listing</span>
                  </Link>
                  {isPublished && (
                    <button
                      type="button"
                      disabled={togglingPublish}
                      onClick={() => void handleTogglePublish()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-white/20 text-xs font-bold uppercase tracking-wider text-slate-300 hover:border-[#EDE722]"
                    >
                      <EyeOff className="w-3.5 h-3.5" />
                      <span>{togglingPublish ? '...' : 'Unpublish'}</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              <div className="lg:col-span-7 bg-[#121C26] border border-white/15 rounded-2xl p-6 sm:p-8 flex flex-col justify-between gap-6">
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center gap-3.5">
                    <BusinessHeroAvatar
                      key={primaryPhoto || 'fallback'}
                      url={primaryPhoto}
                      name={business.name}
                      category={business.category}
                      gradient={theme.gradient}
                    />
                    <div className="space-y-0.5">
                      <div className="text-xs font-bold uppercase tracking-wider text-slate-300">
                        {business.category} <span aria-hidden="true">·</span>{' '}
                        <span className={isPublished ? 'text-[#EDE722]' : 'text-[#FF6A2B]'}>
                          {isPublished ? 'Published Public Business' : 'Private Draft'}
                        </span>
                      </div>
                      {primaryPhoto && (
                        <div className="text-[11px] font-semibold text-slate-400">
                          Primary Profile Photo Active
                        </div>
                      )}
                    </div>
                  </div>

                  <h1 className="font-display text-4xl sm:text-5xl font-extrabold italic uppercase leading-[0.95] tracking-tight text-white [text-wrap:balance]">
                    {business.name}
                  </h1>

                  <div className="flex items-start gap-2 text-sm text-slate-200">
                    <MapPin className="w-4 h-4 text-[#EDE722] shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{business.address}</span>
                  </div>

                  {business.services.length > 0 && (
                    <div className="space-y-2 pt-1">
                      <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#EDE722]">
                        <Wrench className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Services Offered</span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {business.services.map((service) => (
                          <span
                            key={service}
                            className="inline-flex items-center px-2.5 py-1 rounded-md bg-white/10 border border-white/15 text-xs font-bold text-slate-100"
                          >
                            {service}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {business.description && (
                    <p className="text-sm sm:text-base text-slate-300 leading-relaxed whitespace-pre-wrap">
                      {business.description}
                    </p>
                  )}
                </div>

                <div className="pt-4 border-t border-white/10 text-xs text-slate-400 flex flex-wrap items-center gap-3">
                  <span>
                    {isStandalone
                      ? 'Independent Directory Listing'
                      : `Managed by ${ownerProfile?.displayName || business.ownerName}`}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="uppercase">{business.listingTier} Tier</span>
                  <span aria-hidden="true">·</span>
                  <span>Listed {formatDate(business.createdAtMs)}</span>
                </div>
              </div>

              {/* Right 1-7 Star Scoreboard */}
              <div className="lg:col-span-5 bg-[#121C26] border border-white/15 rounded-2xl p-6 sm:p-8 flex flex-col justify-between gap-6">
                <div className="flex items-start justify-between gap-4">
                  <div className="space-y-2">
                    <div className="text-[11px] font-bold uppercase tracking-widest text-[#EDE722]">
                      Customer Rating (1–7)
                    </div>
                    <div className="flex items-baseline gap-2">
                      <span className="text-5xl sm:text-6xl font-extrabold tabular-nums text-white">
                        {displayAvg}
                      </span>
                      <span className="text-lg font-bold text-slate-400">/ 7</span>
                    </div>
                    <StarDisplay
                      rating={totalCount > 0 ? business.averageRating : 0}
                      size="md"
                      variant="dark"
                    />
                  </div>

                  <div className="text-right">
                    <div className="text-2xl font-extrabold tabular-nums text-[#EDE722]">
                      {totalCount}
                    </div>
                    <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                      {totalCount === 1 ? 'Total Review' : 'Total Reviews'}
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5 pt-2 border-t border-white/10">
                  {STAR_BUCKETS.map((star) => {
                    const count = distribution[star] || 0;
                    const pct = totalCount > 0 ? Math.round((count / totalCount) * 100) : 0;
                    return (
                      <div key={star} className="flex items-center gap-3 text-xs">
                        <span className="w-7 font-bold tabular-nums text-slate-300">
                          {star}★
                        </span>
                        <div className="flex-1 h-2 rounded-full bg-white/10 overflow-hidden">
                          <div
                            className="h-full bg-[#EDE722] rounded-full transition-all duration-200"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <span className="w-8 text-right font-bold tabular-nums text-slate-400">
                          {count}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* FULL BUSINESS DETAILS: MEDIA, MAP, CONTACT, OWNER PROFILE */}
        <section className="contour-light-bg py-10 sm:py-14 border-b border-[#E5E3D8]">
          <div className="max-w-[1120px] mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Left 7 cols: Photos, Videos & Interactive Map */}
            <div className="lg:col-span-7 space-y-6">
              {business.photos.length > 0 && (
                <div className="bg-white rounded-2xl border border-[#DFDDD0] p-6 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <h2 className="font-display text-2xl font-extrabold italic uppercase text-[#0B1219]">
                      Photos ({business.photos.length})
                    </h2>
                    {canManagePhotos && (
                      <span className="text-[11px] font-semibold text-[#5A606B] flex items-center gap-1.5">
                        <Pin className="w-3.5 h-3.5 text-[#0E948C] shrink-0" aria-hidden="true" />
                        <span>Pin a photo as the profile photo or delete unwanted photos</span>
                      </span>
                    )}
                  </div>

                  {photoNotice && (
                    <div
                      role="status"
                      className="rounded-lg bg-[#148F55]/10 border border-[#148F55]/30 px-3.5 py-2 text-xs font-semibold text-[#0B5A34]"
                    >
                      {photoNotice}
                    </div>
                  )}
                  {photoError && (
                    <div
                      role="alert"
                      className="rounded-lg bg-[#E63928]/10 border border-[#E63928]/30 px-3.5 py-2 text-xs font-semibold text-[#9E1C10]"
                    >
                      {photoError}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {business.photos.map((url, idx) => (
                      <BusinessPhotoItem
                        key={url}
                        url={url}
                        alt={`${business.name} photo ${idx + 1}`}
                        isPrimary={idx === 0}
                        canManage={canManagePhotos}
                        isPinning={pinningPhotoUrl === url}
                        isDeleting={deletingPhotoUrl === url}
                        isBusy={Boolean(pinningPhotoUrl || deletingPhotoUrl)}
                        onPinPrimary={() => void handlePinPrimaryPhoto(url)}
                        onDelete={() => void handleDeletePhoto(url)}
                      />
                    ))}
                  </div>
                </div>
              )}

              {business.videos.length > 0 && (
                <div className="bg-white rounded-2xl border border-[#DFDDD0] p-6 space-y-4">
                  <h2 className="font-display text-2xl font-extrabold italic uppercase text-[#0B1219]">
                    Videos ({business.videos.length})
                  </h2>
                  <div className="space-y-4">
                    {business.videos.map((rawUrl) => {
                      const info = getVideoEmbedInfo(rawUrl);
                      if (!info) return null;
                      return (
                        <div
                          key={rawUrl}
                          className="rounded-xl overflow-hidden border border-[#DFDDD0] bg-[#0B1219]"
                        >
                          {info.kind === 'direct' ? (
                            <video
                              src={info.src}
                              controls
                              className="w-full max-h-[360px]"
                            />
                          ) : (
                            <div className="aspect-video w-full">
                              <iframe
                                src={info.src}
                                title={`${business.name} video`}
                                className="w-full h-full"
                                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                                allowFullScreen
                              />
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="bg-white rounded-2xl border border-[#DFDDD0] p-6 space-y-4">
                <div className="space-y-1">
                  <div className="text-xs font-bold uppercase tracking-wider text-[#1A5CFF]">
                    Location &amp; Pin
                  </div>
                  <h2 className="font-display text-2xl font-extrabold italic uppercase text-[#0B1219]">
                    Find {business.name}
                  </h2>
                </div>
                <BusinessLocationMap
                  name={business.name}
                  address={business.address}
                  lat={business.lat}
                  lng={business.lng}
                />
              </div>
            </div>

            {/* Right 5 cols: Contact Info + Owning Profile */}
            <div className="lg:col-span-5 space-y-6">
              <div className="bg-white rounded-2xl border border-[#DFDDD0] p-6 space-y-4">
                <h2 className="font-display text-2xl font-extrabold italic uppercase text-[#0B1219]">
                  Contact &amp; Hours
                </h2>
                <div className="space-y-3 text-sm">
                  <div className="flex items-start gap-3">
                    <MapPin className="w-4 h-4 text-[#E63928] shrink-0 mt-1" aria-hidden="true" />
                    <span className="text-[#2A3038]">{business.address}</span>
                  </div>

                  {business.phone && (
                    <div className="flex items-center gap-3">
                      <Phone className="w-4 h-4 text-[#1A5CFF] shrink-0" aria-hidden="true" />
                      <a
                        href={`tel:${business.phone}`}
                        className="font-semibold text-[#0B1219] hover:text-[#1A5CFF] underline-offset-2 hover:underline"
                      >
                        {business.phone}
                      </a>
                    </div>
                  )}

                  {business.email && (
                    <div className="flex items-center gap-3">
                      <Mail className="w-4 h-4 text-[#1A5CFF] shrink-0" aria-hidden="true" />
                      <a
                        href={`mailto:${business.email}`}
                        className="font-semibold text-[#0B1219] hover:text-[#1A5CFF] truncate underline-offset-2 hover:underline"
                      >
                        {business.email}
                      </a>
                    </div>
                  )}

                  {business.whatsappAddress && (
                    <div className="flex items-center gap-3">
                      <MessageCircle className="w-4 h-4 text-[#148F55] shrink-0" aria-hidden="true" />
                      {whatsappHref ? (
                        <a
                          href={whatsappHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-semibold text-[#148F55] hover:underline truncate"
                        >
                          WhatsApp: {business.whatsappAddress}
                        </a>
                      ) : (
                        <span className="font-semibold text-[#0B1219] truncate">
                          WhatsApp: {business.whatsappAddress}
                        </span>
                      )}
                    </div>
                  )}

                  {safeWebsite && (
                    <div className="flex items-center gap-3">
                      <Globe className="w-4 h-4 text-[#148F55] shrink-0" aria-hidden="true" />
                      <a
                        href={safeWebsite}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-semibold text-[#1A5CFF] hover:underline truncate"
                      >
                        {safeWebsite.replace(/^https?:\/\//, '')}
                      </a>
                    </div>
                  )}

                  {parsedAdditionalWebsites.length > 0 && (
                    <div className="pt-2 border-t border-[#F0EFE7] space-y-2">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-[#5A606B]">
                        Websites &amp; Platform Links
                      </div>
                      <div className="space-y-1.5">
                        {parsedAdditionalWebsites.map((site, idx) => (
                          <a
                            key={`${site.platform}-${site.url}-${idx}`}
                            href={site.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#FAF9F5] border border-[#E5E3D8] hover:border-[#0B1219] transition-colors"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="px-2 py-0.5 rounded bg-[#08141E] text-[#EDE722] text-[10px] font-extrabold uppercase tracking-wider shrink-0">
                                {site.platform}
                              </span>
                              <span className="text-xs font-semibold text-[#1A5CFF] truncate">
                                {site.url.replace(/^https?:\/\//, '')}
                              </span>
                            </div>
                            <ExternalLink className="w-3.5 h-3.5 text-[#5A606B] shrink-0" aria-hidden="true" />
                          </a>
                        ))}
                      </div>
                    </div>
                  )}

                  {business.hours && (
                    <div className="flex items-start gap-3">
                      <Clock className="w-4 h-4 text-[#D97706] shrink-0 mt-1" aria-hidden="true" />
                      <span className="text-[#2A3038]">{business.hours}</span>
                    </div>
                  )}

                  {!business.phone &&
                    !business.email &&
                    !business.whatsappAddress &&
                    !safeWebsite &&
                    parsedAdditionalWebsites.length === 0 &&
                    !business.hours && (
                      <p className="text-xs text-[#5A606B] italic">
                        No additional phone, WhatsApp, or website details provided yet.
                      </p>
                    )}
                </div>
              </div>

              {/* Owning Business Profile Card (only for profile-linked listings) */}
              {!isStandalone ? (
                <div className="bg-white rounded-2xl border border-[#DFDDD0] p-6 space-y-4">
                  <div className="flex items-center gap-3">
                    <span className="w-9 h-9 rounded-lg bg-[#0B1219] text-[#EDE722] flex items-center justify-center shrink-0">
                      <UserCheck className="w-4 h-4" aria-hidden="true" />
                    </span>
                    <div>
                      <div className="text-[11px] font-bold uppercase tracking-wider text-[#5A606B]">
                        Listed Under Profile
                      </div>
                      <div className="font-bold text-base text-[#0B1219]">
                        {ownerProfile?.displayName || business.ownerName}
                      </div>
                    </div>
                  </div>

                  {ownerProfile?.bio && (
                    <p className="text-xs text-[#4B525C] leading-relaxed">
                      {ownerProfile.bio}
                    </p>
                  )}

                  {otherProfileBusinesses.length > 0 && (
                    <div className="pt-3 border-t border-[#F0EFE7] space-y-2">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-[#5A606B]">
                        More Businesses by This Owner ({otherProfileBusinesses.length})
                      </div>
                      <div className="space-y-1.5">
                        {otherProfileBusinesses.map((other) => (
                          <Link
                            key={other.id}
                            href={`/businesses/${other.id}`}
                            className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#FAF9F5] border border-[#E5E3D8] hover:border-[#0B1219] text-xs font-bold text-[#0B1219]"
                          >
                            <span className="truncate">
                              {other.category} — {other.name}
                            </span>
                            <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                          </Link>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="bg-white rounded-2xl border border-[#DFDDD0] p-6 space-y-3">
                  <div className="flex items-center gap-3">
                    <span className="w-9 h-9 rounded-lg bg-[#0B1219] text-[#16B59C] flex items-center justify-center shrink-0">
                      <Globe className="w-4 h-4" aria-hidden="true" />
                    </span>
                    <div>
                      <div className="text-[11px] font-bold uppercase tracking-wider text-[#5A606B]">
                        Standalone Business Page
                      </div>
                      <div className="font-bold text-base text-[#0B1219]">
                        {business.name}
                      </div>
                    </div>
                  </div>
                  <p className="text-xs text-[#4B525C] leading-relaxed">
                    Independent directory listing in {business.city || 'the local directory'}. Not tied to an external owner group profile.
                  </p>
                  {safeWebsite && (
                    <a
                      href={safeWebsite}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#08141E] text-[#EDE722] text-xs font-extrabold uppercase tracking-wider hover:bg-[#13293F] transition-colors"
                    >
                      <span>Visit {business.name} Website</span>
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </a>
                  )}
                </div>
              )}

              {/* Premium-Gated Owner Contact Card */}
              {business.hasOwnerContact && (
                <div className="bg-[#08141E] text-white rounded-2xl border border-[#1E3348] p-6 space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <span className="w-8 h-8 rounded-lg bg-[#EDE722]/15 text-[#EDE722] flex items-center justify-center shrink-0">
                        {canViewOwnerContact ? (
                          <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                        ) : (
                          <Lock className="w-4 h-4" aria-hidden="true" />
                        )}
                      </span>
                      <div>
                        <div className="text-[10px] font-bold uppercase tracking-wider text-[#8FB3D4]">
                          Direct Owner Contact
                        </div>
                        <h3 className="font-display text-lg font-extrabold italic uppercase text-white leading-tight">
                          Owner Details
                        </h3>
                      </div>
                    </div>

                    <span
                      className={`px-2.5 py-1 rounded text-[10px] font-extrabold uppercase tracking-wider shrink-0 ${
                        canViewOwnerContact
                          ? 'bg-[#16B59C]/20 text-[#5EEAD4]'
                          : 'bg-[#EDE722] text-[#0B1219]'
                      }`}
                    >
                      {isOwner
                        ? 'Your Listing'
                        : isPremiumAccount
                        ? 'Premium Unlocked'
                        : 'Premium Only'}
                    </span>
                  </div>

                  {canViewOwnerContact && visibleOwnerContact ? (
                    <div className="space-y-3 text-sm pt-1">
                      {visibleOwnerContact.ownerName && (
                        <div className="flex items-center justify-between gap-2 py-1.5 border-b border-white/10">
                          <span className="text-xs text-[#9BB4CA]">Owner Name</span>
                          <span className="font-bold text-white text-right">
                            {visibleOwnerContact.ownerName}
                          </span>
                        </div>
                      )}

                      {visibleOwnerContact.ownerEmail && (
                        <div className="flex items-center justify-between gap-2 py-1.5 border-b border-white/10">
                          <span className="text-xs text-[#9BB4CA]">Owner Email</span>
                          <a
                            href={`mailto:${visibleOwnerContact.ownerEmail}`}
                            className="font-semibold text-[#EDE722] hover:underline truncate"
                          >
                            {visibleOwnerContact.ownerEmail}
                          </a>
                        </div>
                      )}

                      {visibleOwnerContact.ownerPhone && (
                        <div className="flex items-center justify-between gap-2 py-1.5 border-b border-white/10">
                          <span className="text-xs text-[#9BB4CA]">Owner Phone</span>
                          <a
                            href={`tel:${visibleOwnerContact.ownerPhone}`}
                            className="font-semibold text-white hover:text-[#EDE722] hover:underline"
                          >
                            {visibleOwnerContact.ownerPhone}
                          </a>
                        </div>
                      )}

                      {visibleOwnerContact.ownerSocialUrl && (
                        <div className="flex items-center justify-between gap-2 py-1.5">
                          <span className="text-xs text-[#9BB4CA] flex items-center gap-1.5 shrink-0">
                            <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Social</span>
                          </span>
                          {safeOwnerSocial ? (
                            <a
                              href={safeOwnerSocial}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 font-semibold text-[#5EEAD4] hover:underline truncate"
                            >
                              <span className="truncate">
                                {safeOwnerSocial.replace(/^https?:\/\//, '')}
                              </span>
                              <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                            </a>
                          ) : (
                            <span className="font-semibold text-white truncate">
                              {visibleOwnerContact.ownerSocialUrl}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="relative rounded-xl border border-white/10 bg-[#0D1E2E] p-4 overflow-hidden">
                      {/* Blurred preview rows (never contains real PII in DOM for public/free users) */}
                      <div
                        aria-hidden="true"
                        className="space-y-2.5 text-xs blur-[5px] select-none pointer-events-none opacity-65"
                      >
                        <div className="flex items-center justify-between gap-2 py-1 border-b border-white/10">
                          <span className="text-[#9BB4CA]">Owner Name</span>
                          <span className="font-bold text-white">Verified Business Owner</span>
                        </div>
                        <div className="flex items-center justify-between gap-2 py-1 border-b border-white/10">
                          <span className="text-[#9BB4CA]">Owner Email</span>
                          <span className="font-semibold text-[#EDE722]">owner@private-domain.com</span>
                        </div>
                        <div className="flex items-center justify-between gap-2 py-1 border-b border-white/10">
                          <span className="text-[#9BB4CA]">Owner Phone</span>
                          <span className="font-semibold text-white">+1 (555) 019-2834</span>
                        </div>
                        <div className="flex items-center justify-between gap-2 py-1">
                          <span className="text-[#9BB4CA]">Social Platform</span>
                          <span className="font-semibold text-[#5EEAD4]">linkedin.com/in/owner-profile</span>
                        </div>
                      </div>

                      {/* Lock Overlay */}
                      <div className="relative mt-4 pt-4 border-t border-white/15 space-y-2.5">
                        <p className="text-xs text-[#D5E1EC] leading-relaxed">
                          <strong className="text-[#EDE722]">Premium Account Required:</strong>{' '}
                          Owner name, email, phone, and social platform address are blurred for public visitors.
                        </p>
                        {!user ? (
                          <button
                            type="button"
                            disabled={authBusy}
                            onClick={() => void signInWithGoogle()}
                            className="inline-flex items-center justify-center gap-2 min-h-[40px] px-4 py-2 rounded-lg bg-[#EDE722] text-[#0B1219] text-xs font-extrabold uppercase tracking-wider hover:bg-[#F5F049] disabled:opacity-60"
                          >
                            <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>{authBusy ? 'Signing In...' : 'Sign In With Premium Account'}</span>
                          </button>
                        ) : (
                          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/10 text-[11px] font-bold text-[#F5F049]">
                            <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>Free Account — Upgrade to Premium to unlock owner details</span>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* PUBLIC 1-7 STAR REVIEWS SECTION */}
        <section className="contour-light-bg py-10 sm:py-14">
          <div className="max-w-[1120px] mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-5 lg:sticky lg:top-24">
              <div className="bg-white rounded-2xl border border-[#DFDDD0] p-6 space-y-5">
                <div className="space-y-1">
                  <div className="text-xs font-bold uppercase tracking-wider text-[#1A5CFF]">
                    {myExistingReview ? 'Edit Your Existing Review' : 'Rate This Business (1–7)'}
                  </div>
                  <h2 className="font-display text-3xl font-extrabold italic uppercase text-[#0B1219]">
                    {myExistingReview ? 'Update Your Review' : 'Leave an Honest Review'}
                  </h2>
                </div>

                {!isPublished ? (
                  <div className="bg-[#FAF9F5] rounded-xl border border-[#E5E3D8] p-5 space-y-3">
                    <p className="text-sm font-semibold text-[#0B1219]">
                      Reviews Open After Publishing
                    </p>
                    <p className="text-xs text-[#5A606B] leading-relaxed">
                      This business is currently saved as a private draft. Once published, any signed-in community member can leave a 1–7 star rating and written review.
                    </p>
                  </div>
                ) : !user ? (
                  <div className="bg-[#FAF9F5] rounded-xl border border-[#E5E3D8] p-5 space-y-4">
                    <p className="text-sm text-[#3B424C] leading-relaxed">
                      Sign in with Google to rate <span className="font-bold text-[#0B1219]">{business.name}</span> from 1 to 7 stars and share your experience.
                    </p>
                    <button
                      type="button"
                      disabled={authBusy}
                      onClick={() => void signInWithGoogle()}
                      className="w-full inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-lg bg-[#EDE722] text-[#0B1219] text-xs font-extrabold uppercase tracking-wider hover:bg-[#F5F049] transition-colors disabled:opacity-60"
                    >
                      <LogIn className="w-4 h-4" aria-hidden="true" />
                      <span>{authBusy ? 'Signing in...' : 'Sign in with Google'}</span>
                    </button>
                  </div>
                ) : (
                  <form onSubmit={(e) => void handleReviewSubmit(e)} className="space-y-4">
                    <div className="space-y-2">
                      <span className="block text-xs font-bold uppercase tracking-wider text-[#3B424C]">
                        Your Star Rating (1–7)
                      </span>
                      <StarInput
                        value={rating}
                        onChange={(val) => setDraftRating(val)}
                        disabled={submitting || deleting}
                      />
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label
                          htmlFor="biz-review-text"
                          className="text-xs font-bold uppercase tracking-wider text-[#3B424C]"
                        >
                          Written Review
                        </label>
                        <span className="text-[11px] tabular-nums text-[#6B7280]">
                          {text.length}/{VALIDATION_LIMITS.REVIEW_TEXT_MAX}
                        </span>
                      </div>
                      <textarea
                        id="biz-review-text"
                        rows={4}
                        maxLength={VALIDATION_LIMITS.REVIEW_TEXT_MAX}
                        value={text}
                        onChange={(e) => setDraftText(e.target.value)}
                        placeholder={`Share your experience with ${business.name}...`}
                        className="w-full px-3.5 py-2.5 rounded-lg border border-[#D6D3C4] bg-[#FAF9F5] text-sm text-[#0B1219] placeholder:text-[#8A8778] focus:outline-none focus:border-[#0B1219] focus:bg-white transition-colors"
                      />
                    </div>

                    {feedbackMsg && (
                      <div
                        role="status"
                        className="rounded-lg bg-[#148F55]/10 border border-[#148F55]/30 text-[#0B5A34] px-3.5 py-2.5 text-xs font-semibold"
                      >
                        {feedbackMsg}
                      </div>
                    )}

                    {errorMsg && (
                      <div
                        role="alert"
                        className="rounded-lg bg-[#E63928]/10 border border-[#E63928]/30 text-[#9E1C10] px-3.5 py-2.5 text-xs font-semibold"
                      >
                        {errorMsg}
                      </div>
                    )}

                    <div className="flex flex-col gap-2.5 pt-1">
                      <button
                        type="submit"
                        disabled={submitting || deleting}
                        className="w-full min-h-[44px] px-5 py-2.5 rounded-lg bg-[#EDE722] text-[#0B1219] text-xs font-extrabold uppercase tracking-wider hover:bg-[#F5F049] transition-colors disabled:opacity-60"
                      >
                        {submitting
                          ? 'Saving...'
                          : myExistingReview
                          ? 'Update Review'
                          : 'Post Review'}
                      </button>

                      {myExistingReview && !confirmDelete && (
                        <button
                          type="button"
                          disabled={submitting || deleting}
                          onClick={() => setConfirmDelete(true)}
                          className="w-full inline-flex items-center justify-center gap-1.5 min-h-[40px] px-4 py-2 rounded-lg border border-[#DFDDD0] text-xs font-bold text-[#5A606B] hover:border-[#E63928] hover:text-[#E63928] transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Delete My Review</span>
                        </button>
                      )}

                      {myExistingReview && confirmDelete && (
                        <div className="rounded-lg bg-[#FAF9F5] border border-[#E63928] p-3 space-y-2">
                          <p className="text-xs font-semibold text-[#0B1219]">
                            Remove your rating and review from this business?
                          </p>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={deleting}
                              onClick={() => void handleDeleteReview()}
                              className="flex-1 min-h-[38px] px-3 py-1.5 rounded-md bg-[#E63928] text-white text-xs font-bold uppercase tracking-wider"
                            >
                              {deleting ? 'Deleting...' : 'Confirm Delete'}
                            </button>
                            <button
                              type="button"
                              disabled={deleting}
                              onClick={() => setConfirmDelete(false)}
                              className="flex-1 min-h-[38px] px-3 py-1.5 rounded-md border border-[#D6D3C4] text-xs font-bold text-[#0B1219]"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </form>
                )}
              </div>
            </div>

            <div className="lg:col-span-7 space-y-4">
              <h2 className="font-display text-3xl font-extrabold italic uppercase text-[#0B1219]">
                All Customer Reviews ({bizReviews.length})
              </h2>

              {bizReviews.length === 0 ? (
                <div className="bg-white rounded-2xl border border-[#DFDDD0] p-8 text-center space-y-3">
                  <div className="w-11 h-11 rounded-xl bg-[#F6F5EE] text-[#0B1219] flex items-center justify-center mx-auto">
                    <MessageSquare className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <h3 className="font-display text-2xl font-extrabold italic uppercase text-[#0B1219]">
                    No Reviews Yet
                  </h3>
                  <p className="text-sm text-[#5A606B] max-w-sm mx-auto">
                    {isPublished
                      ? `Be the first person to rate ${business.name} (1–7 stars).`
                      : 'Publish this business listing to begin collecting customer reviews.'}
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {bizReviews.map((review) => {
                    const isMine = Boolean(user && review.userId === user.uid);
                    const wasEdited = review.updatedAtMs > review.createdAtMs + 2000;
                    return (
                      <article
                        key={review.id}
                        className={`bg-white rounded-xl border p-5 space-y-3 ${
                          isMine ? 'border-[#0B1219]' : 'border-[#DFDDD0]'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="space-y-0.5">
                            <div className="flex items-center gap-2 text-sm font-bold text-[#0B1219]">
                              <span>{review.reviewerName}</span>
                              {isMine && (
                                <span className="text-[11px] font-bold uppercase tracking-wider text-[#1A5CFF]">
                                  · Your Review
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-[#6B7280] flex items-center gap-1.5">
                              <span>{formatDate(review.updatedAtMs)}</span>
                              {wasEdited && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span>Edited</span>
                                </>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            <StarDisplay rating={review.rating} size="sm" />
                            <span className="text-sm font-extrabold tabular-nums text-[#0B1219]">
                              {review.rating}/7
                            </span>
                          </div>
                        </div>

                        {review.text ? (
                          <p className="text-sm text-[#2A3038] leading-relaxed whitespace-pre-wrap">
                            {review.text}
                          </p>
                        ) : (
                          <p className="text-xs italic text-[#6B7280]">
                            Rated {review.rating} out of 7 stars (no written comment).
                          </p>
                        )}
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
