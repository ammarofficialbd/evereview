# Evereview Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Zero Personal PII Leak**: User private credentials/emails are never exposed in `/items` or `/reviews`. Business contact fields (`email`, `phone`, `website`) are explicit public storefront metadata.
2. **Draft Privacy (`Publish -> Public -> Reviewable`)**: A `/businesses/{businessId}` document with `status == 'draft'` is readable ONLY by its owner (`ownerUid == request.auth.uid`). Public `get` and `list` queries can only read `status == 'published'` businesses.
3. **No Reviews on Draft Businesses**: `/reviews/{reviewId}` creation with `targetType == 'business'` MUST verify `get(/businesses/{targetId}).data.status == 'published'`.
4. **1–7 Star Rating Bounds & Atomic Sync**: Ratings must be integers `1..7`. Creating, editing, or deleting a review must atomically synchronize `reviewCount`, `ratingSum`, and `averageRating` on the target `item` or `business` via `getAfter()` / `existsAfter()`.
5. **Payment-Ready Fields Protected**: `listingTier`, `isPaid`, and `isPromoted` on `/businesses/{businessId}` must initialize to `'free'`, `false`, `false` on creation and cannot be modified by clients.
6. **One Review Per User Per Target**: Deterministic review ID `${targetId}_${userId}` prevents duplicate reviews.
7. **Standalone Business Profile Isolation**: Listings with `listingMode == 'standalone'` must set `profileId == ''` and `ownerName == 'Independent Listing'`, preventing profile linking or owner identity exposure across unrelated client listings.
8. **PII-Isolated Owner Contact Records**: Sensitive owner fields (`ownerName`, `ownerEmail`, `ownerPhone`, `ownerSocialUrl`) are stored exclusively in `/businessOwnerContacts/{businessId}` with `allow list: if false;` and `allow get` restricted to the listing creator (`ownerUid == request.auth.uid`) or verified active Premium subscribers (`userSubscriptions/{uid}.tier == 'premium' && status == 'active'`). Public `/businesses/{businessId}` documents carry only the boolean flag `hasOwnerContact`.
9. **Server-Managed Subscription Tiers**: `/userSubscriptions/{userId}` is read-only for the owning user (`allow get`) and completely closed (`allow list, create, update, delete: if false;`) to client writes so users cannot self-escalate to Premium.
10. **Admin-Managed Sponsored Placements**: `siteAds`, `siteConfig/donations`, `isSponsored` on `/items/{itemId}`, and `isPromoted`/`listingTier` on `/businesses/{businessId}` can be toggled/written ONLY by the verified site Admin (`request.auth.token.email_verified == true && request.auth.token.email == 'ammarofficialbd@gmail.com'`).
11. **Scoped Free Ad Requests & Voluntary Donations**: Users can submit `adRequests` (readable only by the requester and Admin; status transitions restricted to Admin) and voluntary `donations` pledges (public only when `isPublic == true`, never editable after creation, deletable only by Admin).
12. **Person-Only Country Requirement**: `/items/{itemId}` documents with `category == 'Person'` require a valid `country` string (2–60 chars) on create/metadata edit, while all non-`Person` categories must omit `country` or leave it `''`.
13. **Admin-Managed Catalog, Business Categories & Services**: `siteConfig/catalog` (including `categories`, `subCategoriesByCategory`, `brands`, `businessCategories`, and `businessServicesByCategory`) is publicly readable (`allow get`) and writable ONLY by the verified Admin. Creating or changing a `/businesses/{businessId}` listing's `category` must match an entry in `siteConfig/catalog.businessCategories` (or default business categories if `businessCategories` has not yet been customized), and optional `services` arrays are bounded to `<= 12` strings of `1..40` chars.

## 2. Adversarial Payloads Covered
1. Unauthenticated / unverified write to `/items`, `/businesses`, `/businessProfiles`, `/businessOwnerContacts`, `/reviews`, `/siteAds`, `/adRequests`, or `/donations` -> `PERMISSION_DENIED`.
2. Non-owner reading or querying a `status: 'draft'` business -> `PERMISSION_DENIED`.
3. Reviewer attempting to create a review on a `status: 'draft'` business -> `PERMISSION_DENIED`.
4. Out-of-range rating (`rating: 8` or `rating: 0`) -> `PERMISSION_DENIED`.
5. Non-admin client attempting to set `isPaid: true`, `isPromoted: true`, or `listingTier: 'paid'` -> `PERMISSION_DENIED`.
6. Owner attempting to tamper with `reviewCount`, `ratingSum`, or `averageRating` directly -> `PERMISSION_DENIED`.
7. Oversized `photos` (>8), `videos` (>4), `additionalWebsites` (>6), or `services` (>12) array or non-string/invalid array element -> `PERMISSION_DENIED`.
8. Shadow fields injected into any document -> `PERMISSION_DENIED`.
9. Duplicate review creation not matching `${targetId}_${uid}` -> `PERMISSION_DENIED`.
10. Cross-user business edit/delete or review edit/delete -> `PERMISSION_DENIED`.
11. Out-of-bounds latitude/longitude (`lat: 120`, `lng: -210`) -> `PERMISSION_DENIED`.
12. Client-spoofed `createdAt`/`updatedAt` timestamps (`!= request.time`) -> `PERMISSION_DENIED`.
13. Unauthenticated or non-authorized user reading `/businessOwnerContacts/{businessId}` -> `PERMISSION_DENIED`.
14. Listing query (`list`) on `/businessOwnerContacts` -> `PERMISSION_DENIED`.
15. Client attempting to write `tier: 'premium'` to `/userSubscriptions/{uid}` -> `PERMISSION_DENIED`.
16. Cross-user creation or modification of `/businessOwnerContacts/{businessId}` -> `PERMISSION_DENIED`.
17. Non-admin user attempting to create or update `/items/{itemId}` with `isSponsored: true` -> `PERMISSION_DENIED`.
18. Non-admin user attempting to write `/siteAds`, `/siteConfig/donations`, or approve `/adRequests` -> `PERMISSION_DENIED`.
19. Cross-user reading of private `/adRequests` or non-public `/donations` -> `PERMISSION_DENIED`.
20. Creating a `Person` item without `country` or storing a non-empty `country` on a non-`Person` item -> `PERMISSION_DENIED`.
21. Non-admin modifying `siteConfig/catalog` or creating a `/businesses/{businessId}` listing with a `category` outside the admin-managed `businessCategories` list -> `PERMISSION_DENIED`.

