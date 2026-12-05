'use client';

import { useEffect, useMemo, useRef } from 'react';
import type * as LeafletNS from 'leaflet';
import type { BusinessListing } from '@/lib/types';
import { formatDistanceLabel } from '@/lib/geo';

export interface BusinessWithDistance {
  business: BusinessListing;
  distanceKm?: number;
}

export function BusinessesProximityMap({
  entries,
  userLocation,
  className = 'h-[320px] w-full rounded-xl overflow-hidden border border-white/15 bg-[#0D1E2E]',
}: {
  entries: BusinessWithDistance[];
  userLocation: { lat: number; lng: number; label: string } | null;
  className?: string;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<LeafletNS.Map | null>(null);
  const layerGroupRef = useRef<LeafletNS.LayerGroup | null>(null);

  const pinnedEntries = useMemo(
    () =>
      entries.filter(
        (e) =>
          Number.isFinite(e.business.lat) &&
          Number.isFinite(e.business.lng) &&
          (e.business.lat !== 0 || e.business.lng !== 0)
      ),
    [entries]
  );

  const shouldRender = pinnedEntries.length > 0 || Boolean(userLocation);

  useEffect(() => {
    if (!shouldRender || !containerRef.current) return;

    let disposed = false;
    let resizeObserver: ResizeObserver | null = null;
    let sizeTimer: ReturnType<typeof setTimeout> | null = null;

    import('leaflet').then((L) => {
      if (disposed || !containerRef.current) return;

      if (!mapRef.current) {
        const startLat = userLocation
          ? userLocation.lat
          : pinnedEntries[0]?.business.lat || 39.8283;
        const startLng = userLocation
          ? userLocation.lng
          : pinnedEntries[0]?.business.lng || -98.5795;

        const map = L.map(containerRef.current, {
          center: [startLat, startLng],
          zoom: 12,
          scrollWheelZoom: false,
        });

        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
          attribution: '&copy; OpenStreetMap contributors',
          maxZoom: 19,
        }).addTo(map);

        mapRef.current = map;
        layerGroupRef.current = L.layerGroup().addTo(map);
      }

      const map = mapRef.current;
      const layerGroup = layerGroupRef.current;
      if (!map || !layerGroup) return;

      if (typeof ResizeObserver !== 'undefined' && containerRef.current) {
        resizeObserver = new ResizeObserver(() => {
          map.invalidateSize({ animate: false });
        });
        resizeObserver.observe(containerRef.current);
      }
      sizeTimer = setTimeout(() => {
        map.invalidateSize({ animate: false });
      }, 150);

      layerGroup.clearLayers();
      const boundsPoints: [number, number][] = [];

      if (userLocation) {
        const userIcon = L.divIcon({
          className: 'evereview-leaflet-user-pin',
          html: `<div style="width:24px;height:24px;border-radius:9999px;background:#1A5CFF;border:3px solid #FFFFFF;box-shadow:0 3px 10px rgba(26,92,255,0.5);"></div>`,
          iconSize: [24, 24],
          iconAnchor: [12, 12],
          popupAnchor: [0, -12],
        });

        const userPopup = document.createElement('div');
        userPopup.style.fontSize = '12px';
        userPopup.style.fontWeight = '700';
        userPopup.style.color = '#0B1219';
        userPopup.textContent = userLocation.label;

        L.marker([userLocation.lat, userLocation.lng], { icon: userIcon })
          .bindPopup(userPopup)
          .addTo(layerGroup);

        boundsPoints.push([userLocation.lat, userLocation.lng]);
      }

      const bizIcon = L.divIcon({
        className: 'evereview-leaflet-biz-pin',
        html: `<div style="width:26px;height:26px;border-radius:9999px;background:#EDE722;border:3px solid #0B1219;box-shadow:0 4px 10px rgba(11,18,25,0.35);display:flex;align-items:center;justify-content:center;"><div style="width:7px;height:7px;border-radius:9999px;background:#0B1219;"></div></div>`,
        iconSize: [26, 26],
        iconAnchor: [13, 13],
        popupAnchor: [0, -13],
      });

      for (const { business, distanceKm } of pinnedEntries) {
        const popupEl = document.createElement('div');
        popupEl.style.maxWidth = '230px';
        popupEl.style.color = '#0B1219';

        const catEl = document.createElement('div');
        catEl.style.fontSize = '10px';
        catEl.style.fontWeight = '800';
        catEl.style.textTransform = 'uppercase';
        catEl.style.letterSpacing = '0.06em';
        catEl.style.color = '#1A5CFF';
        catEl.textContent = business.category;

        const nameEl = document.createElement('div');
        nameEl.style.fontWeight = '800';
        nameEl.style.fontSize = '14px';
        nameEl.style.marginTop = '2px';
        nameEl.textContent = business.name;

        const metaEl = document.createElement('div');
        metaEl.style.fontSize = '11px';
        metaEl.style.color = '#4B525C';
        metaEl.style.marginTop = '4px';
        const ratingText =
          business.reviewCount > 0
            ? `${business.averageRating.toFixed(1)}/7 stars (${business.reviewCount} reviews)`
            : 'No reviews yet';
        const distText =
          typeof distanceKm === 'number' ? ` · ${formatDistanceLabel(distanceKm)}` : '';
        metaEl.textContent = `${ratingText}${distText}`;

        const linkEl = document.createElement('a');
        linkEl.href = `/businesses/${business.id}`;
        linkEl.style.display = 'inline-block';
        linkEl.style.marginTop = '6px';
        linkEl.style.fontSize = '11px';
        linkEl.style.fontWeight = '800';
        linkEl.style.textTransform = 'uppercase';
        linkEl.style.color = '#0B1219';
        linkEl.style.textDecoration = 'underline';
        linkEl.textContent = 'Open Business →';

        popupEl.appendChild(catEl);
        popupEl.appendChild(nameEl);
        popupEl.appendChild(metaEl);
        popupEl.appendChild(linkEl);

        L.marker([business.lat, business.lng], { icon: bizIcon })
          .bindPopup(popupEl)
          .addTo(layerGroup);

        boundsPoints.push([business.lat, business.lng]);
      }

      if (boundsPoints.length === 1) {
        map.setView(boundsPoints[0], 13);
      } else if (boundsPoints.length > 1) {
        map.fitBounds(L.latLngBounds(boundsPoints), {
          padding: [36, 36],
          maxZoom: 14,
        });
      }
    });

    return () => {
      disposed = true;
      if (sizeTimer) clearTimeout(sizeTimer);
      if (resizeObserver) resizeObserver.disconnect();
    };
  }, [shouldRender, pinnedEntries, userLocation]);

  // Clean up map instance on unmount
  useEffect(() => {
    return () => {
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        layerGroupRef.current = null;
      }
    };
  }, []);

  if (!shouldRender) {
    return (
      <div
        className={`${className} flex flex-col items-center justify-center p-5 text-center space-y-2`}
        aria-label="Map waiting for business coordinates"
      >
        <div className="text-xs font-extrabold uppercase tracking-wider text-[#16B59C]">
          Interactive Location Map
        </div>
        <p className="text-xs text-slate-300 max-w-[240px] leading-relaxed">
          Businesses with latitude &amp; longitude coordinates appear as pins here, or click Near Me to center your location.
        </p>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className={className}
      aria-label="Interactive Leaflet map of nearby businesses"
    />
  );
}
