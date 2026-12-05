import { BusinessDetailView } from '@/components/BusinessDetailView';

export default async function BusinessDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <BusinessDetailView businessId={id} />;
}
