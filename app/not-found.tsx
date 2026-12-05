import Link from 'next/link';
import { ArrowLeft, Compass, Search } from 'lucide-react';
import { SiteHeader } from '@/components/SiteHeader';
import { SiteFooter } from '@/components/SiteFooter';

export default function NotFound() {
  return (
    <div className="min-h-screen flex flex-col bg-[#F4F3EC] text-[#08141E]">
      <SiteHeader />

      <main className="flex-1 flex items-center justify-center px-4 sm:px-6 py-16">
        <div className="max-w-xl w-full bg-white rounded-2xl border border-[#E2E0D4] p-7 sm:p-10 space-y-6 text-center shadow-xs">
          <div className="text-xs font-extrabold uppercase tracking-widest text-[#0E948C]">
            404 · Page Not Found
          </div>
          <h1 className="font-display text-4xl sm:text-5xl font-extrabold italic uppercase tracking-tight text-[#08141E]">
            We Could Not Find That Page
          </h1>
          <p className="text-sm text-[#4B525C] leading-relaxed">
            The link may be outdated or removed. Explore People, Items, and Local Businesses from the Home directory or search the Live Index.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <Link
              href="/"
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-lg bg-[#EDE722] text-[#08141E] text-xs font-extrabold uppercase tracking-wider hover:bg-[#F5F049] transition-colors whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              <span>Back to Home</span>
            </Link>
            <Link
              href="/live-index"
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-lg bg-[#08141E] text-white text-xs font-extrabold uppercase tracking-wider hover:bg-[#13293D] transition-colors whitespace-nowrap shrink-0"
            >
              <Search className="w-4 h-4 text-[#EDE722]" aria-hidden="true" />
              <span>Open Live Index</span>
            </Link>
            <Link
              href="/businesses"
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-lg border border-[#D6D3C4] text-[#08141E] text-xs font-bold uppercase tracking-wider hover:border-[#08141E] transition-colors whitespace-nowrap shrink-0"
            >
              <Compass className="w-4 h-4 text-[#0E948C]" aria-hidden="true" />
              <span>Find Businesses</span>
            </Link>
          </div>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
