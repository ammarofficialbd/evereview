'use client';

import { useEffect, useRef } from 'react';
import type * as LeafletNS from 'leaflet';
import { ExternalLink, MapPin } from 'lucide-react';

export function BusinessLocationMap({
  name,
  address,
  lat,
  lng,
}: {
  name: string;
  address: string;
  lat: number;
  lng: number;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<LeafletNS.Map | null>(null);

  const hasValidCoords =
    Number.isFinite(lat) && Number.isFinite(lng) && (lat !== 0 || lng !== 0);

  const directionsUrl = hasValidCoords
    ? `https://www.openstreetmap.org/?mlat=${encodeURIComponent(
        String(lat)
      )}&mlon=${encodeURIComponent(String(lng))}#map=16/${lat}/${lng}`
    : `https://www.openstreetmap.org/search?query=${encodeURIComponent(address)}`;

  useEffect(() => {
    if (!hasValidCoords || !containerRef.current) return;

    let disposed = false;

    import('leaflet').then((L) => {
      if (disposed || !containerRef.current) return;

      const map = L.map(containerRef.current, {
        center: [lat, lng],
        zoom: 15,
        scrollWheelZoom: false,
      });

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors',
        maxZoom: 19,
      }).addTo(map);

      const icon = L.divIcon({
        className: 'evereview-leaflet-pin',
        html: `<div style="width:28px;height:28px;border-radius:9999px;background:#EDE722;border:3px solid #0B1219;box-shadow:0 4px 10px rgba(11,18,25,0.35);display:flex;align-items:center;justify-content:center;"><div style="width:8px;height:8px;border-radius:9999px;background:#0B1219;"></div></div>`,
        iconSize: [28, 28],
        iconAnchor: [14, 14],
        popupAnchor: [0, -14],
      });

      const popupEl = document.createElement('div');
      popupEl.style.maxWidth = '220px';
      popupEl.style.color = '#0B1219';

      const titleEl = document.createElement('div');
      titleEl.style.fontWeight = '800';
      titleEl.style.fontSize = '12px';
      titleEl.style.textTransform = 'uppercase';
      titleEl.textContent = name;

      const addrEl = document.createElement('div');
      addrEl.style.fontSize = '11px';
      addrEl.style.color = '#4B525C';
      addrEl.style.marginTop = '3px';
      addrEl.textContent = address;

      popupEl.appendChild(titleEl);
      popupEl.appendChild(addrEl);

      L.marker([lat, lng], { icon }).addTo(map).bindPopup(popupEl).openPopup();
      mapRef.current = map;
    });

    return () => {
      disposed = true;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, [hasValidCoords, lat, lng, name, address]);

  return (
    <div className="space-y-3">
      {hasValidCoords ? (
        <div
          ref={containerRef}
          className="h-[320px] w-full rounded-xl overflow-hidden border border-[#DFDDD0] bg-[#EAE8DC]"
          aria-label={`Leaflet map showing ${name}`}
        />
      ) : (
        <div className="rounded-xl border border-[#DFDDD0] bg-[#FAF9F5] p-5 flex items-center gap-3 text-sm text-[#3B424C]">
          <MapPin className="w-5 h-5 text-[#E63928] shrink-0" aria-hidden="true" />
          <div>
            <div className="font-bold text-[#0B1219]">{address}</div>
            <div className="text-xs text-[#5A606B]">
              No map pin coordinates added for this listing yet.
            </div>
          </div>
        </div>
      )}

      <a
        href={directionsUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-lg border border-[#0B1219] text-xs font-bold uppercase tracking-wider text-[#0B1219] hover:bg-[#0B1219] hover:text-white transition-colors"
      >
        <span>Open on OpenStreetMap</span>
        <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
      </a>
    </div>
  );
}
