'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  Building2,
  Compass,
  Heart,
  MapPin,
  Megaphone,
  Plus,
  Search,
  Star,
  Trophy,
} from 'lucide-react';
import { CategoryIcon } from './CategoryIcon';
import { BusinessCategoryIcon } from './BusinessCategoryIcon';
import { useFirebase } from './FirebaseProvider';

export function SiteFooter() {
  const router = useRouter();
  const { isAdmin, categories, subCategoriesMap, businessCategories } = useFirebase();
  const [quickQuery, setQuickQuery] = useState('');
  const [searchScope, setSearchScope] = useState<'items' | 'businesses'>('items');
  const featuredSubCategoryOwner = categories.includes('Product')
    ? 'Product'
    : categories[0] || 'Product';
  const featuredSubCategories = (subCategoriesMap[featuredSubCategoryOwner] || []).slice(0, 6);

  const handleQuickSearch = (e: FormEvent) => {
    e.preventDefault();
    const q = quickQuery.trim();
    if (searchScope === 'businesses') {
      router.push(q ? `/businesses?q=${encodeURIComponent(q)}` : '/businesses');
      return;
    }
    router.push(q ? `/live-index?q=${encodeURIComponent(q)}` : '/live-index');
  };

  return (
    <footer className="contour-dark-bg text-white border-t border-white/10 overflow-hidden">
      {/* TOP QUICK-JUMP SEARCH BLOCK (matching dark top newsletter/search band) */}
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 pt-14 pb-12 border-b border-white/10">
        <div className="max-w-xl mx-auto text-center space-y-6">
          <div className="space-y-1.5">
            <h2 className="font-display text-3xl sm:text-4xl font-extrabold italic uppercase tracking-tight text-[#EDE722]">
              Explore The Index
            </h2>
            <p className="text-[11px] font-extrabold uppercase tracking-widest text-slate-300">
              Search universal items or jump straight to local businesses
            </p>
          </div>

          <form onSubmit={handleQuickSearch} className="space-y-5 text-left">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-5 items-end">
              <div className="sm:col-span-8">
                <label
                  htmlFor="footer-quick-search"
                  className="block text-[10px] font-extrabold uppercase tracking-widest text-slate-400 mb-1"
                >
                  Topic, Product, Phone, Place or Service
                </label>
                <input
                  id="footer-quick-search"
                  type="text"
                  value={quickQuery}
                  onChange={(e) => setQuickQuery(e.target.value)}
                  placeholder="e.g. Sony WH-1000XM5, Kyoto, Plumber..."
                  className="w-full bg-transparent border-b border-white/25 focus:border-[#EDE722] py-2 text-sm text-white placeholder:text-slate-500 focus:outline-none transition-colors"
                />
              </div>

              <div className="sm:col-span-4 flex flex-col sm:items-end gap-1.5">
                <span className="text-[10px] font-extrabold uppercase tracking-widest text-slate-400">
                  Directory Scope
                </span>
                <div className="inline-flex rounded-full bg-[#0D1E2E] border border-white/15 p-0.5">
                  <button
                    type="button"
                    onClick={() => setSearchScope('items')}
                    className={`px-3 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider transition-colors ${
                      searchScope === 'items'
                        ? 'bg-[#EDE722] text-[#08141E]'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    Items
                  </button>
                  <button
                    type="button"
                    onClick={() => setSearchScope('businesses')}
                    className={`px-3 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider transition-colors ${
                      searchScope === 'businesses'
                        ? 'bg-[#EDE722] text-[#08141E]'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    Local
                  </button>
                </div>
              </div>
            </div>

            <div className="flex justify-center pt-1">
              <button
                type="submit"
                className="inline-flex items-center gap-2 min-h-[42px] px-7 py-2 rounded-lg border border-white/30 bg-white/5 hover:bg-[#EDE722] hover:text-[#08141E] hover:border-[#EDE722] text-xs font-extrabold uppercase tracking-widest text-white transition-colors"
              >
                <Search className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Search Directory</span>
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* MONUMENTAL BRAND CREST + TAGLINE */}
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-14 sm:py-16 border-b border-white/10">
        <div className="flex flex-col items-center text-center space-y-8">
          <div className="flex flex-wrap items-center justify-center gap-5 sm:gap-8">
            <div className="border border-white/25 bg-[#0D1E2E] px-4 py-3 text-left">
              <div className="font-display text-lg font-extrabold italic uppercase leading-none text-white">
                EVEREVIEW
              </div>
              <div className="text-[10px] font-bold uppercase tracking-widest text-[#16B59C] mt-1">
                Community Index
              </div>
            </div>

            {/* Geometric Color Crest */}
            <div
              className="flex items-end gap-1.5 px-3"
              aria-hidden="true"
            >
              <span className="w-4 h-14 rounded-t-sm bg-[#16B59C] -skew-x-12" />
              <span className="w-5 h-20 rounded-t-sm bg-[#EDE722] -skew-x-12 flex items-start justify-center pt-2">
                <Star className="w-3.5 h-3.5 text-[#08141E] fill-current" />
              </span>
              <span className="w-4 h-16 rounded-t-sm bg-[#F25C1F] -skew-x-12" />
              <span className="w-3.5 h-12 rounded-t-sm bg-white -skew-x-12" />
            </div>

            <div className="font-display text-4xl sm:text-5xl font-extrabold italic tracking-tight text-white">
              1–7 <span className="text-[#EDE722]">★</span>
            </div>
          </div>

          <p className="font-display text-2xl sm:text-4xl font-extrabold italic uppercase tracking-wide text-white max-w-2xl leading-tight">
            Where Anything Gets Rated With Precision
          </p>
        </div>

        {/* MONOCHROME CATEGORY DIRECTORY TIERS (matching clean hairline-separated emblem tiers) */}
        <div className="mt-14 space-y-10">
          {/* Tier 1: Core Universal Categories */}
          <div className="space-y-4">
            <div className="flex items-center gap-4">
              <div className="flex-1 h-px bg-white/10" />
              <span className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-slate-400">
                Universal Index · Core Categories
              </span>
              <div className="flex-1 h-px bg-white/10" />
            </div>

            <div className="flex flex-wrap items-center justify-center gap-x-8 gap-y-4">
              {categories.slice(0, 5).map((cat) => (
                <Link
                  key={cat}
                  href={`/live-index?cat=${encodeURIComponent(cat)}`}
                  className="group inline-flex items-center gap-2 text-slate-400 hover:text-white transition-colors"
                >
                  <CategoryIcon
                    category={cat}
                    className="w-4 h-4 text-slate-500 group-hover:text-[#EDE722] transition-colors"
                  />
                  <span className="font-display text-lg font-extrabold italic uppercase tracking-wide">
                    {cat}
                  </span>
                </Link>
              ))}
            </div>
          </div>

          {/* Tier 2: Extended Universal Topics */}
          {categories.length > 5 && (
            <div className="space-y-4">
              <div className="flex items-center gap-4">
                <div className="flex-1 h-px bg-white/10" />
                <span className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-slate-400">
                  Culture, Media &amp; Extended Categories
                </span>
                <div className="flex-1 h-px bg-white/10" />
              </div>

              <div className="flex flex-wrap items-center justify-center gap-x-7 gap-y-3">
                {categories.slice(5).map((cat) => (
                  <Link
                    key={cat}
                    href={`/live-index?cat=${encodeURIComponent(cat)}`}
                    className="group inline-flex items-center gap-2 text-slate-400 hover:text-white transition-colors"
                  >
                    <CategoryIcon
                      category={cat}
                      className="w-3.5 h-3.5 text-slate-500 group-hover:text-[#16B59C] transition-colors"
                    />
                    <span className="text-xs font-extrabold uppercase tracking-wider">
                      {cat}
                    </span>
                  </Link>
                ))}
              </div>
            </div>
          )}

          {/* Tier 3: Local Business Directory Trades */}
          <div className="space-y-4">
            <div className="flex items-center gap-4">
              <div className="flex-1 h-px bg-white/10" />
              <span className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-slate-400">
                Local Business Trades · Free Map Listings
              </span>
              <div className="flex-1 h-px bg-white/10" />
            </div>

            <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-3 max-w-4xl mx-auto">
              {businessCategories.map((cat) => (
                <Link
                  key={cat}
                  href={`/businesses?cat=${encodeURIComponent(cat)}`}
                  className="group inline-flex items-center gap-1.5 text-slate-400 hover:text-white transition-colors"
                >
                  <BusinessCategoryIcon
                    category={cat}
                    className="w-3.5 h-3.5 text-slate-500 group-hover:text-[#EDE722] transition-colors"
                  />
                  <span className="text-[11px] font-bold uppercase tracking-wider">
                    {cat}
                  </span>
                </Link>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* BOTTOM BRAND LOCKUP, COLORED ACTION BAR & 6-COL NAVIGATION */}
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-12 space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <Link href="/" className="inline-flex items-center gap-3">
            <span className="w-11 h-11 rounded-lg bg-white text-[#08141E] flex items-center justify-center relative overflow-hidden shrink-0">
              <span className="absolute inset-x-0 bottom-0 h-1.5 bg-[#EDE722]" aria-hidden="true" />
              <Star className="w-5 h-5 fill-current relative -top-0.5" aria-hidden="true" />
            </span>
            <div>
              <div className="font-display text-2xl font-extrabold italic uppercase leading-none text-white">
                EVEREVIEW · 1–7 STARS
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">
                Community Review Index &amp; Local Business Map
              </div>
            </div>
          </Link>

          <div className="flex items-center gap-2.5">
            <span className="text-xs font-extrabold italic uppercase tracking-wider text-slate-300 mr-1">
              #EVEREVIEW
            </span>
            <Link
              href="/#search-index"
              aria-label="Search index"
              className="w-8 h-8 rounded-full border border-white/20 flex items-center justify-center text-slate-300 hover:border-[#EDE722] hover:text-[#EDE722] transition-colors"
            >
              <Search className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
            <Link
              href="/businesses"
              aria-label="Find local businesses"
              className="w-8 h-8 rounded-full border border-white/20 flex items-center justify-center text-slate-300 hover:border-[#16B59C] hover:text-[#16B59C] transition-colors"
            >
              <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
            <Link
              href="/#top-rated"
              aria-label="Top rated items"
              className="w-8 h-8 rounded-full border border-white/20 flex items-center justify-center text-slate-300 hover:border-[#EDE722] hover:text-[#EDE722] transition-colors"
            >
              <Trophy className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
            <Link
              href="/profile"
              aria-label="Business profile"
              className="w-8 h-8 rounded-full border border-white/20 flex items-center justify-center text-slate-300 hover:border-white hover:text-white transition-colors"
            >
              <Building2 className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>

        {/* Colored Quick-Action Strip */}
        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/profile"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-[#EDE722] text-[#08141E] text-[11px] font-extrabold uppercase tracking-wider hover:bg-[#F5F049] transition-colors whitespace-nowrap"
          >
            <Building2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Business Profile</span>
          </Link>
          <Link
            href="/businesses"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-[#16B59C] text-[#08141E] text-[11px] font-extrabold uppercase tracking-wider hover:bg-[#1EC7AD] transition-colors whitespace-nowrap"
          >
            <Compass className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Find Businesses</span>
          </Link>
          <Link
            href="/#top-rated"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-[#162739] text-white text-[11px] font-extrabold uppercase tracking-wider hover:bg-[#1E344B] transition-colors whitespace-nowrap"
          >
            <Trophy className="w-3.5 h-3.5 text-[#EDE722]" aria-hidden="true" />
            <span>Top Rated</span>
          </Link>
          <Link
            href="/#search-index"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-white text-[#08141E] text-[11px] font-extrabold uppercase tracking-wider hover:bg-slate-100 transition-colors whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Add Item</span>
          </Link>
          <Link
            href="/ads"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-md border border-white/25 text-white text-[11px] font-extrabold uppercase tracking-wider hover:border-[#EDE722] hover:text-[#EDE722] transition-colors whitespace-nowrap"
          >
            <Megaphone className="w-3.5 h-3.5 text-[#EDE722]" aria-hidden="true" />
            <span>{isAdmin ? 'Ads Admin' : 'Free Sponsors'}</span>
          </Link>
          <Link
            href="/donate"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-md border border-[#16B59C]/50 text-[#16B59C] text-[11px] font-extrabold uppercase tracking-wider hover:bg-[#16B59C] hover:text-[#08141E] transition-colors whitespace-nowrap"
          >
            <Heart className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Donate (Optional)</span>
          </Link>
        </div>

        {/* 6-Column Navigation Links Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-6 pt-2 text-xs">
          <div className="space-y-2.5">
            <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-white">
              — Directory
            </h3>
            <ul className="space-y-1.5 text-slate-400">
              <li>
                <Link href="/#search-index" className="hover:text-white transition-colors">
                  Search Anything
                </Link>
              </li>
              <li>
                <Link href="/live-index" className="hover:text-white transition-colors">
                  Live Index Page
                </Link>
              </li>
              <li>
                <Link href="/#top-rated" className="hover:text-white transition-colors">
                  Top Rated
                </Link>
              </li>
              <li>
                <Link href="/#latest-reviews" className="hover:text-white transition-colors">
                  Latest Reviews
                </Link>
              </li>
            </ul>
          </div>

          <div className="space-y-2.5">
            <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-white">
              — {featuredSubCategoryOwner} Sub-Categories
            </h3>
            <ul className="space-y-1.5 text-slate-400">
              {featuredSubCategories.length > 0 ? (
                featuredSubCategories.map((sub) => (
                  <li key={sub}>
                    <Link
                      href={`/live-index?cat=${encodeURIComponent(featuredSubCategoryOwner)}&sub=${encodeURIComponent(sub)}`}
                      className="hover:text-white transition-colors"
                    >
                      {sub}
                    </Link>
                  </li>
                ))
              ) : (
                <li>
                  <Link
                    href={`/live-index?cat=${encodeURIComponent(featuredSubCategoryOwner)}`}
                    className="hover:text-white transition-colors"
                  >
                    Browse {featuredSubCategoryOwner}
                  </Link>
                </li>
              )}
            </ul>
          </div>

          <div className="space-y-2.5">
            <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-white">
              — Local Finder
            </h3>
            <ul className="space-y-1.5 text-slate-400">
              <li>
                <Link href="/businesses" className="hover:text-white transition-colors">
                  Find Businesses Page
                </Link>
              </li>
              <li>
                <Link href="/businesses" className="hover:text-white transition-colors">
                  GPS Proximity Map
                </Link>
              </li>
              <li>
                <Link href="/businesses?cat=Plumber" className="hover:text-white transition-colors">
                  Plumbers &amp; Trades
                </Link>
              </li>
              <li>
                <Link
                  href={`/businesses?cat=${encodeURIComponent('Restaurant & Cafe')}`}
                  className="hover:text-white transition-colors"
                >
                  Restaurants &amp; Cafes
                </Link>
              </li>
            </ul>
          </div>

          <div className="space-y-2.5">
            <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-white">
              — Business Owners
            </h3>
            <ul className="space-y-1.5 text-slate-400">
              <li>
                <Link href="/profile" className="hover:text-white transition-colors">
                  Open Profile (Free)
                </Link>
              </li>
              <li>
                <Link href="/profile" className="hover:text-white transition-colors">
                  Multi-Location Pins
                </Link>
              </li>
              <li>
                <Link href="/profile" className="hover:text-white transition-colors">
                  Draft &amp; Publish
                </Link>
              </li>
              <li>
                <Link href="/profile" className="hover:text-white transition-colors">
                  Photos &amp; Video Links
                </Link>
              </li>
            </ul>
          </div>

          <div className="space-y-2.5">
            <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-white">
              — Standards
            </h3>
            <ul className="space-y-1.5 text-slate-400">
              <li>
                <Link href="/#how-it-works" className="hover:text-white transition-colors">
                  1–7 Star Scale
                </Link>
              </li>
              <li>
                <Link href="/#how-it-works" className="hover:text-white transition-colors">
                  500-Word Descriptions
                </Link>
              </li>
              <li>
                <Link href="/#how-it-works" className="hover:text-white transition-colors">
                  Anti-Duplicate Index
                </Link>
              </li>
              <li>
                <Link href="/#how-it-works" className="hover:text-white transition-colors">
                  Questions &amp; Answers
                </Link>
              </li>
            </ul>
          </div>

          <div className="space-y-2.5">
            <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-white">
              — Quick Jump
            </h3>
            <ul className="space-y-1.5 text-slate-400">
              <li>
                <Link
                  href="/#search-index"
                  className="inline-flex items-center gap-1 hover:text-[#EDE722] transition-colors"
                >
                  <span>Add New Item</span>
                  <ArrowRight className="w-3 h-3" aria-hidden="true" />
                </Link>
              </li>
              <li>
                <Link
                  href="/profile"
                  className="inline-flex items-center gap-1 hover:text-[#16B59C] transition-colors"
                >
                  <span>Owner Dashboard</span>
                  <ArrowRight className="w-3 h-3" aria-hidden="true" />
                </Link>
              </li>
              <li>
                <Link
                  href="/ads"
                  className="inline-flex items-center gap-1 hover:text-[#EDE722] transition-colors"
                >
                  <span>{isAdmin ? 'Ads Manager' : 'Request Free Ad'}</span>
                  <ArrowRight className="w-3 h-3" aria-hidden="true" />
                </Link>
              </li>
              <li>
                <Link
                  href="/donate"
                  className="inline-flex items-center gap-1 hover:text-[#16B59C] transition-colors"
                >
                  <span>Support / Donate</span>
                  <ArrowRight className="w-3 h-3" aria-hidden="true" />
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="pt-8 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-4 text-[11px] text-slate-400">
          <span>Evereview · Community 1–7 Star Review Index &amp; Local Business Map</span>
          <div className="flex flex-wrap items-center gap-4">
            <span>Live community averages · Free local business listings</span>
            <Link href="/sitemap" className="text-slate-300 hover:text-white transition-colors">
              Sitemap
            </Link>
            <a href="/sitemap.xml" className="text-slate-300 hover:text-[#EDE722] transition-colors">
              XML Sitemap
            </a>
            <a href="/robots.txt" className="text-slate-300 hover:text-[#16B59C] transition-colors">
              Robots
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
