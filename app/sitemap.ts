import type { MetadataRoute } from 'next';
import { fetchPublicSitemapEntries, resolveSiteOrigin } from '@/lib/sitemap-utils';

export const dynamic = 'force-dynamic';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [baseUrl, dynamicEntries] = await Promise.all([
    resolveSiteOrigin(),
    fetchPublicSitemapEntries(),
  ]);

  const now = new Date();

  const staticRoutes: MetadataRoute.Sitemap = [
    {
      url: `${baseUrl}/`,
      lastModified: now,
      changeFrequency: 'daily',
      priority: 1.0,
    },
    {
      url: `${baseUrl}/live-index`,
      lastModified: now,
      changeFrequency: 'hourly',
      priority: 0.95,
    },
    {
      url: `${baseUrl}/businesses`,
      lastModified: now,
      changeFrequency: 'daily',
      priority: 0.9,
    },
    {
      url: `${baseUrl}/ads`,
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 0.6,
    },
    {
      url: `${baseUrl}/profile`,
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 0.6,
    },
    {
      url: `${baseUrl}/donate`,
      lastModified: now,
      changeFrequency: 'monthly',
      priority: 0.5,
    },
  ];

  const itemRoutes: MetadataRoute.Sitemap = dynamicEntries.items.map((item) => ({
    url: `${baseUrl}/items/${encodeURIComponent(item.id)}`,
    lastModified: item.lastModified,
    changeFrequency: 'daily',
    priority: 0.8,
  }));

  const businessRoutes: MetadataRoute.Sitemap = dynamicEntries.businesses.map((biz) => ({
    url: `${baseUrl}/businesses/${encodeURIComponent(biz.id)}`,
    lastModified: biz.lastModified,
    changeFrequency: 'daily',
    priority: 0.8,
  }));

  return [...staticRoutes, ...itemRoutes, ...businessRoutes];
}
