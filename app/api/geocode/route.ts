import { NextRequest, NextResponse } from 'next/server';

const NOMINATIM_HEADERS = {
  'User-Agent': 'EvereviewCommunityDirectory/1.0 (contact@evereview.app)',
  'Accept-Language': 'en',
  Accept: 'application/json',
};

interface NominatimAddress {
  city?: string;
  town?: string;
  village?: string;
  municipality?: string;
  county?: string;
  state?: string;
  country?: string;
}

interface NominatimItem {
  place_id?: number | string;
  display_name?: string;
  lat?: string;
  lon?: string;
  address?: NominatimAddress;
}

function extractCity(addr?: NominatimAddress): string {
  if (!addr) return '';
  return (
    addr.city ||
    addr.town ||
    addr.village ||
    addr.municipality ||
    addr.county ||
    addr.state ||
    ''
  );
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const queryText = (searchParams.get('q') || '').trim();
  const address = (searchParams.get('address') || '').trim();
  const lat = searchParams.get('lat');
  const lng = searchParams.get('lng');

  try {
    // 1. Address autocomplete suggestions (?q=...)
    if (queryText) {
      const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=5&q=${encodeURIComponent(
        queryText.slice(0, 200)
      )}`;
      const res = await fetch(url, { headers: NOMINATIM_HEADERS, cache: 'no-store' });
      if (!res.ok) {
        return NextResponse.json({ suggestions: [] });
      }
      const list = (await res.json().catch(() => [])) as NominatimItem[];
      const suggestions = Array.isArray(list)
        ? list
            .filter((item) => item.lat && item.lon && item.display_name)
            .map((item) => ({
              placeId: String(item.place_id || `${item.lat},${item.lon}`),
              displayName: String(item.display_name || ''),
              city: extractCity(item.address),
              lat: Number(item.lat),
              lng: Number(item.lon),
            }))
        : [];
      return NextResponse.json({ suggestions });
    }

    // 2. Forward address lookup (?address=...)
    if (address) {
      const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=1&q=${encodeURIComponent(
        address.slice(0, 300)
      )}`;
      const res = await fetch(url, { headers: NOMINATIM_HEADERS, cache: 'no-store' });
      if (!res.ok) {
        return NextResponse.json(
          { error: 'Unable to look up that address right now.' },
          { status: res.status }
        );
      }
      const list = (await res.json().catch(() => [])) as NominatimItem[];
      const first = Array.isArray(list) ? list[0] : null;
      if (!first?.lat || !first?.lon) {
        return NextResponse.json({ result: null });
      }
      return NextResponse.json({
        result: {
          placeId: String(first.place_id || ''),
          formattedAddress: String(first.display_name || address),
          city: extractCity(first.address),
          lat: Number(first.lat),
          lng: Number(first.lon),
        },
      });
    }

    // 3. Reverse geocode (?lat=...&lng=...)
    if (lat !== null && lng !== null) {
      const latNum = Number(lat);
      const lngNum = Number(lng);
      if (
        !Number.isFinite(latNum) ||
        !Number.isFinite(lngNum) ||
        latNum < -90 ||
        latNum > 90 ||
        lngNum < -180 ||
        lngNum > 180
      ) {
        return NextResponse.json({ error: 'Invalid coordinates.' }, { status: 400 });
      }

      const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&addressdetails=1&lat=${latNum}&lon=${lngNum}`;
      const res = await fetch(url, { headers: NOMINATIM_HEADERS, cache: 'no-store' });
      if (!res.ok) {
        return NextResponse.json({ result: null });
      }
      const data = (await res.json().catch(() => null)) as NominatimItem | null;
      if (!data?.display_name) {
        return NextResponse.json({ result: null });
      }
      return NextResponse.json({
        result: {
          placeId: String(data.place_id || ''),
          formattedAddress: String(data.display_name),
          city: extractCity(data.address),
          lat: latNum,
          lng: lngNum,
        },
      });
    }

    return NextResponse.json(
      { error: 'Provide q, address, or lat/lng query parameters.' },
      { status: 400 }
    );
  } catch {
    return NextResponse.json(
      { error: 'Network error contacting OpenStreetMap geocoding service.' },
      { status: 502 }
    );
  }
}
