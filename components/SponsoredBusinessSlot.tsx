'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Check, ExternalLink, MapPin, Megaphone } from 'lucide-react';
import {
  getBusinessCategoryTheme,
  type BusinessListing,
  type SiteAd,
} from '@/lib/types';
import { sanitizeAdDestinationUrl, sanitizeExternalUrl } from '@/lib/geo';
import { BusinessCategoryIcon } from './BusinessCategoryIcon';
import { StarDisplay } from './StarRating';

export function SponsoredBusinessSlot({
  customAd,
  business,
  slotNumber,
}: {
  customAd?: SiteAd | null;
  business: BusinessListing | null;
  slotNumber: 1 | 2;
}) {
  const [imgFailed, setImgFailed] = useState(false);

  // 1. Admin-managed custom SiteAd takes priority when present
  if (customAd) {
    const safeImg = sanitizeExternalUrl(customAd.imageUrl || '');
    const dest = sanitizeAdDestinationUrl(customAd.targetUrl);
    const safeHref = dest.url || '/ads';
    const isExternal = Boolean(dest.url && dest.isExternal);
    const showPhoto = Boolean(safeImg) && !imgFailed;

    const cardBody = (
      <>
        <div className="relative h-28 w-full overflow-hidden bg-[#102233] shrink-0">
          {showPhoto ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={safeImg}
                alt={customAd.title}
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
              />
              <div
                className="absolute inset-0 bg-gradient-to-t from-[#08141E] via-[#08141E]/35 to-transparent"
                aria-hidden="true"
              />
            </>
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-[#0F766E] via-[#16B59C] to-[#08141E] p-4 flex items-center justify-between">
              <Megaphone className="w-8 h-8 text-white/90" aria-hidden="true" />
              <span className="text-[11px] font-extrabold uppercase tracking-widest text-white/90">
                Sponsored
              </span>
            </div>
          )}
        </div>

        <div className="p-4 flex-1 flex flex-col justify-between gap-3">
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider truncate">
              <span className="px-1.5 py-0.5 rounded bg-[#EDE722] text-[#08141E] text-[10px] font-extrabold shrink-0">
                {customAd.badgeText || 'Sponsored'}
              </span>
              <span className="text-[#16B59C] truncate">
                {customAd.eyebrow || `Map Slot 0${slotNumber}`}
              </span>
            </div>

            <h3 className="font-display text-2xl font-extrabold italic uppercase text-white group-hover:text-[#EDE722] transition-colors leading-tight line-clamp-1">
              {customAd.title}
            </h3>

            {customAd.description && (
              <p className="text-xs text-slate-300 line-clamp-2 leading-relaxed">
                {customAd.description}
              </p>
            )}
          </div>

          <div className="pt-3 border-t border-white/10 flex items-center justify-between gap-2 text-xs">
            <span className="text-[11px] font-semibold text-slate-400 truncate">
              Free Community Ad
            </span>
            <span className="inline-flex items-center gap-1 font-extrabold uppercase tracking-wider text-[#EDE722] whitespace-nowrap shrink-0">
              <span>{customAd.ctaLabel || 'Open'}</span>
              {isExternal ? (
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              )}
            </span>
          </div>
        </div>
      </>
    );

    if (isExternal) {
      return (
        <a
          href={safeHref}
          target="_blank"
          rel="noopener noreferrer"
          className="group h-full min-h-[300px] lg:min-h-[320px] rounded-xl bg-[#08141E] border border-white/15 hover:border-[#EDE722] overflow-hidden flex flex-col justify-between transition-colors"
        >
          {cardBody}
        </a>
      );
    }

    return (
      <Link
        href={safeHref}
        className="group h-full min-h-[300px] lg:min-h-[320px] rounded-xl bg-[#08141E] border border-white/15 hover:border-[#EDE722] overflow-hidden flex flex-col justify-between transition-colors"
      >
        {cardBody}
      </Link>
    );
  }

  // 2. Empty state when neither Admin customAd nor promoted business is assigned
  if (!business) {
    return (
      <div className="h-full min-h-[300px] lg:min-h-[320px] rounded-xl bg-[#08141E] border border-white/15 p-5 flex flex-col justify-between gap-4">
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-wider">
            <span className="px-2 py-0.5 rounded bg-[#EDE722] text-[#08141E] text-[10px] font-extrabold">
              Sponsored
            </span>
            <span className="text-[#16B59C]">Free Map Slot 0{slotNumber}</span>
          </div>

          <div className="space-y-1.5">
            <div className="w-9 h-9 rounded-lg bg-[#102233] border border-white/15 text-[#EDE722] flex items-center justify-center">
              <Megaphone className="w-4 h-4" aria-hidden="true" />
            </div>
            <h3 className="font-display text-2xl font-extrabold italic uppercase text-white leading-tight pt-1">
              {slotNumber === 1
                ? 'Feature Your Business Free'
                : 'Community Map Spotlight'}
            </h3>
            <p className="text-xs text-slate-300 leading-relaxed">
              Sponsored map spotlights are currently 100% free. Apply to feature your business right beside the interactive local map.
            </p>
          </div>

          <ul className="space-y-1.5 text-xs text-slate-200 pt-1">
            <li className="flex items-center gap-2">
              <Check className="w-3.5 h-3.5 text-[#16B59C] shrink-0" aria-hidden="true" />
              <span>Pinned beside local proximity search</span>
            </li>
            <li className="flex items-center gap-2">
              <Check className="w-3.5 h-3.5 text-[#16B59C] shrink-0" aria-hidden="true" />
              <span>Product photo, direct link &amp; rating badge</span>
            </li>
          </ul>
        </div>

        <div className="pt-3 border-t border-white/10 flex items-center justify-between gap-3">
          <span className="text-[11px] font-semibold text-slate-400">
            100% Free Placement
          </span>
          <Link
            href="/ads"
            className="inline-flex items-center gap-1.5 min-h-[38px] px-4 py-2 rounded-lg bg-[#EDE722] text-[#08141E] text-xs font-extrabold uppercase tracking-wider hover:bg-[#F5F049] transition-colors whitespace-nowrap shrink-0"
          >
            <span>Request Free Ad</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </Link>
        </div>
      </div>
    );
  }

  // 3. Fallback to an Admin-promoted local business listing
  const theme = getBusinessCategoryTheme(business.category);
  const primaryPhoto = sanitizeExternalUrl(business.photos[0] || '');
  const showPhoto = Boolean(primaryPhoto) && !imgFailed;

  return (
    <Link
      href={`/businesses/${business.id}`}
      className="group h-full min-h-[300px] lg:min-h-[320px] rounded-xl bg-[#08141E] border border-white/15 hover:border-[#EDE722] overflow-hidden flex flex-col justify-between transition-colors"
    >
      <div className="relative h-28 w-full overflow-hidden bg-[#102233] shrink-0">
        {showPhoto ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={primaryPhoto}
              alt={business.name}
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
            />
            <div
              className="absolute inset-0 bg-gradient-to-t from-[#08141E] via-[#08141E]/35 to-transparent"
              aria-hidden="true"
            />
          </>
        ) : (
          <div
            className={`w-full h-full bg-gradient-to-br ${theme.gradient} p-4 flex items-center justify-between`}
          >
            <BusinessCategoryIcon category={business.category} className="w-8 h-8 text-white/90" />
            <span className="text-[11px] font-extrabold uppercase tracking-widest text-white/85">
              {theme.shortCode}
            </span>
          </div>
        )}
      </div>

      <div className="p-4 flex-1 flex flex-col justify-between gap-3">
        <div className="space-y-2">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider truncate">
            <span className="px-1.5 py-0.5 rounded bg-[#EDE722] text-[#08141E] text-[10px] font-extrabold shrink-0">
              Sponsored
            </span>
            <span className="text-[#16B59C] truncate">{business.category}</span>
            {business.city && (
              <>
                <span aria-hidden="true" className="text-slate-500">·</span>
                <span className="text-slate-300 truncate">{business.city}</span>
              </>
            )}
          </div>

          <h3 className="font-display text-2xl font-extrabold italic uppercase text-white group-hover:text-[#EDE722] transition-colors leading-tight line-clamp-1">
            {business.name}
          </h3>

          <div className="flex items-center gap-2">
            <StarDisplay rating={business.averageRating} size="xs" variant="dark" />
            <span className="text-xs font-extrabold text-[#EDE722] tabular-nums">
              {business.reviewCount > 0 ? `${business.averageRating.toFixed(1)}/7` : 'New'}
            </span>
            <span className="text-[11px] text-slate-400 tabular-nums">
              ({business.reviewCount})
            </span>
          </div>

          <p className="text-xs text-slate-300 line-clamp-2 leading-relaxed">
            {business.description || business.address}
          </p>
        </div>

        <div className="pt-3 border-t border-white/10 flex items-center justify-between gap-2 text-xs">
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400 truncate">
            <MapPin className="w-3 h-3 text-[#16B59C] shrink-0" aria-hidden="true" />
            <span className="truncate">Community Sponsor</span>
          </span>
          <span className="inline-flex items-center gap-1 font-extrabold uppercase tracking-wider text-[#EDE722] whitespace-nowrap shrink-0">
            <span>View</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </span>
        </div>
      </div>
    </Link>
  );
}
