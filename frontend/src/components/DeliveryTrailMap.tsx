"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type * as LeafletTypes from "leaflet";
import { ExternalLink, Map as MapIcon, Navigation, Radio } from "lucide-react";
import { Donation } from "@/lib/types";

interface DeliveryTrailMapProps {
  donation: Donation;
}

async function fetchFreeRoadRoute(
  from: { lat: number; lng: number },
  to: { lat: number; lng: number }
): Promise<[number, number][] | null> {
  try {
    // Free public OSRM routing endpoint (zero API key / zero billing)
    const url = `https://router.project-osrm.org/route/v1/driving/${from.lng},${from.lat};${to.lng},${to.lat}?overview=full&geometries=geojson`;
    const res = await fetch(url);
    if (!res.ok) return null;
    const data = await res.json();
    const coords = data?.routes?.[0]?.geometry?.coordinates;
    if (Array.isArray(coords) && coords.length >= 2) {
      return coords.map((pair: [number, number]) => [pair[1], pair[0]]);
    }
  } catch {
    // Fall back to direct dashed line if offline
  }
  return null;
}

export default function DeliveryTrailMap({ donation }: DeliveryTrailMapProps) {
  const freeGoogleEmbedKey =
    process.env.NEXT_PUBLIC_GOOGLE_MAPS_EMBED_KEY?.trim() || "";

  const [viewMode, setViewMode] = useState<"trail_map" | "google_embed">(
    "trail_map"
  );

  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<LeafletTypes.Map | null>(null);
  const layerGroupRef = useRef<LeafletTypes.LayerGroup | null>(null);
  const leafletRef = useRef<typeof LeafletTypes | null>(null);
  const hasFittedBoundsRef = useRef(false);

  const pickupPos = useMemo(
    () =>
      donation.pickup_lat !== null && donation.pickup_lng !== null
        ? { lat: donation.pickup_lat, lng: donation.pickup_lng }
        : null,
    [donation.pickup_lat, donation.pickup_lng]
  );

  const dropPos = useMemo(
    () =>
      donation.target_drop_point
        ? {
            lat: donation.target_drop_point.latitude,
            lng: donation.target_drop_point.longitude,
          }
        : null,
    [donation.target_drop_point]
  );

  const volunteerPos = useMemo(
    () =>
      donation.volunteer_lat !== null && donation.volunteer_lng !== null
        ? { lat: donation.volunteer_lat, lng: donation.volunteer_lng }
        : null,
    [donation.volunteer_lat, donation.volunteer_lng]
  );

  const center = volunteerPos ||
    pickupPos ||
    dropPos || { lat: 12.9716, lng: 77.5946 };

  const isActiveDelivery =
    donation.status === "ASSIGNED" || donation.status === "PICKED_UP";

  // Initialize Leaflet map
  useEffect(() => {
    if (viewMode !== "trail_map" || !containerRef.current) return;

    let cancelled = false;
    hasFittedBoundsRef.current = false;

    const init = async () => {
      const L = await import("leaflet");
      if (cancelled || !containerRef.current || mapRef.current) return;
      leafletRef.current = L;

      const map = L.map(containerRef.current, {
        center: [center.lat, center.lng],
        zoom: 14,
      });

      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "&copy; OpenStreetMap contributors",
        maxZoom: 19,
      }).addTo(map);

      const group = L.layerGroup().addTo(map);
      mapRef.current = map;
      layerGroupRef.current = group;
    };

    void init();

    return () => {
      cancelled = true;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        layerGroupRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewMode]);

  // Draw markers, live volunteer trail polyline, and planned road route
  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    const L = leafletRef.current;
    if (!map || !group || !L || viewMode !== "trail_map") return;

    let cancelled = false;

    const renderLayers = async () => {
      const routeStart = volunteerPos || pickupPos;
      const roadPath =
        routeStart && dropPos
          ? await fetchFreeRoadRoute(routeStart, dropPos)
          : null;

      if (cancelled || !mapRef.current || !layerGroupRef.current) return;
      group.clearLayers();

      const boundsPoints: [number, number][] = [];

      // 1. Planned route to destination Drop Point / Compost Hub (dashed line)
      if (routeStart && dropPos) {
        const plannedLatLngs: [number, number][] = roadPath || [
          [routeStart.lat, routeStart.lng],
          [dropPos.lat, dropPos.lng],
        ];
        L.polyline(plannedLatLngs, {
          color: "#78716c",
          weight: 4,
          opacity: 0.75,
          dashArray: "8 8",
        }).addTo(group);
      }

      // 2. Actual GPS Breadcrumb Trail traveled by the volunteer
      const trailLatLngs: [number, number][] = donation.trail_points.map((pt) => [
        pt.latitude,
        pt.longitude,
      ]);

      const trailColor =
        donation.safety_status === "GREEN" ? "#059669" : "#dc2626";

      if (trailLatLngs.length >= 2) {
        L.polyline(trailLatLngs, {
          color: trailColor,
          weight: 5,
          opacity: 0.95,
        }).addTo(group);
      }

      // Breadcrumb dots along trail
      trailLatLngs.forEach(([lat, lng], idx) => {
        boundsPoints.push([lat, lng]);
        L.circleMarker([lat, lng], {
          radius: idx === trailLatLngs.length - 1 ? 5 : 4,
          color: "#ffffff",
          weight: 1.5,
          fillColor: trailColor,
          fillOpacity: 1,
        })
          .bindTooltip(
            `Trail #${idx + 1} · ${new Date(
              donation.trail_points[idx].recorded_at
            ).toLocaleTimeString()}`
          )
          .addTo(group);
      });

      // 3. Donor Pickup Marker [P]
      if (pickupPos) {
        boundsPoints.push([pickupPos.lat, pickupPos.lng]);
        const pIcon = L.divIcon({
          className: "",
          html: `<div style="display:flex;align-items:center;justify-content:center;width:32px;height:32px;border-radius:9999px;background:#ea580c;color:#fff;font-weight:800;font-size:13px;border:3px solid #fff;box-shadow:0 3px 8px rgba(0,0,0,0.28);">P</div>`,
          iconSize: [32, 32],
          iconAnchor: [16, 16],
        });
        L.marker([pickupPos.lat, pickupPos.lng], { icon: pIcon })
          .bindPopup(`<strong>Donor Pickup</strong><br/>${donation.pickup_address}`)
          .addTo(group);
      }

      // 4. Destination Drop Point / Compost Hub Marker [D] / [C]
      if (dropPos && donation.target_drop_point) {
        boundsPoints.push([dropPos.lat, dropPos.lng]);
        const isFridge =
          donation.target_drop_point.point_type === "COMMUNITY_FRIDGE";
        const hubBg = isFridge ? "#059669" : "#b45309";
        const hubLetter = isFridge ? "D" : "C";
        const dIcon = L.divIcon({
          className: "",
          html: `<div style="display:flex;align-items:center;justify-content:center;width:34px;height:34px;border-radius:9999px;background:${hubBg};color:#fff;font-weight:800;font-size:13px;border:3px solid #fff;box-shadow:0 3px 8px rgba(0,0,0,0.28);">${hubLetter}</div>`,
          iconSize: [34, 34],
          iconAnchor: [17, 17],
        });
        L.marker([dropPos.lat, dropPos.lng], { icon: dIcon })
          .bindPopup(
            `<strong>${donation.target_drop_point.name}</strong><br/>${donation.target_drop_point.address}`
          )
          .addTo(group);
      }

      // 5. Live Volunteer Rider Marker [V]
      if (volunteerPos) {
        boundsPoints.push([volunteerPos.lat, volunteerPos.lng]);
        const vIcon = L.divIcon({
          className: "",
          html: `<div style="display:flex;align-items:center;justify-content:center;width:36px;height:36px;border-radius:9999px;background:#1c1917;color:#fff;font-weight:800;font-size:13px;border:3px solid #34d399;box-shadow:0 0 0 4px rgba(16,185,129,0.25),0 4px 10px rgba(0,0,0,0.35);">V</div>`,
          iconSize: [36, 36],
          iconAnchor: [18, 18],
        });
        L.marker([volunteerPos.lat, volunteerPos.lng], {
          icon: vIcon,
          zIndexOffset: 500,
        })
          .bindPopup(
            `<strong>Delivery Volunteer</strong>${
              donation.assigned_volunteer
                ? `: ${donation.assigned_volunteer}`
                : ""
            }`
          )
          .addTo(group);
      }

      if (boundsPoints.length >= 2 && !hasFittedBoundsRef.current) {
        map.fitBounds(L.latLngBounds(boundsPoints), { padding: [45, 45] });
        hasFittedBoundsRef.current = true;
      } else if (boundsPoints.length === 1 && !hasFittedBoundsRef.current) {
        map.setView(boundsPoints[0], 15);
        hasFittedBoundsRef.current = true;
      }
    };

    void renderLayers();

    return () => {
      cancelled = true;
    };
  }, [
    viewMode,
    pickupPos,
    dropPos,
    volunteerPos,
    donation.trail_points,
    donation.safety_status,
    donation.pickup_address,
    donation.target_drop_point,
    donation.assigned_volunteer,
  ]);

  // Build official FREE Google Maps Directions URL ($0.00 Maps URLs API — no API key needed!)
  const googleDirectionsUrl = useMemo(() => {
    const originCoord = pickupPos
      ? `${pickupPos.lat},${pickupPos.lng}`
      : encodeURIComponent(donation.pickup_address);
    const destCoord = dropPos
      ? `${dropPos.lat},${dropPos.lng}`
      : encodeURIComponent(donation.target_drop_point?.address || "");

    // Sample up to 8 waypoints from trail_points / current volunteer pos
    const sampledTrail = donation.trail_points.slice(-8);
    const waypointsStr =
      sampledTrail.length > 0
        ? sampledTrail.map((p) => `${p.latitude},${p.longitude}`).join("|")
        : volunteerPos
        ? `${volunteerPos.lat},${volunteerPos.lng}`
        : "";

    const wpParam = waypointsStr
      ? `&waypoints=${encodeURIComponent(waypointsStr)}`
      : "";

    return `https://www.google.com/maps/dir/?api=1&origin=${originCoord}&destination=${destCoord}${wpParam}&travelmode=driving`;
  }, [
    pickupPos,
    dropPos,
    volunteerPos,
    donation.trail_points,
    donation.pickup_address,
    donation.target_drop_point,
  ]);

  // Free Google Maps Embed ($0.00 Embed API v1/directions if key set, else zero-key Google Maps iframe)
  const googleEmbedSrc = useMemo(() => {
    if (freeGoogleEmbedKey && (pickupPos || volunteerPos) && dropPos) {
      const origin = pickupPos
        ? `${pickupPos.lat},${pickupPos.lng}`
        : `${volunteerPos!.lat},${volunteerPos!.lng}`;
      const dest = `${dropPos.lat},${dropPos.lng}`;
      const wp = volunteerPos
        ? `&waypoints=${volunteerPos.lat},${volunteerPos.lng}`
        : "";
      return `https://www.google.com/maps/embed/v1/directions?key=${encodeURIComponent(
        freeGoogleEmbedKey
      )}&origin=${origin}&destination=${dest}${wp}&mode=driving`;
    }
    const focus = volunteerPos || dropPos || pickupPos || center;
    return `https://maps.google.com/maps?q=${focus.lat},${focus.lng}&z=15&output=embed`;
  }, [freeGoogleEmbedKey, pickupPos, volunteerPos, dropPos, center]);

  return (
    <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 bg-stone-50 px-5 py-3.5">
        <div className="flex items-center gap-2">
          <Navigation className="h-4 w-4 text-saffron-600" />
          <h3 className="text-sm font-bold text-stone-900">
            Live Volunteer Delivery Trail
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {isActiveDelivery && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-2.5 py-0.5 font-semibold text-emerald-800">
              <Radio className="h-3.5 w-3.5 animate-pulse text-emerald-600" />
              Live Auto-Refresh (4s)
            </span>
          )}
          <span className="rounded-full bg-stone-200/80 px-2.5 py-0.5 font-medium text-stone-700">
            {donation.trail_points.length} GPS trail{" "}
            {donation.trail_points.length === 1 ? "point" : "points"}
          </span>

          <div className="inline-flex rounded-lg border border-stone-200 bg-white p-0.5">
            <button
              type="button"
              onClick={() => setViewMode("trail_map")}
              className={`rounded-md px-2.5 py-1 font-semibold transition ${
                viewMode === "trail_map"
                  ? "bg-stone-900 text-white"
                  : "text-stone-600 hover:text-stone-900"
              }`}
            >
              Live Trail Map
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
              Google Embed
            </button>
          </div>
        </div>
      </div>

      {viewMode === "trail_map" ? (
        <div
          ref={containerRef}
          className="h-80 w-full bg-stone-100 sm:h-96"
        />
      ) : (
        <div className="h-80 w-full bg-stone-100 sm:h-96">
          <iframe
            title="Google Maps Delivery View"
            src={googleEmbedSrc}
            className="h-full w-full border-0"
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
          />
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-stone-200 bg-white px-5 py-3 text-xs text-stone-600">
        <div className="flex flex-wrap items-center gap-4">
          <span>
            <strong className="text-saffron-600">[P]</strong> Donor Pickup
          </span>
          <span>
            <strong className="text-stone-900">[V]</strong> Delivery Volunteer
          </span>
          <span>
            <strong
              className={
                donation.safety_status === "GREEN"
                  ? "text-emerald-700"
                  : "text-amber-700"
              }
            >
              [{donation.safety_status === "GREEN" ? "D" : "C"}]
            </strong>{" "}
            {donation.target_drop_point?.name || "Assigned Hub"}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {donation.volunteer_updated_at && (
            <span className="text-stone-500">
              Last GPS ping:{" "}
              {new Date(donation.volunteer_updated_at).toLocaleTimeString()}
            </span>
          )}
          <a
            href={googleDirectionsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-semibold text-saffron-600 hover:underline"
          >
            <span>Open Full Route in Google Maps</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>
    </div>
  );
}
