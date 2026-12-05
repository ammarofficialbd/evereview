/**
 * Security test suite specification for Evereview Firestore Rules (v2: Universal 1-7 Stars + Business Listings).
 */

export interface SecurityTestCase {
  id: number;
  name: string;
  collection:
    | 'items'
    | 'businessProfiles'
    | 'businesses'
    | 'businessOwnerContacts'
    | 'userSubscriptions'
    | 'reviews'
    | 'siteAds'
    | 'adRequests'
    | 'siteConfig'
    | 'donations';
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expected: 'PERMISSION_DENIED';
  description: string;
}

export const DIRTY_DOZEN_CASES: SecurityTestCase[] = [
  {
    id: 1,
    name: 'Unverified Write Rejection',
    collection: 'businesses',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'Unauthenticated or email_verified=false user tries to create a business.',
  },
  {
    id: 2,
    name: 'Draft Business Read Leak',
    collection: 'businesses',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    description: 'Visitor or another user tries to read a business with status=draft.',
  },
  {
    id: 3,
    name: 'Review on Draft Business',
    collection: 'reviews',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'User attempts to submit a review targeting a draft business.',
  },
  {
    id: 4,
    name: 'Out-of-Range 1-7 Star Rating',
    collection: 'reviews',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'User submits rating=8 or rating=0.',
  },
  {
    id: 5,
    name: 'Client Self-Escalation to Paid Tier',
    collection: 'businesses',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    description: 'Owner attempts to set isPaid=true, isPromoted=true, or listingTier=featured.',
  },
  {
    id: 6,
    name: 'Owner Stat Tampering on Business',
    collection: 'businesses',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    description: 'Owner attempts to alter reviewCount or averageRating directly.',
  },
  {
    id: 7,
    name: 'Unbounded Media Array Injection',
    collection: 'businesses',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'Payload includes >8 photos or >4 videos or non-string media entries.',
  },
  {
    id: 8,
    name: 'Shadow Field Injection',
    collection: 'businessProfiles',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'Payload includes undocumented field verifiedBadge=true.',
  },
  {
    id: 9,
    name: 'Duplicate Review ID Bypass',
    collection: 'reviews',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'User attempts to write a review ID not matching {targetId}_{uid}.',
  },
  {
    id: 10,
    name: 'Cross-User Business Modification',
    collection: 'businesses',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    description: 'User B attempts to edit or publish User A business listing.',
  },
  {
    id: 11,
    name: 'Invalid Geographic Coordinates',
    collection: 'businesses',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'Payload sends lat=120 or lng=-210 outside valid WGS84 bounds.',
  },
  {
    id: 12,
    name: 'Client-Spoofed Timestamp',
    collection: 'reviews',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'Client supplies createdAt != request.time.',
  },
  {
    id: 13,
    name: 'Non-Premium Owner Contact Read',
    collection: 'businessOwnerContacts',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    description: 'Public visitor or free-tier user attempts to read owner PII for another user business.',
  },
  {
    id: 14,
    name: 'Owner Contact Collection Scraping',
    collection: 'businessOwnerContacts',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
    description: 'Any client attempts to list/query businessOwnerContacts.',
  },
  {
    id: 15,
    name: 'Client Premium Self-Escalation',
    collection: 'userSubscriptions',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'User attempts to write tier=premium and status=active to their own userSubscriptions doc.',
  },
  {
    id: 16,
    name: 'Cross-User Owner Contact Tampering',
    collection: 'businessOwnerContacts',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    description: 'User B attempts to create or overwrite User A businessOwnerContacts record.',
  },
  {
    id: 17,
    name: 'Non-Admin Item Sponsorship Spoofing',
    collection: 'items',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'Non-admin user attempts to create or update an item with isSponsored=true.',
  },
  {
    id: 18,
    name: 'Non-Admin Site Ad Creation',
    collection: 'siteAds',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'Regular user attempts to create or pause a site-wide ad campaign.',
  },
  {
    id: 19,
    name: 'Non-Admin Donation Config Tampering',
    collection: 'siteConfig',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    description: 'Non-admin user attempts to overwrite siteConfig/donations payment links.',
  },
  {
    id: 20,
    name: 'Cross-User Ad Request Snooping',
    collection: 'adRequests',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    description: 'User B attempts to read User A submitted ad request.',
  },
  {
    id: 21,
    name: 'Person Country Integrity Rejection',
    collection: 'items',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'Client creates a Person item without country or sets non-empty country on a non-Person item.',
  },
  {
    id: 22,
    name: 'Unapproved Business Category Rejection',
    collection: 'businesses',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'Non-admin user tries to create a business with a category not present in siteConfig/catalog businessCategories.',
  },
  {
    id: 23,
    name: 'Oversized Business Services Array Rejection',
    collection: 'businesses',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    description: 'Client sends >12 services entries or non-string/empty service element on a business listing.',
  },
];
