"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type * as LeafletTypes from "leaflet";
import { Crosshair, ExternalLink, Loader2, Map as MapIcon, MapPin } from "lucide-react";

interface DonorLocationPickerProps {
  address: string;
  latitude: number | null;
  longitude: number | null;
  onAddressChange: (address: string) => void;
  onCoordinatesChange: (lat: number | null, lng: number | null) => void;
}

const DEFAULT_CENTER = { lat: 12.9716, lng: 77.5946 };

async function freeReverseGeocode(lat: number, lng: number): Promise<string | null> {
  // 1. Free OpenStreetMap Nominatim reverse geocoding (no API key / no billing)
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&accept-language=en`,
      { headers: { Accept: "application/json" } }
    );
    if (res.ok) {
      const data = await res.json();
      if (typeof data?.display_name === "string" && data.display_name.trim()) {
        return data.display_name.trim();
      }
    }
  } catch {
    // try secondary free geocoder
  }

  // 2. Fallback: BigDataCloud free client-side reverse geocoder (no API key / no billing)
  try {
    const res = await fetch(
      `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lng}&localityLanguage=en`
    );
    if (res.ok) {
      const data = await res.json();
      const parts = [
        data?.locality,
        data?.city,
        data?.principalSubdivision,
        data?.postcode,
        data?.countryName,
      ].filter(Boolean);
      if (parts.length > 0) {
        return parts.join(", ");
      }
    }
  } catch {
    // ignore
  }

  return null;
}

export default function DonorLocationPicker({
  address,
  latitude,
  longitude,
  onAddressChange,
  onCoordinatesChange,
}: DonorLocationPickerProps) {
  const freeGoogleEmbedKey =
    process.env.NEXT_PUBLIC_GOOGLE_MAPS_EMBED_KEY?.trim() || "";

  const [detecting, setDetecting] = useState(false);
  const [geoStatus, setGeoStatus] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<"interactive" | "google_embed">(
    "interactive"
  );

  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<LeafletTypes.Map | null>(null);
  const markerRef = useRef<LeafletTypes.Marker | null>(null);
  const leafletRef = useRef<typeof LeafletTypes | null>(null);

  const resolveAndFillAddress = useCallback(
    async (lat: number, lng: number) => {
      setGeoStatus("Looking up street address...");
      const resolved = await freeReverseGeocode(lat, lng);
      if (resolved) {
        onAddressChange(resolved);
        setGeoStatus(
          "Current location detected. Click the map or drag the pin to fine-tune."
        );
      } else {
        if (!address.trim()) {
          onAddressChange(`GPS (${lat}, ${lng})`);
        }
        setGeoStatus(
          `GPS pinned (${lat.toFixed(5)}, ${lng.toFixed(
            5
          )}). Please add street/building details above.`
        );
      }
    },
    [address, onAddressChange]
  );

  // Keep latest callbacks in refs for map click/drag handlers
  const coordsCallbackRef = useRef(onCoordinatesChange);
  const resolveCallbackRef = useRef(resolveAndFillAddress);
  useEffect(() => {
    coordsCallbackRef.current = onCoordinatesChange;
    resolveCallbackRef.current = resolveAndFillAddress;
  }, [onCoordinatesChange, resolveAndFillAddress]);

  // Initialize interactive Leaflet map (100% free, zero API key)
  useEffect(() => {
    if (viewMode !== "interactive" || !containerRef.current) return;

    let cancelled = false;

    const initMap = async () => {
      const L = await import("leaflet");
      if (cancelled || !containerRef.current || mapRef.current) return;
      leafletRef.current = L;

      const startLat = latitude ?? DEFAULT_CENTER.lat;
      const startLng = longitude ?? DEFAULT_CENTER.lng;

      const map = L.map(containerRef.current, {
        center: [startLat, startLng],
        zoom: 14,
      });

      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "&copy; OpenStreetMap contributors",
        maxZoom: 19,
      }).addTo(map);

      map.on("click", (e: LeafletTypes.LeafletMouseEvent) => {
        const lat = Number(e.latlng.lat.toFixed(6));
        const lng = Number(e.latlng.lng.toFixed(6));
        coordsCallbackRef.current(lat, lng);
        void resolveCallbackRef.current(lat, lng);
      });

      mapRef.current = map;
    };

    void initMap();

    return () => {
      cancelled = true;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        markerRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewMode]);

  // Sync marker position whenever latitude/longitude changes
  useEffect(() => {
    const map = mapRef.current;
    const L = leafletRef.current;
    if (!map || !L || viewMode !== "interactive") return;

    if (latitude === null || longitude === null) {
      if (markerRef.current) {
        markerRef.current.remove();
        markerRef.current = null;
      }
      return;
    }

    const pinIcon = L.divIcon({
      className: "",
      html: `<div style="display:flex;align-items:center;justify-content:center;width:32px;height:32px;border-radius:9999px;background:#ea580c;color:#fff;font-weight:800;font-size:13px;border:3px solid #fff;box-shadow:0 3px 10px rgba(0,0,0,0.3);">P</div>`,
      iconSize: [32, 32],
      iconAnchor: [16, 16],
    });

    if (!markerRef.current) {
      const m = L.marker([latitude, longitude], {
        draggable: true,
        icon: pinIcon,
      }).addTo(map);

      m.on("dragend", () => {
        const pos = m.getLatLng();
        const lat = Number(pos.lat.toFixed(6));
        const lng = Number(pos.lng.toFixed(6));
        coordsCallbackRef.current(lat, lng);
        void resolveCallbackRef.current(lat, lng);
      });
      markerRef.current = m;
    } else {
      markerRef.current.setLatLng([latitude, longitude]);
    }

    map.setView([latitude, longitude], Math.max(map.getZoom(), 15));
  }, [latitude, longitude, viewMode]);

  const detectCurrentLocation = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGeoStatus(
        "Geolocation is not supported by your browser. Please enter your pickup address manually."
      );
      return;
    }

    setDetecting(true);
    setGeoStatus("Detecting your current GPS location...");

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const lat = Number(position.coords.latitude.toFixed(6));
        const lng = Number(position.coords.longitude.toFixed(6));
        onCoordinatesChange(lat, lng);
        setDetecting(false);
        void resolveAndFillAddress(lat, lng);
      },
      (err) => {
        setDetecting(false);
        setGeoStatus(
          err.code === err.PERMISSION_DENIED
            ? "Location permission was denied. Allow browser location access or click directly on the map below."
            : "Could not detect GPS automatically. Click on the map below or type your address."
        );
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };

  const activeLat = latitude ?? DEFAULT_CENTER.lat;
  const activeLng = longitude ?? DEFAULT_CENTER.lng;

  // Free Google Maps Embed URL ($0.00 Embed API if key set, otherwise zero-key Google Maps iframe)
  const googleEmbedSrc = freeGoogleEmbedKey
    ? `https://www.google.com/maps/embed/v1/place?key=${encodeURIComponent(
        freeGoogleEmbedKey
      )}&q=${activeLat},${activeLng}&zoom=16`
    : `https://maps.google.com/maps?q=${activeLat},${activeLng}&z=16&output=embed`;

  // Free Google Maps URLs API (official $0.00 no-key link)
  const googleMapsExternalUrl = `https://www.google.com/maps/search/?api=1&query=${activeLat},${activeLng}`;

  return (
    <div className="space-y-3 rounded-xl border border-stone-200 bg-stone-50/70 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <label className="block text-sm font-semibold text-stone-800">
            Pickup Location <span className="text-red-600">*</span>
          </label>
          <p className="text-xs text-stone-500">
            Detect your current GPS location for free—auto-fills your street address &amp; matches the nearest hub.
          </p>
        </div>

        <button
          type="button"
          onClick={detectCurrentLocation}
          disabled={detecting}
          className="inline-flex items-center gap-1.5 rounded-lg bg-stone-900 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-stone-800 disabled:opacity-60"
        >
          {detecting ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Crosshair className="h-4 w-4 text-saffron-200" />
          )}
          <span>{detecting ? "Detecting..." : "Detect Current Location"}</span>
        </button>
      </div>

      <div className="relative">
        <MapPin className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-stone-400" />
        <input
          type="text"
          required
          value={address}
          onChange={(e) => onAddressChange(e.target.value)}
          placeholder="House / restaurant name, street, landmark, city..."
          className="w-full rounded-lg border border-stone-300 bg-white py-2.5 pl-9 pr-3 text-sm text-stone-900 placeholder:text-stone-400 focus:border-saffron-500 focus:outline-none focus:ring-2 focus:ring-saffron-500/20"
        />
      </div>

      {geoStatus && (
        <p className="text-xs font-medium text-stone-600">{geoStatus}</p>
      )}

      {/* Map Mode Switcher: Interactive Pin Picker vs Free Google Maps Embed */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <div className="inline-flex rounded-lg border border-stone-200 bg-white p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setViewMode("interactive")}
            className={`rounded-md px-2.5 py-1 font-semibold transition ${
              viewMode === "interactive"
                ? "bg-stone-900 text-white"
                : "text-stone-600 hover:text-stone-900"
            }`}
          >
            Interactive Pin Picker (Free)
          </button>
          <button
            type="button"
            onClick={() => setViewMode("google_embed")}
            className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-semibold transition ${
              viewMode === "google_embed"
                ? "bg-stone-900 text-white"
                : "text-stone-600 hover:text-stone-900"
            }`}
          >
            <MapIcon className="h-3 w-3" />
            Google Maps Embed (Free)
          </button>
        </div>

        {latitude !== null && longitude !== null && (
          <a
            href={googleMapsExternalUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs font-semibold text-saffron-600 hover:underline"
          >
            <span>Verify on Google Maps</span>
            <ExternalLink className="h-3 w-3" />
          </a>
        )}
      </div>

      {viewMode === "interactive" ? (
        <div
          ref={containerRef}
          className="h-56 w-full overflow-hidden rounded-lg border border-stone-300 bg-stone-200"
        />
      ) : (
        <div className="h-56 w-full overflow-hidden rounded-lg border border-stone-300 bg-stone-200">
          <iframe
            title="Google Maps Pickup Preview"
            src={googleEmbedSrc}
            className="h-full w-full border-0"
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
          />
        </div>
      )}

      {latitude !== null && longitude !== null && (
        <p className="text-[11px] text-stone-500">
          Pinned GPS: {latitude.toFixed(5)}, {longitude.toFixed(5)}{" "}
          {viewMode === "interactive" && "(click map or drag [P] pin to adjust)"}
        </p>
      )}
    </div>
  );
}
