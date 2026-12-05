'use client';

import {
  Briefcase,
  Building2,
  Car,
  Droplets,
  Hammer,
  Laptop,
  Scissors,
  ShoppingBag,
  Thermometer,
  Utensils,
  Wrench,
  Zap,
} from 'lucide-react';
import type { BusinessCategory } from '@/lib/types';

export function BusinessCategoryIcon({
  category,
  className = 'w-5 h-5',
}: {
  category: BusinessCategory;
  className?: string;
}) {
  switch (category) {
    case 'Plumber':
      return <Wrench className={className} aria-hidden="true" />;
    case 'Electrician':
      return <Zap className={className} aria-hidden="true" />;
    case 'HVAC & Heating':
      return <Thermometer className={className} aria-hidden="true" />;
    case 'Contractor':
      return <Hammer className={className} aria-hidden="true" />;
    case 'Auto Repair':
      return <Car className={className} aria-hidden="true" />;
    case 'Restaurant & Cafe':
      return <Utensils className={className} aria-hidden="true" />;
    case 'Salon & Wellness':
      return <Scissors className={className} aria-hidden="true" />;
    case 'Cleaning':
      return <Droplets className={className} aria-hidden="true" />;
    case 'IT & Tech Support':
      return <Laptop className={className} aria-hidden="true" />;
    case 'Legal & Finance':
      return <Briefcase className={className} aria-hidden="true" />;
    case 'Retail & Shop':
      return <ShoppingBag className={className} aria-hidden="true" />;
    default:
      return <Building2 className={className} aria-hidden="true" />;
  }
}
