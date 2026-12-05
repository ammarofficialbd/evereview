import type { Metadata } from 'next';
import { LiveIndexResultsView } from '@/components/LiveIndexResultsView';

export const metadata: Metadata = {
  title: 'Search Results — Evereview Live Index',
  description:
    'Search related community review items and local businesses 1–10 per page on Evereview.',
};

export default async function LiveIndexResultsPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    cat?: string;
    sub?: string;
    brand?: string;
    scope?: string;
    sort?: string;
    page?: string;
  }>;
}) {
  const resolved = await searchParams;
  const initialQuery = typeof resolved?.q === 'string' ? resolved.q : '';
  const initialCategory = typeof resolved?.cat === 'string' ? resolved.cat : '';
  const initialSubCategory = typeof resolved?.sub === 'string' ? resolved.sub : '';
  const initialBrand = typeof resolved?.brand === 'string' ? resolved.brand : '';
  const initialScope = typeof resolved?.scope === 'string' ? resolved.scope : '';
  const initialSort = typeof resolved?.sort === 'string' ? resolved.sort : '';
  const parsedPage = Number.parseInt(typeof resolved?.page === 'string' ? resolved.page : '1', 10);
  const initialPage = Number.isFinite(parsedPage) && parsedPage > 0 ? parsedPage : 1;

  return (
    <LiveIndexResultsView
      initialQuery={initialQuery}
      initialCategory={initialCategory}
      initialSubCategory={initialSubCategory}
      initialBrand={initialBrand}
      initialScope={initialScope}
      initialSort={initialSort}
      initialPage={initialPage}
    />
  );
}
