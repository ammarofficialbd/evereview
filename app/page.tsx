import { HomeView } from '@/components/HomeView';

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; cat?: string; sub?: string; brand?: string }>;
}) {
  const resolved = await searchParams;
  const initialQuery = typeof resolved?.q === 'string' ? resolved.q : '';
  const initialCategory = typeof resolved?.cat === 'string' ? resolved.cat : '';
  const initialSubCategory = typeof resolved?.sub === 'string' ? resolved.sub : '';
  const initialBrand = typeof resolved?.brand === 'string' ? resolved.brand : '';
  return (
    <HomeView
      initialQuery={initialQuery}
      initialCategory={initialCategory}
      initialSubCategory={initialSubCategory}
      initialBrand={initialBrand}
    />
  );
}
