'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowRight, ExternalLink, Megaphone } from 'lucide-react';
import { sanitizeAdDestinationUrl, sanitizeExternalUrl } from '@/lib/geo';
import type { SiteAd } from '@/lib/types';

export function SponsoredAdFeedCard({ ad }: { ad: SiteAd }) {
  const [imgFailed, setImgFailed] = useState(false);
  const safeImg = sanitizeExternalUrl(ad.imageUrl || '');
  const showPhoto = Boolean(safeImg) && !imgFailed;
  const dest = sanitizeAdDestinationUrl(ad.targetUrl);
  const safeHref = dest.url || '/ads';
  const isExternal = Boolean(dest.url && dest.isExternal);

  const inner = (
    <>
      <div className="relative w-[108px] sm:w-[126px] shrink-0 bg-gradient-to-br from-[#0F766E] via-[#16B59C] to-[#08141E] overflow-hidden flex flex-col justify-between p-3 text-white">
        {showPhoto ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={safeImg}
              alt={ad.title}
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="absolute inset-0 w-full h-full object-cover group-hover:scale-[1.04] transition-transform duration-200"
            />
            <div
              className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/15 to-transparent"
              aria-hidden="true"
            />
          </>
        ) : (
          <div className="relative z-10 flex-1 flex flex-col items-center justify-center gap-2">
            <div className="w-12 h-12 rounded-xl bg-[#08141E]/25 border border-white/25 flex items-center justify-center">
              <Megaphone className="w-6 h-6 text-[#EDE722]" aria-hidden="true" />
            </div>
            <span className="font-display text-lg font-extrabold italic uppercase tracking-wider text-white/90 leading-none">
              AD
            </span>
          </div>
        )}

        <div className="relative z-10 mt-auto pt-2 flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider">
          <span className="truncate drop-shadow-xs">SPONSOR</span>
        </div>
      </div>

      <div className="flex-1 min-w-0 p-4 flex flex-col justify-between gap-2.5 relative">
        <div
          className="absolute top-0 right-3.5 w-10 pt-2 pb-1.5 rounded-b-md bg-gradient-to-b from-[#08141E] to-[#13293D] text-[#EDE722] flex flex-col items-center gap-0.5 shadow-sm"
          aria-hidden="true"
        >
          <Megaphone className="w-3.5 h-3.5" />
          <span className="text-[8px] font-extrabold uppercase tracking-wider leading-none">
            ADS
          </span>
        </div>

        <div className="pr-11 space-y-1.5">
          <div className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider truncate">
            <span className="px-1.5 py-0.5 rounded-[3px] bg-[#08141E] text-[#EDE722] shrink-0">
              {ad.badgeText || 'Sponsored'}
            </span>
            <span aria-hidden="true" className="text-[#8A8778]">
              ·
            </span>
            <span className="text-[#0E948C] truncate">
              {ad.eyebrow || 'Featured Partner'}
            </span>
          </div>

          <h3 className="font-display text-xl sm:text-2xl font-extrabold italic uppercase leading-[0.98] text-[#08141E] group-hover:text-[#0E948C] transition-colors line-clamp-1">
            {ad.title}
          </h3>

          <p className="text-xs text-[#26323F] line-clamp-2 leading-snug">
            {ad.description || 'Featured community sponsor on Evereview.'}
          </p>
        </div>

        <div className="pt-2 border-t border-[#ECE9D6] flex items-center justify-between gap-2 text-xs font-extrabold text-[#08141E] group-hover:text-[#0E948C]">
          <span className="truncate">{ad.ctaLabel || 'Visit Sponsor'}</span>
          {isExternal ? (
            <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          ) : (
            <ArrowRight
              className="w-3.5 h-3.5 shrink-0 group-hover:translate-x-0.5 transition-transform"
              aria-hidden="true"
            />
          )}
        </div>
      </div>
    </>
  );

  const cardClasses =
    'group relative bg-[#FFFDF2] rounded-2xl border border-[#D8D219] hover:border-[#08141E] overflow-hidden flex items-stretch min-h-[208px] shadow-xs transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#08141E]';

  if (isExternal) {
    return (
      <a
        href={safeHref}
        target="_blank"
        rel="noopener noreferrer"
        className={cardClasses}
      >
        {inner}
      </a>
    );
  }

  return (
    <Link href={safeHref} className={cardClasses}>
      {inner}
    </Link>
  );
}
