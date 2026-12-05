import { BusinessProfileView } from '@/components/BusinessProfileView';
import type { BusinessListingMode } from '@/lib/types';

export default async function ProfilePage({
  searchParams,
}: {
  searchParams: Promise<{ edit?: string; mode?: string; name?: string }>;
}) {
  const { edit, mode, name } = await searchParams;
  const initialMode: BusinessListingMode | undefined =
    mode === 'standalone' ? 'standalone' : mode === 'profile' ? 'profile' : undefined;
  const initialBusinessName = typeof name === 'string' ? name : undefined;
  return (
    <BusinessProfileView
      initialEditId={edit}
      initialMode={initialMode}
      initialBusinessName={initialBusinessName}
    />
  );
}
