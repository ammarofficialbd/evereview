'use client';

import {
  BookOpen,
  Coffee,
  Cpu,
  Film,
  Layers,
  Lightbulb,
  MapPin,
  Package,
  User,
} from 'lucide-react';
import type { ItemCategory } from '@/lib/types';

export function CategoryIcon({
  category,
  className = 'w-5 h-5',
}: {
  category: ItemCategory;
  className?: string;
}) {
  switch (category) {
    case 'Product':
      return <Package className={className} aria-hidden="true" />;
    case 'Place':
      return <MapPin className={className} aria-hidden="true" />;
    case 'Movie & Show':
      return <Film className={className} aria-hidden="true" />;
    case 'Person':
      return <User className={className} aria-hidden="true" />;
    case 'Concept':
      return <Lightbulb className={className} aria-hidden="true" />;
    case 'Food & Drink':
      return <Coffee className={className} aria-hidden="true" />;
    case 'Book':
      return <BookOpen className={className} aria-hidden="true" />;
    case 'Tech & App':
      return <Cpu className={className} aria-hidden="true" />;
    default:
      return <Layers className={className} aria-hidden="true" />;
  }
}
