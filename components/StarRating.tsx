'use client';

import { useState } from 'react';
import { Star } from 'lucide-react';

const RATING_LABELS: Record<number, string> = {
  1: '1 · Awful',
  2: '2 · Poor',
  3: '3 · Fair',
  4: '4 · Okay',
  5: '5 · Good',
  6: '6 · Great',
  7: '7 · Exceptional',
};

const STARS_1_TO_7 = [1, 2, 3, 4, 5, 6, 7] as const;

export function StarDisplay({
  rating,
  size = 'sm',
  variant = 'light',
}: {
  rating: number;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  variant?: 'light' | 'dark';
}) {
  const iconSize =
    size === 'xs'
      ? 'w-3 h-3'
      : size === 'sm'
      ? 'w-3.5 h-3.5'
      : size === 'md'
      ? 'w-4 h-4'
      : 'w-5 h-5';

  const emptyColor = variant === 'dark' ? 'text-white/20' : 'text-[#D6D3C4]';
  const filledColor = variant === 'dark' ? 'text-[#EDE722]' : 'text-[#EAB308]';

  return (
    <div
      className="inline-flex items-center gap-0.5 shrink-0"
      aria-label={`${rating.toFixed(1)} out of 7 stars`}
    >
      {STARS_1_TO_7.map((starIndex) => {
        const filled = rating >= starIndex - 0.25;
        return (
          <Star
            key={starIndex}
            className={`${iconSize} ${
              filled ? `${filledColor} fill-current` : emptyColor
            }`}
            aria-hidden="true"
          />
        );
      })}
    </div>
  );
}

export function StarInput({
  value,
  onChange,
  disabled = false,
}: {
  value: number;
  onChange: (rating: number) => void;
  disabled?: boolean;
}) {
  const [hovered, setHovered] = useState<number | null>(null);
  const activeValue = hovered ?? value;

  return (
    <div className="space-y-2">
      <div
        className="flex flex-wrap items-center gap-1.5"
        role="radiogroup"
        aria-label="Star rating from 1 to 7"
        onMouseLeave={() => setHovered(null)}
      >
        {STARS_1_TO_7.map((star) => {
          const active = star <= activeValue;
          return (
            <button
              key={star}
              type="button"
              disabled={disabled}
              role="radio"
              aria-checked={value === star}
              aria-label={`Rate ${star} out of 7 stars`}
              onMouseEnter={() => setHovered(star)}
              onClick={() => onChange(star)}
              className={`min-w-[38px] sm:min-w-[42px] min-h-[42px] rounded-lg flex flex-col items-center justify-center border transition-transform duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B1219] ${
                active
                  ? 'bg-[#0B1219] border-[#0B1219] text-[#EDE722] scale-[1.03]'
                  : 'bg-[#F6F5EE] border-[#DFDDD0] text-[#9E9B8C] hover:border-[#0B1219]'
              } disabled:opacity-50 disabled:cursor-not-allowed`}
            >
              <Star
                className={`w-4 h-4 ${active ? 'fill-current' : ''}`}
                aria-hidden="true"
              />
              <span className="text-[10px] font-extrabold leading-none mt-0.5 tabular-nums">
                {star}
              </span>
            </button>
          );
        })}
      </div>
      <div className="text-xs font-semibold text-[#0B1219] tabular-nums">
        {RATING_LABELS[activeValue] || 'Select a rating (1–7)'}
      </div>
    </div>
  );
}
