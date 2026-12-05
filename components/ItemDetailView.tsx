'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Check,
  Edit3,
  Globe,
  LogIn,
  MessageSquare,
  Tag,
  Trash2,
} from 'lucide-react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '@/lib/firebase';
import {
  adminDeleteUnreviewedItem,
  adminSetItemSponsored,
  countWords,
  deleteOwnReview,
  mapItemDoc,
  submitOrUpdateReview,
  updateItemDetails,
} from '@/lib/reviews-service';
import { sanitizeExternalUrl } from '@/lib/geo';
import {
  DEFAULT_COUNTRIES,
  getCategoryTheme,
  getPersonSubCategoryGroups,
  VALIDATION_LIMITS,
  type ItemCategory,
  type ReviewItem,
} from '@/lib/types';
import { useFirebase } from './FirebaseProvider';
import { SiteHeader } from './SiteHeader';
import { SiteFooter } from './SiteFooter';
import { CategoryIcon } from './CategoryIcon';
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

export function ItemDetailView({ itemId }: { itemId: string }) {
  const router = useRouter();
  const {
    user,
    authReady,
    authBusy,
    signInWithGoogle,
    items,
    reviews,
    loadingData,
    isAdmin,
    categories,
    subCategoriesMap,
    brands,
  } = useFirebase();

  const contextItem = useMemo(
    () => items.find((it) => it.id === itemId) ?? null,
    [items, itemId]
  );

  const [directItem, setDirectItem] = useState<ReviewItem | null>(null);
  const [directChecked, setDirectChecked] = useState(false);

  useEffect(() => {
    if (!authReady || !itemId || contextItem) {
      return;
    }

    const itemRef = doc(db, 'items', itemId);
    const unsub = onSnapshot(
      itemRef,
      (snap) => {
        if (snap.exists() && snap.data().isPublic === true) {
          setDirectItem(mapItemDoc(snap.id, snap.data()));
        } else {
          setDirectItem(null);
        }
        setDirectChecked(true);
      },
      (error) => {
        setDirectChecked(true);
        try {
          handleFirestoreError(error, OperationType.GET, `items/${itemId}`);
        } catch (wrapped) {
          console.error(wrapped);
        }
      }
    );
    return () => unsub();
  }, [authReady, itemId, contextItem]);

  const item = contextItem ?? directItem;
  const isItemResolved = Boolean(contextItem) || directChecked;

  const itemReviews = useMemo(() => {
    return reviews
      .filter(
        (r) =>
          (r.targetType === 'item' || !r.targetType) &&
          (r.targetId === itemId || r.itemId === itemId)
      )
      .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  }, [reviews, itemId]);

  const myExistingReview = useMemo(() => {
    if (!user) return null;
    return itemReviews.find((r) => r.userId === user.uid) ?? null;
  }, [itemReviews, user]);

  const [draftRating, setDraftRating] = useState<number | null>(null);
  const [draftText, setDraftText] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const rating = draftRating ?? myExistingReview?.rating ?? 6;
  const text = draftText ?? myExistingReview?.text ?? '';

  const [editingMeta, setEditingMeta] = useState(false);
  const [metaCategory, setMetaCategory] = useState<ItemCategory>('Product');
  const [metaSubCategory, setMetaSubCategory] = useState('');
  const [metaBrand, setMetaBrand] = useState('');
  const [metaCountry, setMetaCountry] = useState('');
  const [metaImageUrl, setMetaImageUrl] = useState('');
  const [metaDescription, setMetaDescription] = useState('');
  const [metaError, setMetaError] = useState<string | null>(null);
  const [savingMeta, setSavingMeta] = useState(false);
  const [togglingSponsor, setTogglingSponsor] = useState(false);
  const [confirmAdminDelete, setConfirmAdminDelete] = useState(false);
  const [adminDeletingItem, setAdminDeletingItem] = useState(false);
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  const metaWordCount = useMemo(() => countWords(metaDescription), [metaDescription]);
  const isMetaOverLimit = metaWordCount > VALIDATION_LIMITS.ITEM_DESCRIPTION_MAX_WORDS;

  const distribution = useMemo(() => {
    const counts: Record<number, number> = { 7: 0, 6: 0, 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
    for (const r of itemReviews) {
      if (r.rating >= 1 && r.rating <= 7) {
        counts[r.rating] = (counts[r.rating] || 0) + 1;
      }
    }
    return counts;
  }, [itemReviews]);

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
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
        targetType: 'item',
        targetId: itemId,
        rating,
        text,
      });
      setDraftRating(null);
      setDraftText(null);
      setFeedbackMsg(
        mode === 'updated'
          ? 'Your existing review has been updated.'
          : 'Your review is now live in the shared community index.'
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
    if (!user) return;
    setDeleting(true);
    setErrorMsg(null);
    setFeedbackMsg(null);
    try {
      await deleteOwnReview({ user, targetType: 'item', targetId: itemId });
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

  const handleSaveMeta = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!item) return;
    setMetaError(null);
    if (isMetaOverLimit) {
      setMetaError(
        `Description must be ${VALIDATION_LIMITS.ITEM_DESCRIPTION_MAX_WORDS} words or fewer.`
      );
      return;
    }
    const resolvedCat = categories.includes(metaCategory)
      ? metaCategory
      : categories[0] || item.category;
    const allowedSubs = subCategoriesMap[resolvedCat] || [];
    const resolvedSub = allowedSubs.includes(metaSubCategory) ? metaSubCategory : '';
    const resolvedBrand = resolvedCat === 'Person' ? '' : (brands.includes(metaBrand) ? metaBrand : '');
    const resolvedCountry =
      resolvedCat === 'Person'
        ? DEFAULT_COUNTRIES.find(
            (c) => c.toLowerCase() === metaCountry.trim().toLowerCase()
          ) || metaCountry.trim()
        : '';
    if (resolvedCat === 'Person' && resolvedCountry.length < VALIDATION_LIMITS.COUNTRY_MIN) {
      setMetaError('Please select a country for this person.');
      return;
    }

    setSavingMeta(true);
    try {
      await updateItemDetails({
        itemId: item.id,
        category: resolvedCat,
        subCategory: resolvedSub,
        brand: resolvedBrand,
        country: resolvedCountry,
        description: metaDescription,
        imageUrl: metaImageUrl,
        allowedCategories: categories,
        subCategoriesMap,
        allowedBrands: brands,
      });
      setHeroImgFailed(false);
      setEditingMeta(false);
    } catch (err) {
      setMetaError(err instanceof Error ? err.message : 'Unable to save item details.');
    } finally {
      setSavingMeta(false);
    }
  };

  const handleAdminToggleSponsored = async () => {
    if (!item || !isAdmin) return;
    setTogglingSponsor(true);
    setErrorMsg(null);
    try {
      await adminSetItemSponsored({
        itemId: item.id,
        isSponsored: !item.isSponsored,
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to update sponsorship status.'
      );
    } finally {
      setTogglingSponsor(false);
    }
  };

  const handleAdminDeleteItem = async () => {
    if (!item || !isAdmin || item.reviewCount > 0) return;
    setAdminDeletingItem(true);
    setErrorMsg(null);
    try {
      await adminDeleteUnreviewedItem(item.id);
      router.push('/live-index');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to delete unreviewed item.'
      );
      setAdminDeletingItem(false);
    }
  };

  if (loadingData || (!item && !isItemResolved)) {
    return (
      <div className="min-h-screen flex flex-col">
        <SiteHeader />
        <main className="flex-1 contour-light-bg py-12">
          <div className="max-w-[1040px] mx-auto px-4 sm:px-6 space-y-6">
            <div className="h-56 rounded-2xl bg-[#0B1219]/10 animate-pulse" />
            <div className="h-64 rounded-2xl bg-white border border-[#DFDDD0] animate-pulse" />
          </div>
        </main>
        <SiteFooter />
      </div>
    );
  }

  if (!item) {
    return (
      <div className="min-h-screen flex flex-col">
        <SiteHeader />
        <main className="flex-1 contour-light-bg py-16">
          <div className="max-w-[680px] mx-auto px-4 sm:px-6">
            <div className="bg-white rounded-2xl border border-[#DFDDD0] p-8 text-center space-y-4">
              <h1 className="font-display text-4xl font-extrabold italic uppercase text-[#0B1219]">
                Item Not Found
              </h1>
              <p className="text-sm text-[#5A606B]">
                This item does not exist in the shared index yet. Return to the directory to search or add it on the spot.
              </p>
              <Link
                href="/"
                className="inline-flex items-center gap-2 min-h-[44px] px-6 py-2.5 rounded-lg bg-[#EDE722] text-[#0B1219] text-xs font-extrabold uppercase tracking-wider hover:bg-[#F5F049] transition-colors"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back to Directory</span>
              </Link>
            </div>
          </div>
        </main>
        <SiteFooter />
      </div>
    );
  }

  const theme = getCategoryTheme(item.category);
  const isCreator = Boolean(user && user.uid === item.createdByUid);
  const canEditMeta = isCreator || isAdmin;
  const effectiveMetaCategory = categories.includes(metaCategory)
    ? metaCategory
    : categories[0] || item.category;
  const metaSubOptions = subCategoriesMap[effectiveMetaCategory] || [];
  const totalCount = item.reviewCount;
  const displayAvg = totalCount > 0 ? item.averageRating.toFixed(1) : '—';
  const safeItemImage = sanitizeExternalUrl(item.imageUrl || '');

  return (
    <div className="min-h-screen flex flex-col">
      <SiteHeader />

      <main className="flex-1">
        <section className="contour-dark-bg text-white py-8 sm:py-12">
          <div className="max-w-[1120px] mx-auto px-4 sm:px-6 space-y-6">
            <Link
              href="/live-index"
              className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-300 hover:text-[#EDE722] transition-colors"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              <span>Back to Live Index</span>
            </Link>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              <div className="lg:col-span-7 bg-[#121C26] border border-white/15 rounded-2xl p-6 sm:p-8 flex flex-col justify-between gap-6">
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span
                        className={`w-10 h-10 rounded-lg bg-gradient-to-br ${theme.gradient} text-white flex items-center justify-center shrink-0`}
                      >
                        <CategoryIcon category={item.category} className="w-5 h-5" />
                      </span>
                      <div className="text-xs font-bold uppercase tracking-wider text-slate-300 flex flex-wrap items-center gap-2">
                        {item.isSponsored && (
                          <span className="px-2 py-0.5 rounded bg-[#EDE722] text-[#08141E] text-[10px] font-extrabold">
                            Sponsored
                          </span>
                        )}
                        {item.brand && item.category !== 'Person' && (
                          <Link
                            href={`/live-index?brand=${encodeURIComponent(item.brand)}`}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white/15 hover:bg-[#EDE722] hover:text-[#08141E] text-white text-[10px] font-extrabold transition-colors"
                            title={`Browse all ${item.brand} products`}
                          >
                            <Tag className="w-3 h-3" aria-hidden="true" />
                            <span>{item.brand}</span>
                          </Link>
                        )}
                        {item.category === 'Person' && item.country && (
                          <Link
                            href={`/live-index?cat=Person&q=${encodeURIComponent(item.country)}`}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#0E948C]/30 hover:bg-[#EDE722] hover:text-[#08141E] text-white text-[10px] font-extrabold transition-colors"
                            title={`Browse people from ${item.country}`}
                          >
                            <Globe className="w-3 h-3" aria-hidden="true" />
                            <span>{item.country}</span>
                          </Link>
                        )}
                        <span>
                          {item.category}
                          {item.subCategory ? ` › ${item.subCategory}` : ''}{' '}
                          <span aria-hidden="true">·</span> Added by {item.createdByName}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {isAdmin && (
                        <button
                          type="button"
                          disabled={togglingSponsor}
                          onClick={() => void handleAdminToggleSponsored()}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-extrabold uppercase tracking-wider transition-colors whitespace-nowrap disabled:opacity-60 ${
                            item.isSponsored
                              ? 'bg-[#EDE722] text-[#08141E] hover:bg-[#F5F049]'
                              : 'border border-[#EDE722]/50 text-[#EDE722] hover:bg-[#EDE722] hover:text-[#08141E]'
                          }`}
                        >
                          <span>
                            {togglingSponsor
                              ? 'Updating...'
                              : item.isSponsored
                              ? 'Sponsored (On)'
                              : 'Sponsor in Hero'}
                          </span>
                        </button>
                      )}
                      {canEditMeta && (
                        <button
                          type="button"
                          onClick={() => {
                            setMetaCategory(
                              categories.includes(item.category)
                                ? item.category
                                : categories[0] || item.category
                            );
                            setMetaSubCategory(item.subCategory || '');
                            setMetaBrand(item.brand || '');
                            setMetaCountry(item.country || '');
                            setMetaImageUrl(item.imageUrl || '');
                            setMetaDescription(item.description);
                            setEditingMeta((prev) => !prev);
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/20 text-xs font-bold text-slate-200 hover:border-[#EDE722] hover:text-[#EDE722] transition-colors whitespace-nowrap"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>{editingMeta ? 'Cancel' : 'Edit Info'}</span>
                        </button>
                      )}
                      {isAdmin && item.reviewCount === 0 && !confirmAdminDelete && (
                        <button
                          type="button"
                          onClick={() => setConfirmAdminDelete(true)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E63928]/60 text-xs font-bold text-[#FF8A7A] hover:bg-[#E63928] hover:text-white transition-colors whitespace-nowrap"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete Item</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {isAdmin && item.reviewCount === 0 && confirmAdminDelete && (
                    <div className="rounded-xl bg-[#08141E] border border-[#E63928] p-3.5 flex flex-wrap items-center justify-between gap-3">
                      <span className="text-xs font-semibold text-white">
                        Permanently remove &ldquo;{item.name}&rdquo; (0 reviews)?
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={adminDeletingItem}
                          onClick={() => void handleAdminDeleteItem()}
                          className="px-3 py-1.5 rounded-md bg-[#E63928] text-white text-xs font-extrabold uppercase tracking-wider disabled:opacity-60"
                        >
                          {adminDeletingItem ? 'Deleting...' : 'Confirm Delete'}
                        </button>
                        <button
                          type="button"
                          disabled={adminDeletingItem}
                          onClick={() => setConfirmAdminDelete(false)}
                          className="px-3 py-1.5 rounded-md border border-white/25 text-xs font-bold text-slate-200"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                    {safeItemImage && !heroImgFailed && (
                      <div className="w-24 h-28 rounded-xl overflow-hidden border border-white/20 bg-[#08141E] shrink-0">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={safeItemImage}
                          alt={item.name}
                          referrerPolicy="no-referrer"
                          onError={() => setHeroImgFailed(true)}
                          className="w-full h-full object-cover"
                        />
                      </div>
                    )}
                    <h1 className="font-display text-4xl sm:text-5xl font-extrabold italic uppercase leading-[0.95] tracking-tight text-white [text-wrap:balance]">
                      {item.name}
                    </h1>
                  </div>

                  {editingMeta ? (
                    <form onSubmit={(e) => void handleSaveMeta(e)} className="space-y-3 pt-2">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label
                            htmlFor="edit-meta-category"
                            className="block text-[11px] font-bold uppercase tracking-wider text-slate-300 mb-1"
                          >
                            Category
                          </label>
                          <select
                            id="edit-meta-category"
                            value={effectiveMetaCategory}
                            onChange={(e) => {
                              const nextCat = e.target.value as ItemCategory;
                              setMetaCategory(nextCat);
                              if (nextCat !== 'Person') {
                                setMetaCountry('');
                              } else {
                                setMetaBrand('');
                              }
                              if (!(subCategoriesMap[nextCat] || []).includes(metaSubCategory)) {
                                setMetaSubCategory('');
                              }
                            }}
                            className="w-full min-h-[40px] px-3 py-2 rounded-lg bg-[#0B1219] border border-white/20 text-sm text-white"
                          >
                            {categories.map((cat) => (
                              <option key={cat} value={cat}>
                                {cat}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label
                            htmlFor="edit-meta-subcategory"
                            className="block text-[11px] font-bold uppercase tracking-wider text-slate-300 mb-1"
                          >
                            {effectiveMetaCategory === 'Person' ? 'Profession / Role' : 'Sub-Category'}
                          </label>
                          <select
                            id="edit-meta-subcategory"
                            value={metaSubOptions.includes(metaSubCategory) ? metaSubCategory : ''}
                            onChange={(e) => setMetaSubCategory(e.target.value)}
                            className="w-full min-h-[40px] px-3 py-2 rounded-lg bg-[#0B1219] border border-white/20 text-sm text-white"
                          >
                            <option value="">General / All {effectiveMetaCategory}</option>
                            {effectiveMetaCategory === 'Person'
                              ? getPersonSubCategoryGroups(metaSubOptions).map((grp) => (
                                  <optgroup key={grp.label} label={grp.label}>
                                    {grp.items.map((sub) => (
                                      <option key={`${grp.label}-${sub}`} value={sub}>
                                        {sub}
                                      </option>
                                    ))}
                                  </optgroup>
                                ))
                              : metaSubOptions.map((sub) => (
                                  <option key={sub} value={sub}>
                                    {sub}
                                  </option>
                                ))}
                          </select>
                        </div>

                        {effectiveMetaCategory === 'Person' ? (
                          <div>
                            <label
                              htmlFor="edit-meta-country"
                              className="block text-[11px] font-bold uppercase tracking-wider text-slate-300 mb-1"
                            >
                              Country *
                            </label>
                            <select
                              id="edit-meta-country"
                              required
                              value={
                                DEFAULT_COUNTRIES.find(
                                  (c) => c.toLowerCase() === metaCountry.trim().toLowerCase()
                                ) || ''
                              }
                              onChange={(e) => setMetaCountry(e.target.value)}
                              className="w-full min-h-[40px] px-3 py-2 rounded-lg bg-[#0B1219] border border-white/20 text-sm text-white"
                            >
                              <option value="">Select Country...</option>
                              {DEFAULT_COUNTRIES.map((c) => (
                                <option key={c} value={c}>
                                  {c}
                                </option>
                              ))}
                            </select>
                          </div>
                        ) : (
                          <div>
                            <label
                              htmlFor="edit-meta-brand"
                              className="block text-[11px] font-bold uppercase tracking-wider text-slate-300 mb-1"
                            >
                              Brand
                            </label>
                            <select
                              id="edit-meta-brand"
                              value={brands.includes(metaBrand) ? metaBrand : ''}
                              onChange={(e) => setMetaBrand(e.target.value)}
                              className="w-full min-h-[40px] px-3 py-2 rounded-lg bg-[#0B1219] border border-white/20 text-sm text-white"
                            >
                              <option value="">No Brand / General</option>
                              {brands.map((b) => (
                                <option key={b} value={b}>
                                  {b}
                                </option>
                              ))}
                            </select>
                          </div>
                        )}
                      </div>
                      <div>
                        <label
                          htmlFor="edit-meta-image"
                          className="block text-[11px] font-bold uppercase tracking-wider text-slate-300 mb-1"
                        >
                          Item Image URL (Optional)
                        </label>
                        <input
                          id="edit-meta-image"
                          type="url"
                          maxLength={VALIDATION_LIMITS.MEDIA_URL_MAX}
                          value={metaImageUrl}
                          onChange={(e) => setMetaImageUrl(e.target.value)}
                          placeholder="https://example.com/item-photo.jpg"
                          className="w-full min-h-[40px] px-3 py-2 rounded-lg bg-[#08141E] border border-white/20 text-sm text-white placeholder:text-slate-500"
                        />
                      </div>
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <label
                            htmlFor="edit-meta-desc"
                            className="block text-[11px] font-bold uppercase tracking-wider text-slate-300"
                          >
                            Description (up to {VALIDATION_LIMITS.ITEM_DESCRIPTION_MAX_WORDS} words)
                          </label>
                          <span
                            className={`text-[11px] font-bold tabular-nums ${
                              isMetaOverLimit ? 'text-[#FF6A2B]' : 'text-slate-300'
                            }`}
                          >
                            {metaWordCount} / {VALIDATION_LIMITS.ITEM_DESCRIPTION_MAX_WORDS} words
                          </span>
                        </div>
                        <textarea
                          id="edit-meta-desc"
                          rows={5}
                          maxLength={VALIDATION_LIMITS.ITEM_DESCRIPTION_MAX}
                          value={metaDescription}
                          onChange={(e) => setMetaDescription(e.target.value)}
                          className="w-full px-3.5 py-2.5 rounded-lg bg-[#08141E] border border-white/20 text-sm leading-relaxed text-white resize-y"
                        />
                      </div>
                      {metaError && (
                        <div role="alert" className="text-xs font-semibold text-[#FF6A2B]">
                          {metaError}
                        </div>
                      )}
                      <button
                        type="submit"
                        disabled={savingMeta || isMetaOverLimit}
                        className="inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-lg bg-[#EDE722] text-[#08141E] text-xs font-extrabold uppercase tracking-wider disabled:opacity-60"
                      >
                        <Check className="w-4 h-4" />
                        <span>{savingMeta ? 'Saving...' : 'Save Changes'}</span>
                      </button>
                    </form>
                  ) : item.description ? (
                    <p className="text-sm sm:text-base text-slate-300 leading-relaxed line-clamp-3">
                      {item.description}
                    </p>
                  ) : (
                    <p className="text-sm text-slate-400 italic">
                      Community-added item. Share your 1–7 star rating and perspective below.
                    </p>
                  )}
                </div>

                <div className="pt-4 border-t border-white/10 text-xs text-slate-400 flex flex-wrap items-center gap-3">
                  <span>Indexed {formatDate(item.createdAtMs)}</span>
                  <span aria-hidden="true">·</span>
                  <span>Shared Public Page</span>
                </div>
              </div>

              <div className="lg:col-span-5 bg-[#121C26] border border-white/15 rounded-2xl p-6 sm:p-8 flex flex-col justify-between gap-6">
                <div className="flex items-start justify-between gap-4">
                  <div className="space-y-2">
                    <div className="text-[11px] font-bold uppercase tracking-widest text-[#EDE722]">
                      Average Community Rating
                    </div>
                    <div className="flex items-baseline gap-2">
                      <span className="text-5xl sm:text-6xl font-extrabold tabular-nums text-white">
                        {displayAvg}
                      </span>
                      <span className="text-lg font-bold text-slate-400">/ 7</span>
                    </div>
                    <StarDisplay
                      rating={totalCount > 0 ? item.averageRating : 0}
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

        <section className="contour-light-bg py-10 sm:py-14">
          <div className="max-w-[1120px] mx-auto px-4 sm:px-6 space-y-8">
            {item.description && (
              <div className="bg-white rounded-2xl border border-[#E2E0D4] p-6 sm:p-8 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-extrabold uppercase tracking-wider text-[#0E948C]">
                    Item Overview &amp; Details
                  </div>
                  <div className="text-xs font-bold text-[#6B7280] tabular-nums">
                    {countWords(item.description)} words
                  </div>
                </div>
                <div className="text-[15px] sm:text-base text-[#1E293B] leading-[1.75] whitespace-pre-wrap max-w-prose">
                  {item.description}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-5 lg:sticky lg:top-24">
              <div className="bg-white rounded-2xl border border-[#DFDDD0] p-6 space-y-5">
                <div className="space-y-1">
                  <div className="text-xs font-bold uppercase tracking-wider text-[#1A5CFF]">
                    {myExistingReview ? 'Edit Your Existing Review' : 'Rate This Item'}
                  </div>
                  <h2 className="font-display text-3xl font-extrabold italic uppercase text-[#0B1219]">
                    {myExistingReview ? 'Update Your Rating' : 'Leave a Review'}
                  </h2>
                  {myExistingReview && (
                    <p className="text-xs text-[#5A606B]">
                      You already reviewed this item. Updating replaces your existing rating and text instead of creating a duplicate.
                    </p>
                  )}
                </div>

                {!user ? (
                  <div className="bg-[#FAF9F5] rounded-xl border border-[#E5E3D8] p-5 space-y-4">
                    <p className="text-sm text-[#3B424C] leading-relaxed">
                      Sign in with Google to post your 1–7 star rating and optional written review for{' '}
                      <span className="font-bold text-[#0B1219]">{item.name}</span>.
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
                          htmlFor="review-text-input"
                          className="text-xs font-bold uppercase tracking-wider text-[#3B424C]"
                        >
                          Written Review (Optional)
                        </label>
                        <span className="text-[11px] tabular-nums text-[#6B7280]">
                          {text.length}/{VALIDATION_LIMITS.REVIEW_TEXT_MAX}
                        </span>
                      </div>
                      <textarea
                        id="review-text-input"
                        rows={4}
                        maxLength={VALIDATION_LIMITS.REVIEW_TEXT_MAX}
                        value={text}
                        onChange={(e) => setDraftText(e.target.value)}
                        placeholder={`What stands out about ${item.name}?`}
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
                            Remove your rating and review from this item?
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
              <div className="flex items-center justify-between gap-4">
                <h2 className="font-display text-3xl font-extrabold italic uppercase text-[#0B1219]">
                  All Community Reviews ({itemReviews.length})
                </h2>
              </div>

              {itemReviews.length === 0 ? (
                <div className="bg-white rounded-2xl border border-[#DFDDD0] p-8 text-center space-y-3">
                  <div className="w-11 h-11 rounded-xl bg-[#F6F5EE] text-[#0B1219] flex items-center justify-center mx-auto">
                    <MessageSquare className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <h3 className="font-display text-2xl font-extrabold italic uppercase text-[#0B1219]">
                    No Reviews Yet
                  </h3>
                  <p className="text-sm text-[#5A606B] max-w-sm mx-auto">
                    Be the first person to rate {item.name} (1–7 stars) and share your take with everyone.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {itemReviews.map((review) => {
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
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
