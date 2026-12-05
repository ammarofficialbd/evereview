'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Globe } from 'lucide-react';
import { sanitizeExternalUrl } from '@/lib/geo';
import { getCategoryTheme, type ReviewItem } from '@/lib/types';
import { CategoryIcon } from './CategoryIcon';
import { StarDisplay } from './StarRating';

const LEFT_PANEL_BACKDROP: Record<string, string> = {
  Product: 'from-[#9CC5E8] via-[#4C8CC7] to-[#1D4E89]',
  Place: 'from-[#F48B7B] via-[#E63928] to-[#8C1B10]',
  'Movie & Show': 'from-[#6ED3B4] via-[#169E73] to-[#0A5740]',
  Person: 'from-[#7CC4F2] via-[#0284C7] to-[#074A70]',
  Concept: 'from-[#F9B45C] via-[#E87A1E] to-[#9A4209]',
  'Food & Drink': 'from-[#F7E754] via-[#E3B817] to-[#9E7506]',
  Book: 'from-[#8FA2F6] via-[#4F46E5] to-[#2B2680]',
  'Tech & App': 'from-[#5ED4CC] via-[#0D9488] to-[#0E544E]',
  Other: 'from-[#94A3B8] via-[#475569] to-[#1E293B]',
};

export function ItemCard({
  item,
  rank,
  sponsoredLabel,
}: {
  item: ReviewItem;
  rank?: number;
  sponsoredLabel?: string;
}) {
  const theme = getCategoryTheme(item.category);
  const hasReviews = item.reviewCount > 0;
  const formattedAvg = hasReviews ? item.averageRating.toFixed(1) : '0.0';
  const safeImageUrl = sanitizeExternalUrl(item.imageUrl || '');
  const [imgFailed, setImgFailed] = useState(false);
  const showPhoto = Boolean(safeImageUrl) && !imgFailed;
  const panelGradient = LEFT_PANEL_BACKDROP[item.category] || theme.gradient;
  const isSponsoredDisplay = Boolean(sponsoredLabel);

  return (
    <Link
      href={`/items/${item.id}`}
      className={`group relative rounded-2xl border overflow-hidden flex items-stretch min-h-[208px] transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#08141E] ${
        isSponsoredDisplay
          ? 'bg-[#FFFDF2] border-[#D8D219] hover:border-[#08141E] shadow-xs'
          : 'bg-white border-[#E2E0D4] hover:border-[#08141E]'
      }`}
    >
      {/* Left Vertical Visual / Photo Strip matching attached reference cards */}
      <div
        className={`relative w-[108px] sm:w-[126px] shrink-0 bg-gradient-to-br ${panelGradient} overflow-hidden flex flex-col justify-between p-3`}
      >
        {showPhoto ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={safeImageUrl}
              alt={item.name}
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="absolute inset-0 w-full h-full object-cover group-hover:scale-[1.04] transition-transform duration-200"
            />
            <div
              className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/10 to-transparent"
              aria-hidden="true"
            />
          </>
        ) : (
          <div className="relative z-10 flex-1 flex flex-col items-center justify-center gap-2 text-white">
            <div className="w-12 h-12 rounded-xl bg-[#08141E]/25 border border-white/25 backdrop-blur-xs flex items-center justify-center shadow-inner">
              <CategoryIcon category={item.category} className="w-6 h-6 text-white" />
            </div>
            <span className="font-display text-lg font-extrabold italic uppercase tracking-wider text-white/90 leading-none">
              {theme.shortCode}
            </span>
          </div>
        )}

        <div className="relative z-10 mt-auto pt-2 flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider text-white">
          <span className="truncate drop-shadow-xs">
            {hasReviews ? `${formattedAvg}/7` : 'NEW'}
          </span>
        </div>
      </div>

      {/* Right Editorial Info Column */}
      <div className="flex-1 min-w-0 p-4 flex flex-col justify-between gap-2.5 relative">
        {/* Hanging top-right vertical category ribbon matching reference cards */}
        <div
          className={`absolute top-0 right-3.5 w-10 pt-2 pb-1.5 rounded-b-md bg-gradient-to-b ${theme.gradient} text-white flex flex-col items-center gap-0.5 shadow-sm`}
          aria-hidden="true"
        >
          <CategoryIcon category={item.category} className="w-3.5 h-3.5 opacity-95" />
          <span className="text-[8px] font-extrabold uppercase tracking-wider leading-none opacity-95">
            {theme.shortCode}
          </span>
        </div>

        <div className="pr-11 space-y-1.5">
          <div className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider truncate">
            {isSponsoredDisplay ? (
              <span className="px-1.5 py-0.5 rounded-[3px] bg-[#08141E] text-[#EDE722] shrink-0">
                {sponsoredLabel || 'Sponsored'}
              </span>
            ) : (
              <span
                className={`px-1.5 py-0.5 rounded-[3px] shrink-0 ${
                  typeof rank !== 'number' && item.category === 'Person'
                    ? 'bg-[#0284C7] text-white'
                    : 'bg-[#EDE722] text-[#08141E]'
                }`}
              >
                {typeof rank === 'number'
                  ? `#${rank} TOP`
                  : item.category === 'Person'
                  ? 'PERSON'
                  : 'ITEM'}
              </span>
            )}
            {item.brand && (
              <span className="px-1.5 py-0.5 rounded-[3px] bg-[#08141E] text-white shrink-0">
                {item.brand}
              </span>
            )}
            {item.category === 'Person' && item.country && (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[3px] bg-[#0E948C]/15 text-[#08141E] shrink-0">
                <Globe className="w-2.5 h-2.5 text-[#0E948C]" aria-hidden="true" />
                <span>{item.country}</span>
              </span>
            )}
            <span aria-hidden="true" className="text-[#8A8778]">·</span>
            <span className="text-[#5A606B] truncate">
              {item.category}
              {item.subCategory ? ` › ${item.subCategory}` : ''}
            </span>
          </div>

          <h3 className="font-display text-xl sm:text-2xl font-extrabold italic uppercase leading-[0.98] text-[#08141E] group-hover:text-[#0E948C] transition-colors line-clamp-1">
            {item.name}
          </h3>

          <div className="flex items-center gap-2">
            <span className="font-display text-xl sm:text-2xl font-extrabold italic tabular-nums text-[#08141E] leading-none">
              {hasReviews ? formattedAvg : '—'}
              <span className="text-xs font-bold not-italic text-[#6B7280] ml-0.5">/7</span>
            </span>
            <StarDisplay rating={hasReviews ? item.averageRating : 0} size="xs" />
          </div>

          <div className="text-[11px] text-[#6B7280] truncate">
            Added by {item.createdByName}
          </div>
        </div>

        {/* Hairline summary rows matching 2e / 3e standings rows */}
        <div className="border-t border-[#F0EFE7] pt-2 space-y-1.5 text-xs">
          <p className="text-[#26323F] line-clamp-1 leading-snug">
            {item.description || 'Open page to read details or submit a 1–7 star rating.'}
          </p>
          <div className="flex items-center justify-between gap-2 text-[11px] text-[#5A606B]">
            <span>1–7 Star Scale</span>
            <span className="font-bold text-[#08141E] tabular-nums">
              {item.reviewCount} {item.reviewCount === 1 ? 'review' : 'reviews'}
            </span>
          </div>
        </div>

        {/* Bottom action strip */}
        <div className="pt-2 border-t border-[#F0EFE7] flex items-center justify-between gap-2 text-xs font-extrabold text-[#0E948C]">
          <span className="truncate">Rate &amp; View Reviews</span>
          <ArrowRight
            className="w-3.5 h-3.5 shrink-0 group-hover:translate-x-0.5 transition-transform"
            aria-hidden="true"
          />
        </div>
      </div>
    </Link>
  );
}
