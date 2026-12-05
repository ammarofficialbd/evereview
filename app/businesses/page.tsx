import { FindBusinessesView } from '@/components/FindBusinessesView';

export default async function BusinessesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; cat?: string; loc?: string }>;
}) {
  const resolved = await searchParams;
  const initialQuery = typeof resolved?.q === 'string' ? resolved.q : '';
  const initialCategory = typeof resolved?.cat === 'string' ? resolved.cat : '';
  const initialLocation = typeof resolved?.loc === 'string' ? resolved.loc : '';

  return (
    <FindBusinessesView
      initialQuery={initialQuery}
      initialCategory={initialCategory}
      initialLocation={initialLocation}
    />
  );
}
