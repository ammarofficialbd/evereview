import { headers } from 'next/headers';
import firebaseConfig from '@/firebase-applet-config.json';

export interface SitemapDocRef {
  id: string;
  name?: string;
  category?: string;
  subCategory?: string;
  city?: string;
  lastModified: Date;
}

interface FirestoreRestRow {
  document?: {
    name?: string;
    updateTime?: string;
    createTime?: string;
    fields?: {
      name?: { stringValue?: string };
      category?: { stringValue?: string };
      subCategory?: { stringValue?: string };
      city?: { stringValue?: string };
      updatedAt?: { timestampValue?: string };
      createdAt?: { timestampValue?: string };
    };
  };
}

const VALID_DOC_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;
const VALID_HOST_RE = /^[a-zA-Z0-9.-]+(:\d{1,5})?$/;

function stripTrailingSlash(url: string): string {
  return url.replace(/\/+$/, '');
}

export async function resolveSiteOrigin(): Promise<string> {
  try {
    const hdrs = await headers();
    const rawForwardedHost = hdrs.get('x-forwarded-host')?.split(',')[0]?.trim();
    const rawHost = hdrs.get('host')?.split(',')[0]?.trim();
    const host = rawForwardedHost || rawHost;

    if (host && VALID_HOST_RE.test(host)) {
      const rawProto = hdrs.get('x-forwarded-proto')?.split(',')[0]?.trim().toLowerCase();
      const isLocal = host.startsWith('localhost') || host.startsWith('127.0.0.1');
      const proto = rawProto === 'http' || rawProto === 'https' ? rawProto : isLocal ? 'http' : 'https';
      return `${proto}://${host}`;
    }
  } catch {
    // Fallback when headers() is unavailable outside a request context
  }

  const envUrl = process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL;
  if (envUrl && /^https?:\/\//i.test(envUrl.trim())) {
    return stripTrailingSlash(envUrl.trim());
  }

  return 'https://evereview.app';
}

function parseTimestamp(row: FirestoreRestRow, fallback: Date): Date {
  const candidates = [
    row.document?.fields?.updatedAt?.timestampValue,
    row.document?.updateTime,
    row.document?.fields?.createdAt?.timestampValue,
    row.document?.createTime,
  ];

  for (const raw of candidates) {
    if (!raw) continue;
    const d = new Date(raw);
    if (!Number.isNaN(d.getTime())) {
      return d;
    }
  }

  return fallback;
}

async function runPublicCollectionQuery(
  collectionId: 'items' | 'businesses',
  filterField: string,
  filterValue: { booleanValue: boolean } | { stringValue: string }
): Promise<SitemapDocRef[]> {
  const projectId = firebaseConfig.projectId;
  const databaseId = firebaseConfig.firestoreDatabaseId || '(default)';
  const apiKey = firebaseConfig.apiKey;

  if (!projectId || !apiKey) {
    return [];
  }

  const endpoint = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/${encodeURIComponent(databaseId)}/documents:runQuery?key=${encodeURIComponent(
    apiKey
  )}`;

  const selectFields =
    collectionId === 'items'
      ? [
          { fieldPath: 'name' },
          { fieldPath: 'category' },
          { fieldPath: 'subCategory' },
          { fieldPath: 'updatedAt' },
          { fieldPath: 'createdAt' },
        ]
      : [
          { fieldPath: 'name' },
          { fieldPath: 'category' },
          { fieldPath: 'city' },
          { fieldPath: 'updatedAt' },
          { fieldPath: 'createdAt' },
        ];

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      structuredQuery: {
        select: {
          fields: selectFields,
        },
        from: [{ collectionId }],
        where: {
          fieldFilter: {
            field: { fieldPath: filterField },
            op: 'EQUAL',
            value: filterValue,
          },
        },
        limit: 2000,
      },
    }),
    cache: 'no-store',
    signal: AbortSignal.timeout(4000),
  });

  if (!res.ok) {
    return [];
  }

  const rows = (await res.json()) as FirestoreRestRow[];
  if (!Array.isArray(rows)) {
    return [];
  }

  const now = new Date();
  const seen = new Set<string>();
  const results: SitemapDocRef[] = [];

  for (const row of rows) {
    const docName = row.document?.name;
    if (!docName) continue;
    const docId = docName.split('/').pop()?.trim();
    if (!docId || !VALID_DOC_ID_RE.test(docId) || seen.has(docId)) continue;

    seen.add(docId);
    const fields = row.document?.fields;
    results.push({
      id: docId,
      name: fields?.name?.stringValue?.trim() || undefined,
      category: fields?.category?.stringValue?.trim() || undefined,
      subCategory: fields?.subCategory?.stringValue?.trim() || undefined,
      city: fields?.city?.stringValue?.trim() || undefined,
      lastModified: parseTimestamp(row, now),
    });
  }

  return results;
}

export async function fetchPublicSitemapEntries(): Promise<{
  items: SitemapDocRef[];
  businesses: SitemapDocRef[];
}> {
  const [itemsResult, businessesResult] = await Promise.allSettled([
    runPublicCollectionQuery('items', 'isPublic', { booleanValue: true }),
    runPublicCollectionQuery('businesses', 'status', { stringValue: 'published' }),
  ]);

  return {
    items: itemsResult.status === 'fulfilled' ? itemsResult.value : [],
    businesses: businessesResult.status === 'fulfilled' ? businessesResult.value : [],
  };
}
