import { NextRequest, NextResponse } from 'next/server';
import firebaseConfig from '../../../../firebase-applet-config.json';
import { ADMIN_EMAIL } from '@/lib/types';
import {
  scrapeGoogleMapsBusiness,
  validateGoogleMapsUrl,
} from '@/lib/gmaps-scraper';

export const runtime = 'nodejs';
export const maxDuration = 60;

interface FirebaseLookupUser {
  localId?: string;
  email?: string;
  emailVerified?: boolean;
}

interface FirebaseLookupResponse {
  users?: FirebaseLookupUser[];
}

async function verifyAdminFromRequest(
  req: NextRequest
): Promise<{ ok: true; email: string } | { ok: false; status: number; error: string }> {
  const authHeader = req.headers.get('authorization') || '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  const idToken = match?.[1]?.trim() || '';
  if (!idToken) {
    return { ok: false, status: 401, error: 'Authentication required.' };
  }

  const apiKey = firebaseConfig?.apiKey;
  if (!apiKey) {
    return { ok: false, status: 500, error: 'Authentication service is unavailable.' };
  }

  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(
        apiKey
      )}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
        signal: AbortSignal.timeout(8000),
        cache: 'no-store',
      }
    );

    if (!res.ok) {
      return { ok: false, status: 401, error: 'Invalid or expired session token.' };
    }

    const data = (await res.json()) as FirebaseLookupResponse;
    const user = Array.isArray(data?.users) ? data.users[0] : null;
    if (!user?.email || user.emailVerified !== true) {
      return { ok: false, status: 403, error: 'Verified email required.' };
    }

    if (user.email.toLowerCase() !== ADMIN_EMAIL.toLowerCase()) {
      return {
        ok: false,
        status: 403,
        error: 'Admin access only. This tool is restricted to the site administrator.',
      };
    }

    return { ok: true, email: user.email };
  } catch {
    return { ok: false, status: 401, error: 'Unable to verify session token.' };
  }
}

export async function POST(req: NextRequest) {
  const authCheck = await verifyAdminFromRequest(req);
  if (!authCheck.ok) {
    return NextResponse.json({ error: authCheck.error }, { status: authCheck.status });
  }

  let body: {
    url?: unknown;
    availableCategories?: unknown;
    availableServicesByCategory?: unknown;
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const rawUrl = typeof body?.url === 'string' ? body.url : '';
  try {
    validateGoogleMapsUrl(rawUrl);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Invalid Google Maps URL.' },
      { status: 400 }
    );
  }

  const availableCategories = Array.isArray(body?.availableCategories)
    ? body.availableCategories
        .filter((c): c is string => typeof c === 'string' && c.trim().length > 0)
        .slice(0, 60)
    : undefined;

  const availableServicesByCategory: Record<string, string[]> = {};
  if (
    body?.availableServicesByCategory &&
    typeof body.availableServicesByCategory === 'object' &&
    !Array.isArray(body.availableServicesByCategory)
  ) {
    for (const [key, val] of Object.entries(
      body.availableServicesByCategory as Record<string, unknown>
    ).slice(0, 60)) {
      if (Array.isArray(val)) {
        availableServicesByCategory[key] = val
          .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
          .slice(0, 120);
      }
    }
  }

  try {
    const scraped = await scrapeGoogleMapsBusiness({
      url: rawUrl,
      availableCategories,
      availableServicesByCategory,
    });
    return NextResponse.json({ ok: true, scraped });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : 'Unable to scrape Google Maps link right now.',
      },
      { status: 422 }
    );
  }
}
