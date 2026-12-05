export const ITEM_CATEGORIES = [
  'Product',
  'Place',
  'Movie & Show',
  'Person',
  'Concept',
  'Food & Drink',
  'Book',
  'Tech & App',
  'Other',
] as const;

export type DefaultItemCategory = (typeof ITEM_CATEGORIES)[number];
export type ItemCategory = string;

export const MAX_SUBCATEGORIES_PER_CATEGORY = 250;

export interface SubCategoryGroup {
  label: string;
  items: readonly string[];
}

export const LEGACY_PERSON_SUBCATEGORIES = [
  'Creator & Educator',
  'Author & Speaker',
  'Artist & Musician',
  'Athlete',
  'Public Figure',
  'Other Person',
] as const;

export const PERSON_SUBCATEGORY_GROUPS: readonly SubCategoryGroup[] = [
  {
    label: 'Healthcare & Medical',
    items: [
      'Doctor',
      'General Physician',
      'Cardiologist',
      'Dentist',
      'Dermatologist',
      'Neurologist',
      'Surgeon',
      'Pediatrician',
      'Gynecologist',
      'Psychiatrist',
      'Therapist',
      'Physiotherapist',
      'Psychologist',
      'Nutritionist',
      'Pharmacist',
      'Nurse',
      'Medical Specialist',
    ],
  },
  {
    label: 'Education',
    items: [
      'School Teacher',
      'University Professor',
      'Lecturer',
      'Private Tutor',
      'Online Instructor',
      'Academic Researcher',
      'Education Consultant',
      'Career Counselor',
      'Trainer',
      'Coach',
    ],
  },
  {
    label: 'Politics & Government',
    items: [
      'President',
      'Prime Minister',
      'Politician',
      'Member of Parliament',
      'Mayor',
      'Minister',
      'Government Official',
      'Diplomat',
      'Political Leader',
      'Activist',
    ],
  },
  {
    label: 'Entertainment & Media',
    items: [
      'Actor',
      'Actress',
      'Singer',
      'Musician',
      'Director',
      'Film Producer',
      'Comedian',
      'TV Presenter',
      'Journalist',
      'News Anchor',
      'Content Creator',
      'YouTuber',
      'Influencer',
      'Streamer',
    ],
  },
  {
    label: 'Business & Entrepreneurship',
    items: [
      'Entrepreneur',
      'CEO',
      'Founder',
      'Co-Founder',
      'Business Consultant',
      'Investor',
      'Business Coach',
      'Marketing Expert',
      'Sales Professional',
      'Corporate Executive',
    ],
  },
  {
    label: 'Technology & IT',
    items: [
      'Software Engineer',
      'Web Developer',
      'App Developer',
      'Cybersecurity Expert',
      'Data Scientist',
      'AI Engineer',
      'UI/UX Designer',
      'IT Consultant',
      'System Administrator',
      'Tech Influencer',
    ],
  },
  {
    label: 'Legal & Law',
    items: [
      'Lawyer',
      'Advocate',
      'Barrister',
      'Judge',
      'Legal Consultant',
      'Attorney',
      'Notary Public',
      'Legal Researcher',
    ],
  },
  {
    label: 'Sports & Fitness',
    items: [
      'Footballer',
      'Cricketer',
      'Basketball Player',
      'Athlete',
      'Coach',
      'Fitness Trainer',
      'Personal Trainer',
      'Referee',
      'Sports Commentator',
      'Sports Manager',
    ],
  },
  {
    label: 'Arts & Creative',
    items: [
      'Photographer',
      'Graphic Designer',
      'Fashion Designer',
      'Architect',
      'Writer',
      'Author',
      'Poet',
      'Artist',
      'Illustrator',
      'Animator',
    ],
  },
  {
    label: 'Religion & Spirituality',
    items: [
      'Religious Scholar',
      'Islamic Scholar',
      'Imam',
      'Pastor',
      'Priest',
      'Monk',
      'Spiritual Teacher',
      'Religious Speaker',
    ],
  },
  {
    label: 'Science & Research',
    items: [
      'Scientist',
      'Physicist',
      'Chemist',
      'Biologist',
      'Researcher',
      'Environmental Scientist',
      'Astronomer',
      'Economist',
    ],
  },
  {
    label: 'Public Services & Professionals',
    items: [
      'Police Officer',
      'Firefighter',
      'Military Officer',
      'Civil Servant',
      'Social Worker',
      'NGO Worker',
      'Consultant',
      'Human Rights Advocate',
    ],
  },
  {
    label: 'Lifestyle & Personal Services',
    items: [
      'Life Coach',
      'Relationship Counselor',
      'Career Coach',
      'Personal Stylist',
      'Makeup Artist',
      'Hair Stylist',
      'Travel Guide',
      'Chef',
      'Event Planner',
    ],
  },
  {
    label: 'Finance & Economics',
    items: [
      'Banker',
      'Financial Advisor',
      'Accountant',
      'Auditor',
      'Economist',
      'Financial Analyst',
      'Tax Consultant',
      'Insurance Advisor',
    ],
  },
  {
    label: 'Famous & Historical People',
    items: [
      'Celebrity',
      'Billionaire',
      'Royal Family Member',
      'Historical Figure',
      'Nobel Laureate',
      'Philanthropist',
      'Public Speaker',
      'Social Activist',
    ],
  },
];

const PERSON_UNIQUE_SUBCATEGORIES: readonly string[] = Array.from(
  new Set(PERSON_SUBCATEGORY_GROUPS.flatMap((group) => group.items))
);

export function getPersonSubCategoryGroups(
  liveSubCategories: readonly string[]
): SubCategoryGroup[] {
  const liveByLower = new Map<string, string>();
  for (const sub of liveSubCategories) {
    const clean = sub.trim();
    if (clean && !liveByLower.has(clean.toLowerCase())) {
      liveByLower.set(clean.toLowerCase(), clean);
    }
  }

  const matchedLower = new Set<string>();
  const groups: SubCategoryGroup[] = [];

  for (const group of PERSON_SUBCATEGORY_GROUPS) {
    const groupItems: string[] = [];
    for (const item of group.items) {
      const liveMatch = liveByLower.get(item.toLowerCase());
      if (liveMatch) {
        groupItems.push(liveMatch);
        matchedLower.add(liveMatch.toLowerCase());
      }
    }
    if (groupItems.length > 0) {
      groups.push({ label: group.label, items: groupItems });
    }
  }

  const customItems = liveSubCategories
    .map((s) => s.trim())
    .filter((s) => s && !matchedLower.has(s.toLowerCase()));

  if (customItems.length > 0) {
    groups.push({ label: 'Other & Custom Roles', items: customItems });
  }

  return groups;
}

export const ITEM_SUBCATEGORIES: Record<DefaultItemCategory, readonly string[]> = {
  Product: [
    'Mobile & Tab',
    'Laptop',
    'Computer Equipment',
    'Audio & Wearables',
    'Camera & Photo',
    'Home Products',
    'Kitchen Products',
    'Home Appliances',
    'Gaming & Console',
    'Fashion & Accessories',
    'Beauty & Personal Care',
    'Sports & Fitness',
    'Tools & Hardware',
    'Other Product',
  ],
  'Tech & App': [
    'Mobile App',
    'Web App & SaaS',
    'AI Tool',
    'Desktop Software',
    'Developer Tool',
    'Video Game',
    'Other Tech',
  ],
  Place: [
    'City & Destination',
    'Hotel & Stay',
    'Park & Nature',
    'Museum & Landmark',
    'Neighborhood',
    'Other Place',
  ],
  'Movie & Show': [
    'Movie',
    'TV Series',
    'Anime',
    'Documentary',
    'Short Film',
    'Other Screen',
  ],
  'Food & Drink': [
    'Coffee & Tea',
    'Snacks & Pantry',
    'Beverage',
    'Dish & Cuisine',
    'Bakery & Dessert',
    'Other Food',
  ],
  Book: [
    'Fiction',
    'Non-Fiction',
    'Tech & Business',
    'Self-Help',
    'Biography',
    'Other Book',
  ],
  Person: PERSON_UNIQUE_SUBCATEGORIES,
  Concept: [
    'Work & Productivity',
    'Lifestyle & Habit',
    'Technology Trend',
    'Philosophy & Idea',
    'Other Concept',
  ],
  Other: ['General'],
};

export const FEATURED_PRODUCT_SUBCATEGORIES = [
  'Mobile & Tab',
  'Laptop',
  'Computer Equipment',
  'Home Products',
  'Kitchen Products',
  'Audio & Wearables',
  'Home Appliances',
  'Gaming & Console',
] as const;

export const DEFAULT_BRANDS = [
  'Apple',
  'Samsung',
  'Sony',
  'Google',
  'Microsoft',
  'Dell',
  'HP',
  'Lenovo',
  'Asus',
  'Logitech',
  'LG',
  'Dyson',
  'Ninja',
  'Philips',
  'Xiaomi',
  'OnePlus',
  'Canon',
  'Nikon',
  'Nike',
  'Adidas',
  'Honda',
  'Toyota',
] as const;

export const DEFAULT_COUNTRIES = [
  'Afghanistan',
  'Albania',
  'Algeria',
  'Andorra',
  'Angola',
  'Antigua and Barbuda',
  'Argentina',
  'Armenia',
  'Australia',
  'Austria',
  'Azerbaijan',
  'Bahamas',
  'Bahrain',
  'Bangladesh',
  'Barbados',
  'Belarus',
  'Belgium',
  'Belize',
  'Benin',
  'Bhutan',
  'Bolivia',
  'Bosnia and Herzegovina',
  'Botswana',
  'Brazil',
  'Brunei',
  'Bulgaria',
  'Burkina Faso',
  'Burundi',
  'Cabo Verde',
  'Cambodia',
  'Cameroon',
  'Canada',
  'Central African Republic',
  'Chad',
  'Chile',
  'China',
  'Colombia',
  'Comoros',
  'Congo',
  'Costa Rica',
  'Croatia',
  'Cuba',
  'Cyprus',
  'Czech Republic',
  'Democratic Republic of the Congo',
  'Denmark',
  'Djibouti',
  'Dominica',
  'Dominican Republic',
  'Ecuador',
  'Egypt',
  'El Salvador',
  'Equatorial Guinea',
  'Eritrea',
  'Estonia',
  'Eswatini',
  'Ethiopia',
  'Fiji',
  'Finland',
  'France',
  'Gabon',
  'Gambia',
  'Georgia',
  'Germany',
  'Ghana',
  'Greece',
  'Grenada',
  'Guatemala',
  'Guinea',
  'Guinea-Bissau',
  'Guyana',
  'Haiti',
  'Honduras',
  'Hong Kong',
  'Hungary',
  'Iceland',
  'India',
  'Indonesia',
  'Iran',
  'Iraq',
  'Ireland',
  'Israel',
  'Italy',
  'Ivory Coast',
  'Jamaica',
  'Japan',
  'Jordan',
  'Kazakhstan',
  'Kenya',
  'Kiribati',
  'Kosovo',
  'Kuwait',
  'Kyrgyzstan',
  'Laos',
  'Latvia',
  'Lebanon',
  'Lesotho',
  'Liberia',
  'Libya',
  'Liechtenstein',
  'Lithuania',
  'Luxembourg',
  'Macau',
  'Madagascar',
  'Malawi',
  'Malaysia',
  'Maldives',
  'Mali',
  'Malta',
  'Marshall Islands',
  'Mauritania',
  'Mauritius',
  'Mexico',
  'Micronesia',
  'Moldova',
  'Monaco',
  'Mongolia',
  'Montenegro',
  'Morocco',
  'Mozambique',
  'Myanmar',
  'Namibia',
  'Nauru',
  'Nepal',
  'Netherlands',
  'New Zealand',
  'Nicaragua',
  'Niger',
  'Nigeria',
  'North Korea',
  'North Macedonia',
  'Norway',
  'Oman',
  'Pakistan',
  'Palau',
  'Palestine',
  'Panama',
  'Papua New Guinea',
  'Paraguay',
  'Peru',
  'Philippines',
  'Poland',
  'Portugal',
  'Puerto Rico',
  'Qatar',
  'Romania',
  'Russia',
  'Rwanda',
  'Saint Kitts and Nevis',
  'Saint Lucia',
  'Saint Vincent and the Grenadines',
  'Samoa',
  'San Marino',
  'Sao Tome and Principe',
  'Saudi Arabia',
  'Senegal',
  'Serbia',
  'Seychelles',
  'Sierra Leone',
  'Singapore',
  'Slovakia',
  'Slovenia',
  'Solomon Islands',
  'Somalia',
  'South Africa',
  'South Korea',
  'South Sudan',
  'Spain',
  'Sri Lanka',
  'Sudan',
  'Suriname',
  'Sweden',
  'Switzerland',
  'Syria',
  'Taiwan',
  'Tajikistan',
  'Tanzania',
  'Thailand',
  'Timor-Leste',
  'Togo',
  'Tonga',
  'Trinidad and Tobago',
  'Tunisia',
  'Turkey',
  'Turkmenistan',
  'Tuvalu',
  'Uganda',
  'Ukraine',
  'United Arab Emirates',
  'United Kingdom',
  'United States',
  'Uruguay',
  'Uzbekistan',
  'Vanuatu',
  'Vatican City',
  'Venezuela',
  'Vietnam',
  'Yemen',
  'Zambia',
  'Zimbabwe',
] as const;

export const BUSINESS_CATEGORIES = [
  'Plumber',
  'Electrician',
  'HVAC & Heating',
  'Contractor',
  'Auto Repair',
  'Restaurant & Cafe',
  'Salon & Wellness',
  'Cleaning',
  'IT & Tech Support',
  'Legal & Finance',
  'Retail & Shop',
  'Other Service',
] as const;

export type DefaultBusinessCategory = (typeof BUSINESS_CATEGORIES)[number];
export type BusinessCategory = string;

export const MAX_SERVICES_PER_BUSINESS_CATEGORY = 100;

export const DEFAULT_BUSINESS_SERVICES: Record<
  DefaultBusinessCategory,
  readonly string[]
> = {
  Plumber: [
    'Gas Line Service',
    'Heating',
    'Boiler Repair',
    'Leak Detection',
    'Drain Cleaning',
    'Pipe Installation',
    'Water Heater Repair',
    'Emergency Plumbing',
  ],
  Electrician: [
    'Wiring & Rewiring',
    'Panel Upgrade',
    'EV Charger Install',
    'Lighting Installation',
    'Fault Diagnostics',
    'Outlet & Switch Repair',
    'Backup Generator',
  ],
  'HVAC & Heating': [
    'Boiler Servicing',
    'Furnace Repair',
    'AC Installation',
    'Central Heating',
    'Heat Pump Service',
    'Duct Cleaning',
    'Thermostat Setup',
  ],
  Contractor: [
    'Home Renovation',
    'Kitchen Remodeling',
    'Bathroom Remodel',
    'Roofing & Siding',
    'Flooring & Tiling',
    'Drywall & Painting',
    'Carpentry',
  ],
  'Auto Repair': [
    'Engine Diagnostics',
    'Brake Repair',
    'Oil Change',
    'AC & Heating Service',
    'Tire & Alignment',
    'Battery & Electrical',
    'Transmission Service',
  ],
  'Restaurant & Cafe': [
    'Dine-In',
    'Takeout',
    'Delivery',
    'Catering',
    'Specialty Coffee',
    'Bakery & Pastry',
    'Private Events',
  ],
  'Salon & Wellness': [
    'Haircut & Styling',
    'Hair Coloring',
    'Facial & Skincare',
    'Massage Therapy',
    'Manicure & Pedicure',
    'Bridal Makeup',
    'Spa Packages',
  ],
  Cleaning: [
    'Home Deep Cleaning',
    'Office Cleaning',
    'Move-In / Move-Out',
    'Carpet & Upholstery',
    'Window Cleaning',
    'Post-Construction',
  ],
  'IT & Tech Support': [
    'Laptop & PC Repair',
    'Network & Wi-Fi Setup',
    'Data Recovery',
    'Phone & Tablet Repair',
    'Cloud & Security',
    'Smart Home Setup',
  ],
  'Legal & Finance': [
    'Tax Preparation',
    'Bookkeeping & Audit',
    'Contract Review',
    'Business Formation',
    'Immigration Law',
    'Real Estate Closing',
  ],
  'Retail & Shop': [
    'In-Store Pickup',
    'Local Delivery',
    'Custom Orders',
    'Repair & Warranty',
    'Gift Wrapping',
    'Wholesale Supply',
  ],
  'Other Service': [
    'Consultation',
    'On-Site Visit',
    'Custom Service',
    'Maintenance Plan',
    'Emergency Support',
  ],
};

export type BusinessStatus = 'draft' | 'published';
export type BusinessListingMode = 'profile' | 'standalone';
export type BusinessListingTier = 'free' | 'paid' | 'featured';
export type ReviewTargetType = 'item' | 'business';

export const ADMIN_EMAIL = 'ammarofficialbd@gmail.com';

export const AD_PLACEMENTS = [
  'hero',
  'map_slot_1',
  'map_slot_2',
  'directory_banner',
] as const;

export type AdPlacement = (typeof AD_PLACEMENTS)[number];
export type AdStatus = 'active' | 'paused';
export type AdRequestStatus = 'pending' | 'approved' | 'declined';
export type AdLinkedTargetType = 'custom' | 'item' | 'business';

export const DONATION_CURRENCIES = ['USD', 'BDT', 'EUR', 'GBP'] as const;
export type DonationCurrency = (typeof DONATION_CURRENCIES)[number];

export const WEBSITE_PLATFORMS = [
  'Google',
  'Google Maps',
  'Facebook Page',
  'Instagram',
  'LinkedIn',
  'YouTube',
  'TikTok',
  'X (Twitter)',
  'WordPress',
  'Wix',
  'Shopify',
  'Webflow',
  'Etsy',
  'Blogger',
  'Custom Website',
] as const;

export const VALIDATION_LIMITS = {
  ITEM_ID_MAX: 64,
  ITEM_NAME_MIN: 1,
  ITEM_NAME_MAX: 100,
  CATEGORY_MAX: 40,
  SUBCATEGORY_MAX: 40,
  BRAND_MAX: 60,
  COUNTRY_MIN: 2,
  COUNTRY_MAX: 60,
  ITEM_DESCRIPTION_MAX: 4000,
  ITEM_DESCRIPTION_MAX_WORDS: 500,
  BUSINESS_DESCRIPTION_MAX: 1500,
  BUSINESS_ADDRESS_MAX: 250,
  BUSINESS_CITY_MAX: 100,
  BUSINESS_PHONE_MAX: 40,
  BUSINESS_EMAIL_MAX: 120,
  BUSINESS_WEBSITE_MAX: 200,
  BUSINESS_EXTRA_WEBSITE_MAX: 260,
  BUSINESS_MAX_EXTRA_WEBSITES: 6,
  BUSINESS_WHATSAPP_MAX: 200,
  BUSINESS_SOCIAL_MAX: 250,
  BUSINESS_HOURS_MAX: 160,
  BUSINESS_SERVICE_MAX: 40,
  BUSINESS_MAX_SERVICES: 12,
  BUSINESS_MAX_PHOTOS: 8,
  BUSINESS_MAX_VIDEOS: 4,
  MEDIA_URL_MAX: 500,
  PROFILE_BIO_MAX: 500,
  REVIEW_TEXT_MAX: 2000,
  DISPLAY_NAME_MAX: 80,
  AD_TITLE_MAX: 100,
  AD_EYEBROW_MAX: 40,
  AD_DESCRIPTION_MAX: 400,
  AD_CTA_MAX: 40,
  AD_BADGE_MAX: 40,
  AD_NOTES_MAX: 500,
  DONATION_HEADLINE_MAX: 120,
  DONATION_DESCRIPTION_MAX: 600,
  DONATION_NOTE_MAX: 400,
  DONATION_MESSAGE_MAX: 300,
  RATING_MIN: 1,
  RATING_MAX: 7,
  SAFE_ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
} as const;

export interface ReviewItem {
  id: string;
  name: string;
  nameLower: string;
  category: ItemCategory;
  subCategory: string;
  brand: string;
  country: string;
  description: string;
  imageUrl: string;
  isSponsored: boolean;
  createdByUid: string;
  createdByName: string;
  reviewCount: number;
  ratingSum: number;
  averageRating: number;
  isPublic: boolean;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface BusinessProfile {
  id: string;
  ownerUid: string;
  displayName: string;
  bio: string;
  businessEmail: string;
  phone: string;
  website: string;
  isPublic: boolean;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface BusinessListing {
  id: string;
  ownerUid: string;
  ownerName: string;
  profileId: string;
  listingMode: BusinessListingMode;
  name: string;
  nameLower: string;
  category: BusinessCategory;
  services: string[];
  description: string;
  address: string;
  city: string;
  lat: number;
  lng: number;
  phone: string;
  email: string;
  website: string;
  additionalWebsites: string[];
  whatsappAddress: string;
  hasOwnerContact: boolean;
  hours: string;
  photos: string[];
  videos: string[];
  status: BusinessStatus;
  listingTier: BusinessListingTier;
  isPaid: boolean;
  isPromoted: boolean;
  reviewCount: number;
  ratingSum: number;
  averageRating: number;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface BusinessOwnerContact {
  businessId: string;
  ownerUid: string;
  ownerName: string;
  ownerEmail: string;
  ownerPhone: string;
  ownerSocialUrl: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface ItemReview {
  id: string;
  targetType: ReviewTargetType;
  targetId: string;
  itemId: string;
  itemName: string;
  itemCategory: string;
  userId: string;
  reviewerName: string;
  rating: number;
  text: string;
  isPublic: boolean;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface SiteAd {
  id: string;
  title: string;
  eyebrow: string;
  description: string;
  imageUrl: string;
  ctaLabel: string;
  targetUrl: string;
  placement: AdPlacement;
  badgeText: string;
  status: AdStatus;
  priority: number;
  linkedTargetType: AdLinkedTargetType;
  linkedTargetId: string;
  createdByUid: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface AdRequest {
  id: string;
  requesterUid: string;
  requesterName: string;
  title: string;
  placement: AdPlacement;
  targetUrl: string;
  imageUrl: string;
  notes: string;
  status: AdRequestStatus;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface DonationConfig {
  enabled: boolean;
  headline: string;
  description: string;
  primaryLinkLabel: string;
  primaryLinkUrl: string;
  secondaryLinkLabel: string;
  secondaryLinkUrl: string;
  directNote: string;
  suggestedAmounts: number[];
  updatedByUid: string;
  updatedAtMs: number;
}

export interface DonationRecord {
  id: string;
  donorUid: string;
  donorName: string;
  amount: number;
  currency: DonationCurrency;
  method: string;
  message: string;
  isPublic: boolean;
  createdAtMs: number;
}

export interface CatalogConfig {
  categories: string[];
  subCategoriesByCategory: Record<string, string[]>;
  brands: string[];
  businessCategories: string[];
  businessServicesByCategory: Record<string, string[]>;
  updatedByUid: string;
  updatedAtMs: number;
}

export interface CategoryThemeEntry {
  bg: string;
  gradient: string;
  shortCode: string;
  accentHex: string;
}

const CUSTOM_CATEGORY_PALETTES: readonly Omit<CategoryThemeEntry, 'shortCode'>[] = [
  { bg: 'bg-[#0E948C]', gradient: 'from-[#0E948C] to-[#0B5E59]', accentHex: '#0E948C' },
  { bg: 'bg-[#2563EB]', gradient: 'from-[#2563EB] to-[#1E3A8A]', accentHex: '#2563EB' },
  { bg: 'bg-[#D97706]', gradient: 'from-[#D97706] to-[#92400E]', accentHex: '#D97706' },
  { bg: 'bg-[#9333EA]', gradient: 'from-[#9333EA] to-[#581C87]', accentHex: '#9333EA' },
  { bg: 'bg-[#E11D48]', gradient: 'from-[#E11D48] to-[#881337]', accentHex: '#E11D48' },
  { bg: 'bg-[#059669]', gradient: 'from-[#059669] to-[#064E3B]', accentHex: '#059669' },
];

export const CATEGORY_THEME: Record<DefaultItemCategory, CategoryThemeEntry> = {
  Product: {
    bg: 'bg-[#1A5CFF]',
    gradient: 'from-[#1A5CFF] to-[#0B35A8]',
    shortCode: 'PRD',
    accentHex: '#1A5CFF',
  },
  Place: {
    bg: 'bg-[#E63928]',
    gradient: 'from-[#E63928] to-[#9E1C10]',
    shortCode: 'PLC',
    accentHex: '#E63928',
  },
  'Movie & Show': {
    bg: 'bg-[#148F55]',
    gradient: 'from-[#148F55] to-[#0B5A34]',
    shortCode: 'MOV',
    accentHex: '#148F55',
  },
  Person: {
    bg: 'bg-[#0284C7]',
    gradient: 'from-[#0284C7] to-[#075985]',
    shortCode: 'PER',
    accentHex: '#0284C7',
  },
  Concept: {
    bg: 'bg-[#D97706]',
    gradient: 'from-[#D97706] to-[#92400E]',
    shortCode: 'CON',
    accentHex: '#D97706',
  },
  'Food & Drink': {
    bg: 'bg-[#C026D3]',
    gradient: 'from-[#C026D3] to-[#86198F]',
    shortCode: 'F&D',
    accentHex: '#C026D3',
  },
  Book: {
    bg: 'bg-[#4338CA]',
    gradient: 'from-[#4338CA] to-[#312E81]',
    shortCode: 'BOK',
    accentHex: '#4338CA',
  },
  'Tech & App': {
    bg: 'bg-[#0D9488]',
    gradient: 'from-[#0D9488] to-[#115E59]',
    shortCode: 'TCH',
    accentHex: '#0D9488',
  },
  Other: {
    bg: 'bg-[#334155]',
    gradient: 'from-[#334155] to-[#0F172A]',
    shortCode: 'OTH',
    accentHex: '#334155',
  },
};

export function getCategoryTheme(category: string): CategoryThemeEntry {
  if ((CATEGORY_THEME as Record<string, CategoryThemeEntry>)[category]) {
    return (CATEGORY_THEME as Record<string, CategoryThemeEntry>)[category];
  }
  let hash = 0;
  for (let i = 0; i < category.length; i++) {
    hash = (hash * 31 + category.charCodeAt(i)) >>> 0;
  }
  const palette = CUSTOM_CATEGORY_PALETTES[hash % CUSTOM_CATEGORY_PALETTES.length];
  const letters = category.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  const shortCode = (letters.slice(0, 3) || 'CAT').padEnd(3, 'X').slice(0, 3);
  return { ...palette, shortCode };
}

export interface BusinessCategoryThemeEntry {
  gradient: string;
  shortCode: string;
  accentHex: string;
}

export const BUSINESS_CATEGORY_THEME: Record<
  DefaultBusinessCategory,
  BusinessCategoryThemeEntry
> = {
  Plumber: {
    gradient: 'from-[#1A5CFF] to-[#0B35A8]',
    shortCode: 'PLM',
    accentHex: '#1A5CFF',
  },
  Electrician: {
    gradient: 'from-[#D97706] to-[#92400E]',
    shortCode: 'ELC',
    accentHex: '#D97706',
  },
  'HVAC & Heating': {
    gradient: 'from-[#E63928] to-[#9E1C10]',
    shortCode: 'HVC',
    accentHex: '#E63928',
  },
  Contractor: {
    gradient: 'from-[#0F172A] to-[#334155]',
    shortCode: 'CTR',
    accentHex: '#334155',
  },
  'Auto Repair': {
    gradient: 'from-[#DC2626] to-[#7F1D1D]',
    shortCode: 'AUT',
    accentHex: '#DC2626',
  },
  'Restaurant & Cafe': {
    gradient: 'from-[#C026D3] to-[#86198F]',
    shortCode: 'RST',
    accentHex: '#C026D3',
  },
  'Salon & Wellness': {
    gradient: 'from-[#DB2777] to-[#831843]',
    shortCode: 'SLN',
    accentHex: '#DB2777',
  },
  Cleaning: {
    gradient: 'from-[#0D9488] to-[#115E59]',
    shortCode: 'CLN',
    accentHex: '#0D9488',
  },
  'IT & Tech Support': {
    gradient: 'from-[#0284C7] to-[#075985]',
    shortCode: 'TEC',
    accentHex: '#0284C7',
  },
  'Legal & Finance': {
    gradient: 'from-[#4338CA] to-[#312E81]',
    shortCode: 'LEG',
    accentHex: '#4338CA',
  },
  'Retail & Shop': {
    gradient: 'from-[#148F55] to-[#0B5A34]',
    shortCode: 'RTL',
    accentHex: '#148F55',
  },
  'Other Service': {
    gradient: 'from-[#475569] to-[#1E293B]',
    shortCode: 'SRV',
    accentHex: '#475569',
  },
};

export function getBusinessCategoryTheme(category: string): BusinessCategoryThemeEntry {
  if ((BUSINESS_CATEGORY_THEME as Record<string, BusinessCategoryThemeEntry>)[category]) {
    return (BUSINESS_CATEGORY_THEME as Record<string, BusinessCategoryThemeEntry>)[category];
  }
  let hash = 0;
  for (let i = 0; i < category.length; i++) {
    hash = (hash * 31 + category.charCodeAt(i)) >>> 0;
  }
  const palette = CUSTOM_CATEGORY_PALETTES[hash % CUSTOM_CATEGORY_PALETTES.length];
  const letters = category.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  const shortCode = (letters.slice(0, 3) || 'BIZ').padEnd(3, 'X').slice(0, 3);
  return {
    gradient: palette.gradient,
    shortCode,
    accentHex: palette.accentHex,
  };
}
