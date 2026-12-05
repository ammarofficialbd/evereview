import { ItemDetailView } from '@/components/ItemDetailView';

export default async function ItemPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <ItemDetailView itemId={id} />;
}
