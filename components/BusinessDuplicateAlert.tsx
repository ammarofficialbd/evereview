'use client';

import Link from 'next/link';
import { AlertTriangle, Edit3, ExternalLink } from 'lucide-react';
import type { BusinessDuplicateMatch, BusinessDuplicateReason } from '@/lib/reviews-service';
import type { BusinessListing } from '@/lib/types';

function formatReasonBadge(reason: BusinessDuplicateReason): string {
  if (reason === 'email') return 'Matched Email';
  if (reason === 'whatsapp') return 'Matched WhatsApp';
  return 'Matched Phone';
}

export function BusinessDuplicateAlert({
  matches,
  currentUserUid,
  onEditExisting,
}: {
  matches: readonly BusinessDuplicateMatch[];
  currentUserUid?: string;
  onEditExisting?: (business: BusinessListing) => void;
}) {
  if (matches.length === 0) return null;

  return (
    <div
      role="alert"
      className="rounded-xl border-2 border-[#E63928] bg-[#E63928]/[0.06] p-4 space-y-3"
    >
      <div className="flex items-start gap-2.5">
        <span className="w-8 h-8 rounded-lg bg-[#E63928] text-white flex items-center justify-center shrink-0 mt-0.5">
          <AlertTriangle className="w-4 h-4" aria-hidden="true" />
        </span>
        <div className="space-y-0.5">
          <div className="text-xs font-extrabold uppercase tracking-wider text-[#9E1C10]">
            Already Saved · Duplicate Business Detected
          </div>
          <p className="text-xs text-[#26323F] leading-relaxed">
            A business page with this email or phone/WhatsApp number already exists in Evereview, so it was not saved again. Duplicate checks match email and phone numbers (not business name).
          </p>
        </div>
      </div>

      <div className="space-y-2">
        {matches.map(({ business, matchedFields, matchedValues }) => {
          const canEditOwn = Boolean(
            onEditExisting && currentUserUid && business.ownerUid === currentUserUid
          );
          const isPublished = business.status === 'published';
          return (
            <div
              key={business.id}
              className="rounded-lg bg-white border border-[#E63928]/35 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  {matchedFields.map((reason) => (
                    <span
                      key={reason}
                      className="px-2 py-0.5 rounded bg-[#FEF2F2] border border-[#FECACA] text-[#9E1C10] text-[10px] font-extrabold uppercase tracking-wider"
                    >
                      {formatReasonBadge(reason)}
                    </span>
                  ))}
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-extrabold uppercase tracking-wider ${
                      isPublished
                        ? 'bg-[#DDF4F1] text-[#0B6D67]'
                        : 'bg-[#FEF3C7] text-[#92400E]'
                    }`}
                  >
                    {isPublished ? 'Published' : 'Private Draft'}
                  </span>
                </div>

                <div className="text-sm font-extrabold text-[#08141E] truncate">
                  {business.name}{' '}
                  <span className="font-semibold text-xs text-[#5A606B]">
                    · {business.category}
                  </span>
                </div>

                <div className="text-xs text-[#4B525C] truncate">
                  {business.address}
                </div>

                {matchedValues.length > 0 && (
                  <div className="text-[11px] font-semibold text-[#9E1C10] truncate">
                    Matched: {matchedValues.join(' · ')}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {canEditOwn && (
                  <button
                    type="button"
                    onClick={() => onEditExisting?.(business)}
                    className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-lg border border-[#08141E] bg-white text-[#08141E] text-xs font-bold uppercase tracking-wider hover:bg-[#FAF9F5] transition-colors"
                  >
                    <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Edit Existing</span>
                  </button>
                )}

                <Link
                  href={`/businesses/${business.id}`}
                  className="inline-flex items-center gap-1.5 min-h-[36px] px-3.5 py-1.5 rounded-lg bg-[#08141E] text-[#EDE722] text-xs font-extrabold uppercase tracking-wider hover:bg-[#13293F] transition-colors"
                >
                  <span>Open Existing Page</span>
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                </Link>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
