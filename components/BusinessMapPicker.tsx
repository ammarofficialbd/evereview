'use client';

import { useEffect, useRef, useState } from 'react';
import type * as LeafletNS from 'leaflet';
import { Crosshair, MapPin, Search } from 'lucide-react';
import { VALIDATION_LIMITS } from '@/lib/types';

interface NominatimSuggestion {
  placeId: string;
  displayName: string;
  city: string;
  lat: number;
  lng: number;
}

function createPinIcon(L: typeof LeafletNS) {
  return L.divIcon({
    className: 'evereview-leaflet-pin',
    html: `<div style="width:28px;height:28px;border-radius:9999px;background:#EDE722;border:3px solid #0B1219;box-shadow:0 4px 10px rgba(11,18,25,0.35);display:flex;align-items:center;justify-content:center;"><div style="width:8px;height:8px;border-radius:9999px;background:#0B1219;"></div></div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  });
}

export function BusinessMapPicker({
  address,
  city,
  lat,
  lng,
  onChange,
}: {
  address: string;
  city: string;
  lat: number;
  lng: number;
  onChange: (next: { address: string; city: string; lat: number; lng: number }) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<LeafletNS.Map | null>(null);
  const markerRef = useRef<LeafletNS.Marker | null>(null);
  const leafletRef = useRef<typeof LeafletNS | null>(null);

  // Keep latest props in refs so Leaflet event callbacks stay fresh without re-creating the map
  const latestPropsRef = useRef({ address, city, onChange });
  useEffect(() => {
    latestPropsRef.current = { address, city, onChange };
  }, [address, city, onChange]);

  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [suggestions, setSuggestions] = useState<NominatimSuggestion[]>([]);
  const [searchingSuggestions, setSearchingSuggestions] = useState(false);
  const [geocodingBusy, setGeocodingBusy] = useState(false);
  const [geoMessage, setGeoMessage] = useState<string | null>(null);

  const hasValidPin = lat !== 0 || lng !== 0;

  // Debounced Nominatim address suggestions (no synchronous setState in useEffect body)
  useEffect(() => {
    if (!dropdownOpen) return;
    const trimmed = address.trim();
    if (trimmed.length < 3) return;

    let cancelled = false;
    const timer = setTimeout(() => {
      setSearchingSuggestions(true);
      fetch(`/api/geocode?q=${encodeURIComponent(trimmed)}`)
        .then((res) => res.json())
        .then((data) => {
          if (!cancelled) {
            setSuggestions(Array.isArray(data?.suggestions) ? data.suggestions : []);
            setSearchingSuggestions(false);
          }
        })
        .catch(() => {
          if (!cancelled) {
            setSuggestions([]);
            setSearchingSuggestions(false);
          }
        });
    }, 350);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [address, dropdownOpen]);

  // Initialize Leaflet map once on mount
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    let disposed = false;

    import('leaflet').then((L) => {
      if (disposed || !containerRef.current) return;
      leafletRef.current = L;

      const startHasPin = lat !== 0 || lng !== 0;
      const startLat = startHasPin ? lat : 39.8283;
      const startLng = startHasPin ? lng : -98.5795;
      const startZoom = startHasPin ? 14 : 3;

      const map = L.map(containerRef.current, {
        center: [startLat, startLng],
        zoom: startZoom,
      });

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors',
        maxZoom: 19,
      }).addTo(map);

      const handlePinMove = async (nextLat: number, nextLng: number) => {
        const cur = latestPropsRef.current;
        setGeoMessage('Pin updated on map.');
        cur.onChange({
          address: cur.address,
          city: cur.city,
          lat: nextLat,
          lng: nextLng,
        });

        if (!cur.address.trim() || !cur.city.trim()) {
          try {
            const res = await fetch(`/api/geocode?lat=${nextLat}&lng=${nextLng}`);
            const data = await res.json().catch(() => ({}));
            if (data?.result) {
              const updated = latestPropsRef.current;
              updated.onChange({
                address:
                  updated.address.trim() ||
                  String(data.result.formattedAddress || '').slice(
                    0,
                    VALIDATION_LIMITS.BUSINESS_ADDRESS_MAX
                  ),
                city:
                  updated.city.trim() ||
                  String(data.result.city || '').slice(
                    0,
                    VALIDATION_LIMITS.BUSINESS_CITY_MAX
                  ),
                lat: nextLat,
                lng: nextLng,
              });
            }
          } catch {
            // Keep coordinates if reverse geocode fails
          }
        }
      };

      const placeOrMoveMarker = (nextLat: number, nextLng: number) => {
        if (markerRef.current) {
          markerRef.current.setLatLng([nextLat, nextLng]);
        } else {
          const marker = L.marker([nextLat, nextLng], {
            icon: createPinIcon(L),
            draggable: true,
          }).addTo(map);
          marker.on('dragend', () => {
            const pos = marker.getLatLng();
            void handlePinMove(pos.lat, pos.lng);
          });
          markerRef.current = marker;
        }
      };

      if (startHasPin) {
        placeOrMoveMarker(startLat, startLng);
      }

      map.on('click', (e: LeafletNS.LeafletMouseEvent) => {
        placeOrMoveMarker(e.latlng.lat, e.latlng.lng);
        void handlePinMove(e.latlng.lat, e.latlng.lng);
      });

      mapRef.current = map;
    });

    return () => {
      disposed = true;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        markerRef.current = null;
      }
    };
    // Run once on mount; coordinate updates below sync the existing map/marker
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync external lat/lng changes onto the existing Leaflet map & marker
  useEffect(() => {
    const map = mapRef.current;
    const L = leafletRef.current;
    if (!map || !L) return;
    if (lat === 0 && lng === 0) return;

    if (markerRef.current) {
      markerRef.current.setLatLng([lat, lng]);
    } else {
      const marker = L.marker([lat, lng], {
        icon: createPinIcon(L),
        draggable: true,
      }).addTo(map);
      marker.on('dragend', () => {
        const pos = marker.getLatLng();
        const cur = latestPropsRef.current;
        cur.onChange({
          address: cur.address,
          city: cur.city,
          lat: pos.lat,
          lng: pos.lng,
        });
      });
      markerRef.current = marker;
    }

    map.setView([lat, lng], Math.max(map.getZoom(), 14), { animate: true });
  }, [lat, lng]);

  const handleSelectSuggestion = (item: NominatimSuggestion) => {
    setDropdownOpen(false);
    setSuggestions([]);
    onChange({
      address: item.displayName.slice(0, VALIDATION_LIMITS.BUSINESS_ADDRESS_MAX),
      city: (item.city || city).slice(0, VALIDATION_LIMITS.BUSINESS_CITY_MAX),
      lat: item.lat,
      lng: item.lng,
    });
    setGeoMessage('Location pinned from OpenStreetMap.');
  };

  const handleGeocodeAddress = async () => {
    const trimmed = address.trim();
    if (!trimmed) {
      setGeoMessage('Enter an address or street first.');
      return;
    }
    setDropdownOpen(false);
    setGeocodingBusy(true);
    setGeoMessage(null);

    try {
      const res = await fetch(`/api/geocode?address=${encodeURIComponent(trimmed)}`);
      const data = await res.json();
      if (!res.ok || !data?.result) {
        setGeoMessage('Address not found. Try a fuller street/city or click directly on the map.');
        return;
      }
      onChange({
        address: String(data.result.formattedAddress || trimmed).slice(
          0,
          VALIDATION_LIMITS.BUSINESS_ADDRESS_MAX
        ),
        city: String(data.result.city || city).slice(0, VALIDATION_LIMITS.BUSINESS_CITY_MAX),
        lat: Number(data.result.lat),
        lng: Number(data.result.lng),
      });
      setGeoMessage('Pin updated to match address.');
    } catch {
      setGeoMessage('Unable to geocode right now. Click the map to set the pin manually.');
    } finally {
      setGeocodingBusy(false);
    }
  };

  const handleUseCurrentLocation = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGeoMessage('Browser geolocation is unavailable.');
      return;
    }
    setGeocodingBusy(true);
    setGeoMessage(null);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const nextLat = pos.coords.latitude;
        const nextLng = pos.coords.longitude;
        try {
          const res = await fetch(`/api/geocode?lat=${nextLat}&lng=${nextLng}`);
          const data = await res.json().catch(() => ({}));
          onChange({
            address:
              data?.result?.formattedAddress?.slice(0, VALIDATION_LIMITS.BUSINESS_ADDRESS_MAX) ||
              address ||
              `${nextLat.toFixed(5)}, ${nextLng.toFixed(5)}`,
            city:
              data?.result?.city?.slice(0, VALIDATION_LIMITS.BUSINESS_CITY_MAX) || city,
            lat: nextLat,
            lng: nextLng,
          });
          setGeoMessage('Pinned to your current location.');
        } catch {
          onChange({
            address: address || `${nextLat.toFixed(5)}, ${nextLng.toFixed(5)}`,
            city,
            lat: nextLat,
            lng: nextLng,
          });
        } finally {
          setGeocodingBusy(false);
        }
      },
      () => {
        setGeocodingBusy(false);
        setGeoMessage('Location permission denied. Enter an address or click on the map.');
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const visibleSuggestions = address.trim().length >= 3 ? suggestions : [];

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
        <div className="md:col-span-8 relative space-y-1.5">
          <label
            htmlFor="biz-address-input"
            className="block text-xs font-bold uppercase tracking-wider text-[#3B424C]"
          >
            Street Address *
          </label>
          <div className="flex items-stretch gap-2">
            <div className="relative flex-1">
              <input
                id="biz-address-input"
                type="text"
                required
                maxLength={VALIDATION_LIMITS.BUSINESS_ADDRESS_MAX}
                value={address}
                onFocus={() => setDropdownOpen(true)}
                onBlur={() => setTimeout(() => setDropdownOpen(false), 180)}
                onChange={(e) => {
                  setDropdownOpen(true);
                  onChange({ address: e.target.value, city, lat, lng });
                }}
                placeholder="Start typing address (e.g. 221B Baker St, London)"
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-[#D6D3C4] bg-[#FAF9F5] text-sm text-[#0B1219] placeholder:text-[#8A8778] focus:outline-none focus:border-[#0B1219] focus:bg-white"
              />

              {dropdownOpen && (visibleSuggestions.length > 0 || searchingSuggestions) && (
                <div className="absolute left-0 right-0 top-full mt-1 z-30 bg-white border border-[#0B1219] rounded-xl shadow-lg max-h-60 overflow-y-auto">
                  {searchingSuggestions && visibleSuggestions.length === 0 ? (
                    <div className="px-4 py-3 text-xs text-[#5A606B]">
                      Searching addresses...
                    </div>
                  ) : (
                    visibleSuggestions.map((s) => (
                      <button
                        key={s.placeId}
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          handleSelectSuggestion(s);
                        }}
                        className="w-full text-left px-3.5 py-2.5 text-xs font-medium text-[#0B1219] hover:bg-[#FAF9F5] border-b border-[#F0EFE7] last:border-b-0 flex items-start gap-2"
                      >
                        <MapPin className="w-3.5 h-3.5 text-[#E63928] shrink-0 mt-0.5" />
                        <span>{s.displayName}</span>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>

            <button
              type="button"
              disabled={geocodingBusy}
              onClick={() => void handleGeocodeAddress()}
              className="min-h-[44px] px-3.5 rounded-lg bg-[#0B1219] text-white text-xs font-bold uppercase tracking-wider hover:bg-[#1E293B] transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 disabled:opacity-60"
            >
              <Search className="w-3.5 h-3.5 text-[#EDE722]" aria-hidden="true" />
              <span>{geocodingBusy ? '...' : 'Find Pin'}</span>
            </button>
          </div>
        </div>

        <div className="md:col-span-4 space-y-1.5">
          <label
            htmlFor="biz-city-input"
            className="block text-xs font-bold uppercase tracking-wider text-[#3B424C]"
          >
            City / Area
          </label>
          <input
            id="biz-city-input"
            type="text"
            maxLength={VALIDATION_LIMITS.BUSINESS_CITY_MAX}
            value={city}
            onChange={(e) => onChange({ address, city: e.target.value, lat, lng })}
            placeholder="e.g. Austin, TX"
            className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-[#D6D3C4] bg-[#FAF9F5] text-sm text-[#0B1219] placeholder:text-[#8A8778] focus:outline-none focus:border-[#0B1219] focus:bg-white"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs text-[#5A606B] tabular-nums">
          {hasValidPin ? (
            <span>
              Pinned coordinates:{' '}
              <strong className="text-[#0B1219]">
                {lat.toFixed(5)}, {lng.toFixed(5)}
              </strong>{' '}
              (click or drag pin on the Leaflet map to adjust)
            </span>
          ) : (
            <span>Click the Leaflet map or press Find Pin / Use My Location to set exact pin.</span>
          )}
        </div>

        <button
          type="button"
          disabled={geocodingBusy}
          onClick={handleUseCurrentLocation}
          className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-lg border border-[#D6D3C4] bg-white text-xs font-bold text-[#0B1219] hover:border-[#0B1219] transition-colors whitespace-nowrap"
        >
          <Crosshair className="w-3.5 h-3.5 text-[#1A5CFF]" aria-hidden="true" />
          <span>Use My Location</span>
        </button>
      </div>

      {geoMessage && (
        <div className="text-xs font-semibold text-[#1A5CFF]" role="status">
          {geoMessage}
        </div>
      )}

      <div
        ref={containerRef}
        className="h-[300px] sm:h-[340px] w-full rounded-xl overflow-hidden border border-[#D6D3C4] bg-[#EAE8DC]"
        aria-label="Interactive Leaflet business location picker map"
      />
    </div>
  );
}
