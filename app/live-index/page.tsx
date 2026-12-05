import { LiveIndexView } from '@/components/LiveIndexView';

export default async function LiveIndexPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    cat?: string;
    sub?: string;
    brand?: string;
    scope?: string;
    sort?: string;
  }>;
}) {
  const resolved = await searchParams;
  const initialQuery = typeof resolved?.q === 'string' ? resolved.q : '';
  const initialCategory = typeof resolved?.cat === 'string' ? resolved.cat : '';
  const initialSubCategory = typeof resolved?.sub === 'string' ? resolved.sub : '';
  const initialBrand = typeof resolved?.brand === 'string' ? resolved.brand : '';
  const initialScope = typeof resolved?.scope === 'string' ? resolved.scope : '';
  const initialSort = typeof resolved?.sort === 'string' ? resolved.sort : '';

  return (
    <LiveIndexView
      initialQuery={initialQuery}
      initialCategory={initialCategory}
      initialSubCategory={initialSubCategory}
      initialBrand={initialBrand}
      initialScope={initialScope}
      initialSort={initialSort}
    />
  );
}
