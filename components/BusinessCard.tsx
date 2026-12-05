'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowRight, MapPin } from 'lucide-react';
import { getBusinessCategoryTheme, type BusinessListing } from '@/lib/types';
import { formatDistanceLabel } from '@/lib/geo';
import { BusinessCategoryIcon } from './BusinessCategoryIcon';
import { StarDisplay } from './StarRating';

export function BusinessCard({
  business,
  distanceKm,
  showStatus = false,
  sponsoredLabel,
}: {
  business: BusinessListing;
  distanceKm?: number;
  showStatus?: boolean;
  sponsoredLabel?: string;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const theme = getBusinessCategoryTheme(business.category);
  const hasReviews = business.reviewCount > 0;
  const formattedAvg = hasReviews ? business.averageRating.toFixed(1) : '—';
  const coverPhoto = business.photos[0] || '';
  const showPhoto = Boolean(coverPhoto) && !imgFailed;
  const isSponsoredDisplay = Boolean(sponsoredLabel);
  const hasOwnerProfile =
    business.listingMode === 'profile' &&
    Boolean(business.ownerName) &&
    business.ownerName !== 'Independent Listing';

  return (
    <Link
      href={`/businesses/${business.id}`}
      className={`group relative rounded-2xl border p-4 flex items-stretch gap-4 min-h-[208px] overflow-hidden transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#08141E] ${
        isSponsoredDisplay
          ? 'bg-[#FFFDF2] border-[#D8D219] hover:border-[#08141E] shadow-xs'
          : 'bg-white border-[#E2E0D4] hover:border-[#08141E]'
      }`}
    >
      {/* Hanging top-right vertical category ribbon */}
      <div
        className={`absolute top-0 right-4 w-10 pt-2 pb-1.5 rounded-b-lg bg-gradient-to-b ${theme.gradient} text-white flex flex-col items-center gap-0.5 shadow-sm`}
        aria-hidden="true"
      >
        <BusinessCategoryIcon category={business.category} className="w-3.5 h-3.5 opacity-95" />
        <span className="text-[8px] font-extrabold uppercase tracking-wider leading-none opacity-95">
          {theme.shortCode}
        </span>
      </div>

      {/* Left Thumbnail or Structured Category Tile */}
      <div
        className={`relative w-22 sm:w-26 shrink-0 rounded-xl overflow-hidden bg-gradient-to-br ${theme.gradient} text-white flex flex-col justify-between p-3`}
      >
        {showPhoto ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={coverPhoto}
            alt={business.name}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="absolute inset-0 w-full h-full object-cover"
          />
        ) : (
          <>
            <span className="text-[11px] font-extrabold tracking-wider uppercase opacity-90">
              {theme.shortCode}
            </span>
            <BusinessCategoryIcon category={business.category} className="w-6 h-6 opacity-95" />
          </>
        )}
      </div>

      {/* Right Content */}
      <div className="flex-1 min-w-0 flex flex-col justify-between py-0.5">
        <div className="pr-12 space-y-1.5">
          <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-[#5A606B]">
            {isSponsoredDisplay ? (
              <span className="px-1.5 py-0.5 rounded-[3px] bg-[#08141E] text-[#EDE722] shrink-0">
                {sponsoredLabel || 'Sponsored'}
              </span>
            ) : (
              <span className="px-1.5 py-0.5 rounded-[3px] bg-[#16B59C]/20 text-[#0A6B5C] shrink-0">
                BUSINESS
              </span>
            )}
            <span className="text-[#08141E] truncate">{business.category}</span>
            {showStatus && (
              <>
                <span aria-hidden="true">·</span>
                <span
                  className={
                    business.status === 'published' ? 'text-[#148F55]' : 'text-[#D97706]'
                  }
                >
                  {business.status === 'published' ? 'Published' : 'Private Draft'}
                </span>
              </>
            )}
          </div>

          <h3 className="font-display text-xl sm:text-2xl font-extrabold italic uppercase leading-[1.02] text-[#08141E] group-hover:text-[#0E948C] transition-colors line-clamp-2">
            {business.name}
          </h3>

          <div className="flex items-center gap-1.5 text-xs text-[#4B525C] truncate">
            <MapPin className="w-3.5 h-3.5 text-[#E63928] shrink-0" aria-hidden="true" />
            <span className="truncate">{business.city || business.address}</span>
            {typeof distanceKm === 'number' && Number.isFinite(distanceKm) && (
              <span className="font-bold text-[#0E948C] whitespace-nowrap shrink-0">
                · {formatDistanceLabel(distanceKm)}
              </span>
            )}
          </div>

          {hasOwnerProfile && (
            <div className="text-[11px] font-semibold text-[#5A606B] truncate">
              Profile: {business.ownerName}
            </div>
          )}

          {business.services.length > 0 ? (
            <div className="flex flex-wrap items-center gap-1 pt-0.5">
              {business.services.slice(0, 4).map((service) => (
                <span
                  key={service}
                  className="inline-block px-1.5 py-0.5 rounded-[5px] bg-[#F4F3EC] border border-[#E2E0D4] text-[10px] font-bold text-[#26323F] truncate max-w-[125px]"
                >
                  {service}
                </span>
              ))}
              {business.services.length > 4 && (
                <span className="inline-block px-1.5 py-0.5 rounded-[5px] bg-[#08141E] text-[#EDE722] text-[10px] font-extrabold tabular-nums shrink-0">
                  +{business.services.length - 4}
                </span>
              )}
            </div>
          ) : (
            business.description && (
              <p className="text-[11px] text-[#5A606B] line-clamp-2 leading-snug">
                {business.description}
              </p>
            )
          )}
        </div>

        <div className="pt-3 mt-2 border-t border-[#F0EFE7] flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="font-display text-lg font-extrabold italic tabular-nums text-[#08141E] leading-none">
              {formattedAvg}
              <span className="text-[11px] font-bold not-italic text-[#6B7280]">/7</span>
            </span>
            <StarDisplay rating={hasReviews ? business.averageRating : 0} size="xs" />
            <span className="text-[11px] font-semibold text-[#6B7280] tabular-nums hidden sm:inline">
              ({business.reviewCount})
            </span>
          </div>
          <span className="inline-flex items-center gap-1 text-xs font-extrabold uppercase tracking-wider text-[#08141E] group-hover:text-[#0E948C] group-hover:translate-x-0.5 transition-all whitespace-nowrap shrink-0">
            <span>Open</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </span>
        </div>
      </div>
    </Link>
  );
}
