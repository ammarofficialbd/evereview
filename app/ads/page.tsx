import { AdsManagementView } from '@/components/AdsManagementView';

export default async function AdsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const params = await searchParams;
  return <AdsManagementView initialTab={params?.tab} />;
}
