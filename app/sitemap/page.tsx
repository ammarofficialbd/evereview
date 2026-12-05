import type { Metadata } from 'next';
import Link from 'next/link';
import {
  Building2,
  Compass,
  ExternalLink,
  FileCode2,
  Globe,
  Layers,
  MapPin,
  Star,
} from 'lucide-react';
import { SiteHeader } from '@/components/SiteHeader';
import { SiteFooter } from '@/components/SiteFooter';
import { fetchPublicSitemapEntries, resolveSiteOrigin } from '@/lib/sitemap-utils';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Sitemap — Evereview Directory & Index',
  description:
    'Complete HTML and XML sitemap of Evereview core pages, public review items, and published local business listings.',
};

const CORE_PAGES = [
  { href: '/', label: 'Home — Universal Review Index', desc: 'Main hub with featured categories, top-rated listings, and search.' },
  { href: '/live-index', label: 'Live Index Search', desc: 'Unified live directory across all items, brands, and businesses.' },
  { href: '/businesses', label: 'Find Local Businesses', desc: 'Interactive GPS map and local business finder.' },
  { href: '/profile', label: 'Business Owner Profile', desc: 'Manage business listings, locations, and owner profile.' },
  { href: '/ads', label: 'Free Sponsors & Ads', desc: 'Explore or request sponsored placements across the index.' },
  { href: '/donate', label: 'Support & Donate', desc: 'Optional community support for Evereview.' },
];

export default async function SitemapIndexPage() {
  const [baseUrl, entries] = await Promise.all([
    resolveSiteOrigin(),
    fetchPublicSitemapEntries(),
  ]);

  const xmlUrl = `${baseUrl}/sitemap.xml`;
  const robotsUrl = `${baseUrl}/robots.txt`;

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F3EC] text-[#08141E]">
      <SiteHeader />

      <main className="flex-1 max-w-[1280px] w-full mx-auto px-4 sm:px-6 py-10 space-y-8">
        <section className="bg-[#08141E] text-white rounded-2xl p-6 sm:p-8 border border-white/10 shadow-sm">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-2 max-w-2xl">
              <div className="inline-flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-widest text-[#EDE722]">
                <Globe className="w-4 h-4" aria-hidden="true" />
                <span>Search Engine &amp; Directory Sitemap</span>
              </div>
              <h1 className="font-display text-3xl sm:text-4xl font-extrabold italic uppercase tracking-tight">
                Evereview Sitemap
              </h1>
              <p className="text-sm text-slate-300 leading-relaxed">
                Browse every public page, review item, and published local business indexed on
                Evereview, or open the machine-readable XML feed for Google Search Console.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row lg:flex-col gap-3 shrink-0">
              <a
                href="/sitemap.xml"
                className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-[#EDE722] text-[#08141E] text-xs font-extrabold uppercase tracking-wider hover:bg-[#F5F049] transition-colors"
              >
                <FileCode2 className="w-4 h-4" aria-hidden="true" />
                <span>Open XML Sitemap (/sitemap.xml)</span>
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              </a>
              <a
                href="/robots.txt"
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg border border-white/25 text-white text-xs font-extrabold uppercase tracking-wider hover:border-[#16B59C] hover:text-[#16B59C] transition-colors"
              >
                <Compass className="w-4 h-4" aria-hidden="true" />
                <span>View robots.txt</span>
              </a>
            </div>
          </div>

          <div className="mt-6 pt-5 border-t border-white/10 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-slate-300">
            <div className="bg-white/5 rounded-lg px-4 py-2.5 border border-white/10 truncate">
              <span className="text-slate-400 font-bold uppercase tracking-wider mr-2">
                Google Search Console URL:
              </span>
              <code className="text-[#EDE722] font-mono">{xmlUrl}</code>
            </div>
            <div className="bg-white/5 rounded-lg px-4 py-2.5 border border-white/10 truncate">
              <span className="text-slate-400 font-bold uppercase tracking-wider mr-2">
                Robots Feed:
              </span>
              <code className="text-[#16B59C] font-mono">{robotsUrl}</code>
            </div>
          </div>
        </section>

        <section className="space-y-4">
          <div className="flex items-center gap-2">
            <Layers className="w-5 h-5 text-[#0F5288]" aria-hidden="true" />
            <h2 className="font-display text-2xl font-extrabold italic uppercase tracking-tight">
              Core Pages ({CORE_PAGES.length})
            </h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {CORE_PAGES.map((page) => (
              <Link
                key={page.href}
                href={page.href}
                className="bg-white rounded-xl border border-[#08141E]/10 p-5 hover:border-[#0F5288] transition-colors shadow-xs space-y-1.5"
              >
                <div className="font-bold text-base text-[#08141E]">{page.label}</div>
                <p className="text-xs text-slate-600 leading-relaxed">{page.desc}</p>
                <div className="text-[11px] font-mono text-[#0F5288] pt-1">{page.href}</div>
              </Link>
            ))}
          </div>
        </section>

        <section className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <Star className="w-5 h-5 text-[#F25C1F]" aria-hidden="true" />
              <h2 className="font-display text-2xl font-extrabold italic uppercase tracking-tight">
                Public Review Items ({entries.items.length})
              </h2>
            </div>
            <Link
              href="/live-index"
              className="text-xs font-extrabold uppercase tracking-wider text-[#0F5288] hover:underline"
            >
              Browse Live Index →
            </Link>
          </div>

          {entries.items.length === 0 ? (
            <div className="bg-white rounded-xl border border-[#08141E]/10 p-6 text-sm text-slate-600">
              No public items indexed yet. Add an item on the home page to include it automatically.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {entries.items.map((item) => (
                <Link
                  key={item.id}
                  href={`/items/${encodeURIComponent(item.id)}`}
                  className="bg-white rounded-xl border border-[#08141E]/10 p-4 hover:border-[#0F5288] transition-colors flex flex-col justify-between gap-2"
                >
                  <div>
                    <div className="font-bold text-sm text-[#08141E] line-clamp-1">
                      {item.name || item.id}
                    </div>
                    {(item.category || item.subCategory) && (
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mt-0.5">
                        {[item.category, item.subCategory].filter(Boolean).join(' · ')}
                      </div>
                    )}
                  </div>
                  <div className="text-[11px] font-mono text-[#0F5288] truncate">
                    /items/{item.id}
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>

        <section className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <Building2 className="w-5 h-5 text-[#16B59C]" aria-hidden="true" />
              <h2 className="font-display text-2xl font-extrabold italic uppercase tracking-tight">
                Published Businesses ({entries.businesses.length})
              </h2>
            </div>
            <Link
              href="/businesses"
              className="text-xs font-extrabold uppercase tracking-wider text-[#0F5288] hover:underline"
            >
              Find Businesses →
            </Link>
          </div>

          {entries.businesses.length === 0 ? (
            <div className="bg-white rounded-xl border border-[#08141E]/10 p-6 text-sm text-slate-600">
              No published businesses indexed yet. Published listings appear here automatically.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {entries.businesses.map((biz) => (
                <Link
                  key={biz.id}
                  href={`/businesses/${encodeURIComponent(biz.id)}`}
                  className="bg-white rounded-xl border border-[#08141E]/10 p-4 hover:border-[#16B59C] transition-colors flex flex-col justify-between gap-2"
                >
                  <div>
                    <div className="font-bold text-sm text-[#08141E] line-clamp-1">
                      {biz.name || biz.id}
                    </div>
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500 mt-0.5">
                      {biz.city && <MapPin className="w-3 h-3 shrink-0" aria-hidden="true" />}
                      <span className="truncate">
                        {[biz.category, biz.city].filter(Boolean).join(' · ') || 'Local Business'}
                      </span>
                    </div>
                  </div>
                  <div className="text-[11px] font-mono text-[#0F5288] truncate">
                    /businesses/{biz.id}
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
