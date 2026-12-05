'use client';

import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
  testConnection,
} from '@/lib/firebase';
import {
  DEFAULT_CATALOG_CONFIG,
  DEFAULT_DONATION_CONFIG,
  mapAdRequestDoc,
  mapBusinessDoc,
  mapBusinessProfileDoc,
  mapCatalogConfigDoc,
  mapDonationConfigDoc,
  mapDonationDoc,
  mapItemDoc,
  mapReviewDoc,
  mapSiteAdDoc,
} from '@/lib/reviews-service';
import {
  ADMIN_EMAIL,
  type AdRequest,
  type BusinessListing,
  type BusinessProfile,
  type CatalogConfig,
  type DonationConfig,
  type DonationRecord,
  type ItemReview,
  type ReviewItem,
  type SiteAd,
} from '@/lib/types';

interface FirebaseContextValue {
  user: User | null;
  authReady: boolean;
  authBusy: boolean;
  authError: string | null;
  clearAuthError: () => void;
  signInWithGoogle: () => Promise<User | null>;
  signOutUser: () => Promise<void>;
  isAdmin: boolean;
  items: ReviewItem[];
  businesses: BusinessListing[];
  myBusinesses: BusinessListing[];
  myBusinessProfile: BusinessProfile | null;
  isPremiumAccount: boolean;
  reviews: ItemReview[];
  siteAds: SiteAd[];
  allSiteAds: SiteAd[];
  adRequests: AdRequest[];
  donationConfig: DonationConfig;
  publicDonations: DonationRecord[];
  catalogConfig: CatalogConfig;
  categories: string[];
  subCategoriesMap: Record<string, string[]>;
  brands: string[];
  businessCategories: string[];
  businessServicesMap: Record<string, string[]>;
  loadingData: boolean;
  dataError: string | null;
}

const FirebaseContext = createContext<FirebaseContextValue | null>(null);

export function FirebaseProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [items, setItems] = useState<ReviewItem[]>([]);
  const [businesses, setBusinesses] = useState<BusinessListing[]>([]);
  const [myBusinesses, setMyBusinesses] = useState<BusinessListing[]>([]);
  const [myBusinessProfile, setMyBusinessProfile] = useState<BusinessProfile | null>(null);
  const [isPremiumAccount, setIsPremiumAccount] = useState(false);
  const [reviews, setReviews] = useState<ItemReview[]>([]);
  const [siteAds, setSiteAds] = useState<SiteAd[]>([]);
  const [allSiteAds, setAllSiteAds] = useState<SiteAd[]>([]);
  const [adRequests, setAdRequests] = useState<AdRequest[]>([]);
  const [donationConfig, setDonationConfig] = useState<DonationConfig>(DEFAULT_DONATION_CONFIG);
  const [publicDonations, setPublicDonations] = useState<DonationRecord[]>([]);
  const [catalogConfig, setCatalogConfig] = useState<CatalogConfig>(DEFAULT_CATALOG_CONFIG);

  const [itemsLoaded, setItemsLoaded] = useState(false);
  const [businessesLoaded, setBusinessesLoaded] = useState(false);
  const [reviewsLoaded, setReviewsLoaded] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);

  const isAdmin = Boolean(
    user && user.emailVerified && user.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase()
  );

  useEffect(() => {
    void testConnection();
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  // Public shared listeners: items, published businesses, public reviews
  useEffect(() => {
    if (!authReady) return;

    const itemsQuery = query(
      collection(db, 'items'),
      where('isPublic', '==', true),
      limit(300)
    );

    const unsubItems = onSnapshot(
      itemsQuery,
      (snapshot) => {
        const nextItems = snapshot.docs.map((docSnap) =>
          mapItemDoc(docSnap.id, docSnap.data())
        );
        nextItems.sort((a, b) => {
          if (b.reviewCount !== a.reviewCount) return b.reviewCount - a.reviewCount;
          if (b.averageRating !== a.averageRating) return b.averageRating - a.averageRating;
          return b.updatedAtMs - a.updatedAtMs;
        });
        setItems(nextItems);
        setItemsLoaded(true);
        setDataError(null);
      },
      (error) => {
        setItemsLoaded(true);
        setDataError(error.message);
        try {
          handleFirestoreError(error, OperationType.LIST, 'items');
        } catch (wrapped) {
          console.error(wrapped);
        }
      }
    );

    const bizQuery = query(
      collection(db, 'businesses'),
      where('status', '==', 'published'),
      limit(300)
    );

    const unsubBiz = onSnapshot(
      bizQuery,
      (snapshot) => {
        const nextBiz = snapshot.docs.map((docSnap) =>
          mapBusinessDoc(docSnap.id, docSnap.data())
        );
        nextBiz.sort((a, b) => {
          if (b.reviewCount !== a.reviewCount) return b.reviewCount - a.reviewCount;
          if (b.averageRating !== a.averageRating) return b.averageRating - a.averageRating;
          return b.updatedAtMs - a.updatedAtMs;
        });
        setBusinesses(nextBiz);
        setBusinessesLoaded(true);
      },
      (error) => {
        setBusinessesLoaded(true);
        setDataError(error.message);
        try {
          handleFirestoreError(error, OperationType.LIST, 'businesses');
        } catch (wrapped) {
          console.error(wrapped);
        }
      }
    );

    const reviewsQuery = query(
      collection(db, 'reviews'),
      where('isPublic', '==', true),
      limit(400)
    );

    const unsubReviews = onSnapshot(
      reviewsQuery,
      (snapshot) => {
        const nextReviews = snapshot.docs.map((docSnap) =>
          mapReviewDoc(docSnap.id, docSnap.data())
        );
        nextReviews.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
        setReviews(nextReviews);
        setReviewsLoaded(true);
      },
      (error) => {
        setReviewsLoaded(true);
        setDataError(error.message);
        try {
          handleFirestoreError(error, OperationType.LIST, 'reviews');
        } catch (wrapped) {
          console.error(wrapped);
        }
      }
    );

    const adsQuery = query(
      collection(db, 'siteAds'),
      where('status', '==', 'active'),
      limit(100)
    );

    const unsubAds = onSnapshot(
      adsQuery,
      (snapshot) => {
        const nextAds = snapshot.docs.map((d) => mapSiteAdDoc(d.id, d.data()));
        nextAds.sort((a, b) => {
          if (b.priority !== a.priority) return b.priority - a.priority;
          return b.updatedAtMs - a.updatedAtMs;
        });
        setSiteAds(nextAds);
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, 'siteAds');
        } catch (wrapped) {
          console.error(wrapped);
        }
      }
    );

    const donCfgRef = doc(db, 'siteConfig', 'donations');
    const unsubDonCfg = onSnapshot(
      donCfgRef,
      (snap) => {
        if (snap.exists()) {
          setDonationConfig(mapDonationConfigDoc(snap.data()));
        } else {
          setDonationConfig(DEFAULT_DONATION_CONFIG);
        }
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.GET, 'siteConfig/donations');
        } catch (wrapped) {
          console.error(wrapped);
        }
      }
    );

    const catalogCfgRef = doc(db, 'siteConfig', 'catalog');
    const unsubCatalogCfg = onSnapshot(
      catalogCfgRef,
      (snap) => {
        if (snap.exists()) {
          setCatalogConfig(mapCatalogConfigDoc(snap.data()));
        } else {
          setCatalogConfig(DEFAULT_CATALOG_CONFIG);
        }
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.GET, 'siteConfig/catalog');
        } catch (wrapped) {
          console.error(wrapped);
        }
      }
    );

    const donQuery = query(
      collection(db, 'donations'),
      where('isPublic', '==', true),
      limit(50)
    );

    const unsubDon = onSnapshot(
      donQuery,
      (snapshot) => {
        const list = snapshot.docs.map((d) => mapDonationDoc(d.id, d.data()));
        list.sort((a, b) => b.createdAtMs - a.createdAtMs);
        setPublicDonations(list);
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, 'donations');
        } catch (wrapped) {
          console.error(wrapped);
        }
      }
    );

    return () => {
      unsubItems();
      unsubBiz();
      unsubReviews();
      unsubAds();
      unsubDonCfg();
      unsubCatalogCfg();
      unsubDon();
    };
  }, [authReady]);

  // Owner-scoped listeners: own business profile + own draft/published businesses
  useEffect(() => {
    if (!authReady || !user) {
      return;
    }

    const profileRef = doc(db, 'businessProfiles', user.uid);
    const unsubProfile = onSnapshot(
      profileRef,
      (snap) => {
        if (snap.exists()) {
          setMyBusinessProfile(mapBusinessProfileDoc(snap.id, snap.data()));
        } else {
          setMyBusinessProfile(null);
        }
      },
      (error) => {
        try {
          handleFirestoreError(
            error,
            OperationType.GET,
            `businessProfiles/${user.uid}`
          );
        } catch (wrapped) {
          console.error(wrapped);
        }
      }
    );

    const myBizQuery = query(
      collection(db, 'businesses'),
      where('ownerUid', '==', user.uid),
      limit(100)
    );

    const unsubMyBiz = onSnapshot(
      myBizQuery,
      (snapshot) => {
        const list = snapshot.docs.map((d) => mapBusinessDoc(d.id, d.data()));
        list.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
        setMyBusinesses(list);
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, 'businesses');
        } catch (wrapped) {
          console.error(wrapped);
        }
      }
    );

    const subRef = doc(db, 'userSubscriptions', user.uid);
    const unsubSub = onSnapshot(
      subRef,
      (snap) => {
        if (snap.exists()) {
          const d = snap.data();
          setIsPremiumAccount(d.tier === 'premium' && d.status === 'active');
        } else {
          setIsPremiumAccount(false);
        }
      },
      (error) => {
        setIsPremiumAccount(false);
        try {
          handleFirestoreError(
            error,
            OperationType.GET,
            `userSubscriptions/${user.uid}`
          );
        } catch (wrapped) {
          console.error(wrapped);
        }
      }
    );

    const reqQuery = isAdmin
      ? query(collection(db, 'adRequests'), limit(100))
      : query(
          collection(db, 'adRequests'),
          where('requesterUid', '==', user.uid),
          limit(50)
        );

    const unsubReq = onSnapshot(
      reqQuery,
      (snapshot) => {
        const list = snapshot.docs.map((d) => mapAdRequestDoc(d.id, d.data()));
        list.sort((a, b) => b.createdAtMs - a.createdAtMs);
        setAdRequests(list);
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, 'adRequests');
        } catch (wrapped) {
          console.error(wrapped);
        }
      }
    );

    let unsubAllAds: (() => void) | undefined;
    if (isAdmin) {
      unsubAllAds = onSnapshot(
        query(collection(db, 'siteAds'), limit(100)),
        (snapshot) => {
          const list = snapshot.docs.map((d) => mapSiteAdDoc(d.id, d.data()));
          list.sort((a, b) => {
            if (b.priority !== a.priority) return b.priority - a.priority;
            return b.updatedAtMs - a.updatedAtMs;
          });
          setAllSiteAds(list);
        },
        (error) => {
          try {
            handleFirestoreError(error, OperationType.LIST, 'siteAds');
          } catch (wrapped) {
            console.error(wrapped);
          }
        }
      );
    }

    return () => {
      unsubProfile();
      unsubMyBiz();
      unsubSub();
      unsubReq();
      if (unsubAllAds) unsubAllAds();
    };
  }, [authReady, user, isAdmin]);

  const signInWithGoogle = async (): Promise<User | null> => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      return result.user;
    } catch (error) {
      const msg =
        error instanceof Error ? error.message : 'Unable to sign in with Google.';
      if (!msg.includes('popup-closed-by-user')) {
        setAuthError('Sign-in did not complete. Please allow popups and try again.');
      }
      return null;
    } finally {
      setAuthBusy(false);
    }
  };

  const signOutUser = async (): Promise<void> => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signOut(auth);
      setMyBusinesses([]);
      setMyBusinessProfile(null);
      setIsPremiumAccount(false);
    } catch {
      setAuthError('Failed to sign out. Please try again.');
    } finally {
      setAuthBusy(false);
    }
  };

  const value = useMemo<FirebaseContextValue>(
    () => ({
      user,
      authReady,
      authBusy,
      authError,
      clearAuthError: () => setAuthError(null),
      signInWithGoogle,
      signOutUser,
      isAdmin,
      items,
      businesses,
      myBusinesses: user ? myBusinesses : [],
      myBusinessProfile: user ? myBusinessProfile : null,
      isPremiumAccount: Boolean(user && isPremiumAccount),
      reviews,
      siteAds,
      allSiteAds: isAdmin ? allSiteAds : [],
      adRequests: user ? adRequests : [],
      donationConfig,
      publicDonations,
      catalogConfig,
      categories: catalogConfig.categories,
      subCategoriesMap: catalogConfig.subCategoriesByCategory,
      brands: catalogConfig.brands,
      businessCategories: catalogConfig.businessCategories,
      businessServicesMap: catalogConfig.businessServicesByCategory,
      loadingData: !itemsLoaded || !businessesLoaded || !reviewsLoaded,
      dataError,
    }),
    [
      user,
      authReady,
      authBusy,
      authError,
      isAdmin,
      items,
      businesses,
      myBusinesses,
      myBusinessProfile,
      isPremiumAccount,
      reviews,
      siteAds,
      allSiteAds,
      adRequests,
      donationConfig,
      publicDonations,
      catalogConfig,
      itemsLoaded,
      businessesLoaded,
      reviewsLoaded,
      dataError,
    ]
  );

  return <FirebaseContext.Provider value={value}>{children}</FirebaseContext.Provider>;
}

export function useFirebase() {
  const ctx = useContext(FirebaseContext);
  if (!ctx) {
    throw new Error('useFirebase must be used inside FirebaseProvider');
  }
  return ctx;
}
