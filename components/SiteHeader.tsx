'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Building2,
  Heart,
  LogIn,
  LogOut,
  MapPin,
  Megaphone,
  Search,
  Star,
} from 'lucide-react';
import { useFirebase } from './FirebaseProvider';

export function SiteHeader() {
  const router = useRouter();
  const pathname = usePathname();
  const isLiveIndexActive = pathname === '/live-index';
  const isBusinessesActive = pathname === '/businesses';
  const {
    user,
    authReady,
    authBusy,
    authError,
    clearAuthError,
    signInWithGoogle,
    signOutUser,
    isAdmin,
  } = useFirebase();
  const [quickSearch, setQuickSearch] = useState('');

  const handleQuickSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = quickSearch.trim();
    if (q) {
      router.push(`/live-index?q=${encodeURIComponent(q)}`);
    } else {
      router.push('/live-index');
    }
  };

  return (
    <>
      {/* Top Ocean-Navy Utility Bar (scrolls naturally to keep mobile sticky compact) */}
      <div className="bg-[#08141E] text-white border-b border-white/10">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 h-10 flex items-center justify-between gap-4 text-[11px] font-bold uppercase tracking-wider">
          <div className="hidden sm:flex items-center gap-4 text-slate-300 whitespace-nowrap shrink-0">
            <span className="text-[#EDE722]">1–7 Star Index</span>
            <span aria-hidden="true" className="text-white/25">
              |
            </span>
            <Link href="/live-index" className="hover:text-white transition-colors">
              Live Index
            </Link>
            <Link href="/businesses" className="hover:text-white transition-colors">
              Local Services
            </Link>
          </div>

          <div className="flex flex-1 sm:flex-initial items-center justify-end gap-1.5 sm:gap-2">
            <form
              onSubmit={handleQuickSearchSubmit}
              className="hidden md:flex items-center bg-[#102233] border border-white/15 rounded-md px-2.5 h-7 w-52 focus-within:border-[#EDE722] transition-colors"
            >
              <Search className="w-3.5 h-3.5 text-slate-400 shrink-0 mr-2" aria-hidden="true" />
              <input
                type="search"
                value={quickSearch}
                onChange={(e) => setQuickSearch(e.target.value)}
                placeholder="Search Evereview..."
                aria-label="Quick search Evereview"
                className="w-full bg-transparent text-[11px] font-medium text-white placeholder:text-slate-400 focus:outline-none"
              />
            </form>

            <Link
              href="/live-index"
              className="md:hidden inline-flex items-center gap-1 h-7 px-2.5 rounded-md bg-[#13293D] text-[#EDE722] border border-white/15 hover:border-[#EDE722] transition-colors whitespace-nowrap shrink-0"
            >
              <Search className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span>Live Index</span>
            </Link>

            <Link
              href="/businesses"
              className="inline-flex items-center gap-1.5 h-7 px-2.5 sm:px-3 rounded-md bg-[#16B59C] text-[#08141E] hover:bg-[#1EC7AC] transition-colors whitespace-nowrap shrink-0"
            >
              <MapPin className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span>Find Businesses</span>
            </Link>

            <Link
              href="/donate"
              className="hidden sm:inline-flex items-center gap-1.5 h-7 px-3 rounded-md bg-[#13293D] text-[#EDE722] border border-white/15 hover:border-[#EDE722] transition-colors whitespace-nowrap shrink-0"
            >
              <Heart className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span>Donate</span>
            </Link>

            <Link
              href="/ads"
              className="hidden sm:inline-flex items-center gap-1.5 h-7 px-3 rounded-md bg-[#13293D] text-slate-100 border border-white/15 hover:border-[#16B59C] hover:text-[#16B59C] transition-colors whitespace-nowrap shrink-0"
            >
              <Megaphone className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span>{isAdmin ? 'Ads Admin' : 'Free Ads'}</span>
            </Link>

            <Link
              href="/profile"
              className="inline-flex items-center gap-1.5 h-7 px-2.5 sm:px-3 rounded-md bg-[#EDE722] text-[#08141E] hover:bg-[#F5F049] transition-colors whitespace-nowrap shrink-0"
            >
              <Building2 className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span>Business Hub</span>
            </Link>
          </div>
        </div>
      </div>

      {/* Main Sticky Navigation Bar */}
      <header className="sticky top-0 z-40 bg-white border-b border-[#E2E0D4]">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4 md:gap-8">
          {/* Zone 1: Brand Wordmark */}
          <Link
            href="/"
            className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#08141E] rounded-md"
          >
            <span className="w-9 h-9 rounded-lg bg-[#08141E] text-[#EDE722] flex items-center justify-center shrink-0 relative overflow-hidden">
              <span className="absolute inset-x-0 bottom-0 h-1.5 bg-[#16B59C]" aria-hidden="true" />
              <Star className="w-4 h-4 fill-current relative -top-0.5" aria-hidden="true" />
            </span>
            <span className="font-display text-2xl sm:text-[26px] font-extrabold italic uppercase tracking-tight text-[#08141E]">
              EVEREVIEW
            </span>
          </Link>

          {/* Zone 2: Clean Single-Line Nav Links */}
          <nav
            aria-label="Primary"
            className="hidden md:flex items-center gap-6 text-xs font-extrabold uppercase tracking-wider text-[#26323F]"
          >
            <Link
              href="/live-index"
              aria-current={isLiveIndexActive ? 'page' : undefined}
              className={`hover:text-[#0E948C] hover:underline underline-offset-4 whitespace-nowrap shrink-0 transition-colors ${
                isLiveIndexActive ? 'text-[#0E948C] underline' : ''
              }`}
            >
              Live Index
            </Link>
            <Link
              href="/businesses"
              aria-current={isBusinessesActive ? 'page' : undefined}
              className={`hover:text-[#0E948C] hover:underline underline-offset-4 whitespace-nowrap shrink-0 transition-colors ${
                isBusinessesActive ? 'text-[#0E948C] underline' : ''
              }`}
            >
              Find Businesses
            </Link>
            <Link
              href="/#latest-reviews"
              className="hover:text-[#0E948C] hover:underline underline-offset-4 whitespace-nowrap shrink-0 transition-colors"
            >
              Latest Reviews
            </Link>
            <Link
              href="/profile"
              className="hover:text-[#0E948C] hover:underline underline-offset-4 whitespace-nowrap shrink-0 transition-colors"
            >
              Business Profile
            </Link>
            <Link
              href="/ads"
              className="hover:text-[#0E948C] hover:underline underline-offset-4 whitespace-nowrap shrink-0 transition-colors"
            >
              {isAdmin ? 'ads.evereview' : 'Free Sponsors'}
            </Link>
            <Link
              href="/donate"
              className="hover:text-[#0E948C] hover:underline underline-offset-4 whitespace-nowrap shrink-0 transition-colors"
            >
              Donate
            </Link>
          </nav>

          {/* Zone 3: Single Primary Account Action */}
          <div className="flex items-center shrink-0">
            {!authReady ? (
              <div className="h-10 w-24 rounded-lg bg-[#F4F3EC]" aria-hidden="true" />
            ) : user ? (
              <button
                type="button"
                disabled={authBusy}
                onClick={() => void signOutUser()}
                className="inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-lg bg-[#08141E] text-white text-xs font-bold uppercase tracking-wider hover:bg-[#13293D] transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
                title={`Signed in as ${user.displayName || 'Reviewer'}`}
              >
                <span className="max-w-[110px] sm:max-w-[150px] truncate">
                  {user.displayName?.split(' ')[0] || 'Account'}
                </span>
                <LogOut className="w-3.5 h-3.5 text-[#EDE722] shrink-0" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                disabled={authBusy}
                onClick={() => void signInWithGoogle()}
                className="inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-lg bg-[#EDE722] text-[#08141E] text-xs font-extrabold uppercase tracking-wider hover:bg-[#F5F049] transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                <LogIn className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{authBusy ? 'Signing in...' : 'Sign in'}</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {authError && (
        <div
          role="alert"
          className="bg-[#E63928] text-white text-xs font-medium px-4 py-2.5 flex items-center justify-between gap-4"
        >
          <span>{authError}</span>
          <button
            type="button"
            onClick={clearAuthError}
            className="underline font-bold whitespace-nowrap shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}
    </>
  );
}
