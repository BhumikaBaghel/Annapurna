"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  CheckCircle,
  Clock,
  ExternalLink,
  Loader2,
  MapPin,
  Navigation,
  Phone,
  Play,
  Radio,
  Square,
  Truck,
  User,
} from "lucide-react";
import SafetyBadge from "./SafetyBadge";
import {
  recordVolunteerLocation,
  resolveImageUrl,
  updateDonationStatus,
} from "@/lib/api";
import { Donation, DonationStatus, DropPoint } from "@/lib/types";

interface DonationCardProps {
  donation: Donation;
  dropPoints: DropPoint[];
  onUpdated: (updated: Donation) => void;
}

const STATUS_LABELS: Record<DonationStatus, string> = {
  PENDING_PICKUP: "Pending Pickup",
  ASSIGNED: "Volunteer Assigned",
  PICKED_UP: "Picked Up · En Route",
  DELIVERED: "Delivered to Drop Point",
  COMPOSTED: "Diverted to Compost Hub",
};

export default function DonationCard({
  donation,
  dropPoints,
  onUpdated,
}: DonationCardProps) {
  const isGreen = donation.safety_status === "GREEN";
  const compatibleDropPoints = dropPoints.filter((dp) =>
    isGreen
      ? dp.point_type === "COMMUNITY_FRIDGE"
      : dp.point_type === "COMPOST_HUB"
  );

  const [volunteerName, setVolunteerName] = useState(
    donation.assigned_volunteer || ""
  );
  const [selectedDropPointId, setSelectedDropPointId] = useState<number>(
    donation.target_drop_point_id || compatibleDropPoints[0]?.id || 0
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Live GPS watch & desktop simulation state
  const [gpsSharing, setGpsSharing] = useState(false);
  const [simulating, setSimulating] = useState(false);
  const watchIdRef = useRef<number | null>(null);
  const simTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const simStepRef = useRef<number>(0);

  useEffect(() => {
    if (donation.target_drop_point_id) {
      setSelectedDropPointId(donation.target_drop_point_id);
    }
  }, [donation.target_drop_point_id]);

  // Cleanup watchers on unmount or when delivery completes
  useEffect(() => {
    const isFinished =
      donation.status === "DELIVERED" || donation.status === "COMPOSTED";
    if (isFinished) {
      if (watchIdRef.current !== null && typeof navigator !== "undefined") {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      if (simTimerRef.current) {
        clearInterval(simTimerRef.current);
        simTimerRef.current = null;
      }
      setGpsSharing(false);
      setSimulating(false);
    }
  }, [donation.status]);

  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null && typeof navigator !== "undefined") {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
      if (simTimerRef.current) {
        clearInterval(simTimerRef.current);
      }
    };
  }, []);

  const handleStatusTransition = async (nextStatus: DonationStatus) => {
    setError(null);
    if (nextStatus === "ASSIGNED" && !volunteerName.trim()) {
      setError("Please enter your volunteer name to claim this pickup.");
      return;
    }

    setBusy(true);
    try {
      const updated = await updateDonationStatus(donation.id, {
        status: nextStatus,
        assigned_volunteer: volunteerName.trim() || undefined,
        target_drop_point_id: selectedDropPointId || undefined,
      });
      onUpdated(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update status.");
    } finally {
      setBusy(false);
    }
  };

  const handleDropPointChange = async (newDropPointId: number) => {
    setSelectedDropPointId(newDropPointId);
    if (donation.status === "ASSIGNED" || donation.status === "PICKED_UP") {
      setBusy(true);
      setError(null);
      try {
        const updated = await updateDonationStatus(donation.id, {
          status: donation.status,
          target_drop_point_id: newDropPointId,
        });
        onUpdated(updated);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Could not change drop point."
        );
      } finally {
        setBusy(false);
      }
    }
  };

  const toggleLiveGps = () => {
    if (gpsSharing) {
      if (watchIdRef.current !== null && typeof navigator !== "undefined") {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      setGpsSharing(false);
      return;
    }

    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setError("Browser geolocation is not available on this device.");
      return;
    }

    setError(null);
    setGpsSharing(true);
    const id = navigator.geolocation.watchPosition(
      async (pos) => {
        try {
          const updated = await recordVolunteerLocation(
            donation.id,
            Number(pos.coords.latitude.toFixed(6)),
            Number(pos.coords.longitude.toFixed(6))
          );
          onUpdated(updated);
        } catch (err) {
          setError(
            err instanceof Error ? err.message : "GPS ping failed."
          );
        }
      },
      () => {
        setError("Unable to read live GPS. Try 'Simulate Trail' on desktop.");
        setGpsSharing(false);
      },
      { enableHighAccuracy: true, maximumAge: 3000, timeout: 10000 }
    );
    watchIdRef.current = id;
  };

  const toggleSimulateTrail = () => {
    if (simulating) {
      if (simTimerRef.current) {
        clearInterval(simTimerRef.current);
        simTimerRef.current = null;
      }
      setSimulating(false);
      return;
    }

    const dest =
      compatibleDropPoints.find((d) => d.id === selectedDropPointId) ||
      donation.target_drop_point;
    if (!dest) {
      setError("Select a destination hub before simulating trail.");
      return;
    }

    const startLat =
      donation.volunteer_lat ??
      donation.pickup_lat ??
      dest.latitude - 0.015;
    const startLng =
      donation.volunteer_lng ??
      donation.pickup_lng ??
      dest.longitude - 0.015;

    const totalSteps = 8;
    simStepRef.current = 0;
    setError(null);
    setSimulating(true);

    const pushStep = async () => {
      simStepRef.current += 1;
      const t = Math.min(1, simStepRef.current / totalSteps);
      // Slight realistic road curve offset
      const curveOffset = Math.sin(t * Math.PI) * 0.0018;
      const lat = Number(
        (startLat + (dest.latitude - startLat) * t + curveOffset).toFixed(6)
      );
      const lng = Number(
        (startLng + (dest.longitude - startLng) * t - curveOffset * 0.6).toFixed(6)
      );

      try {
        const updated = await recordVolunteerLocation(donation.id, lat, lng);
        onUpdated(updated);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Simulation ping failed."
        );
      }

      if (t >= 1 && simTimerRef.current) {
        clearInterval(simTimerRef.current);
        simTimerRef.current = null;
        setSimulating(false);
      }
    };

    void pushStep();
    simTimerRef.current = setInterval(() => {
      void pushStep();
    }, 2500);
  };

  const isActive =
    donation.status === "ASSIGNED" || donation.status === "PICKED_UP";
  const isCompleted =
    donation.status === "DELIVERED" || donation.status === "COMPOSTED";

  return (
    <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm">
      <div className="grid gap-5 p-5 md:grid-cols-[220px_1fr]">
        <div className="space-y-2">
          <div className="overflow-hidden rounded-xl border border-stone-200 bg-stone-100">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={resolveImageUrl(donation.image_url)}
              alt={donation.dish_name}
              className="h-44 w-full object-cover"
            />
          </div>
          <div className="flex items-center justify-between text-xs text-stone-500">
            <span className="font-mono font-bold text-stone-800">
              {donation.tracking_code}
            </span>
            <Link
              href={`/track?code=${donation.tracking_code}`}
              className="inline-flex items-center gap-1 font-semibold text-saffron-600 hover:underline"
            >
              <span>Donor Map</span>
              <ExternalLink className="h-3 w-3" />
            </Link>
          </div>
        </div>

        <div className="flex flex-col justify-between space-y-4">
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <SafetyBadge
                status={donation.safety_status}
                score={donation.safety_score}
                size="sm"
              />
              <span className="inline-flex items-center gap-1.5 rounded-full bg-stone-100 px-3 py-1 text-xs font-semibold text-stone-700">
                <Truck className="h-3.5 w-3.5 text-stone-500" />
                {STATUS_LABELS[donation.status]}
              </span>
            </div>

            <div>
              <h3 className="text-lg font-bold text-stone-900">
                {donation.dish_name}{" "}
                <span className="text-sm font-medium text-stone-500">
                  ({donation.quantity_value} {donation.quantity_unit})
                </span>
              </h3>
              <p className="mt-0.5 flex flex-wrap items-center gap-3 text-xs text-stone-500">
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5" />
                  {donation.age_hours}h old · {donation.storage_condition.replace("_", " ")}
                </span>
                {donation.donor_name && (
                  <span className="inline-flex items-center gap-1">
                    <User className="h-3.5 w-3.5" />
                    Donor: {donation.donor_name}
                  </span>
                )}
              </p>
            </div>

            <div className="rounded-lg border border-stone-200/80 bg-stone-50 px-3 py-2 text-xs text-stone-700">
              <p className="font-medium text-stone-800">{donation.safety_reason}</p>
              <p className="mt-1 text-stone-500">
                <strong>Gemini Vision:</strong> {donation.ai_observations}
              </p>
            </div>

            <div className="grid gap-2 text-xs text-stone-700 sm:grid-cols-2">
              <p className="flex items-start gap-1.5">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-saffron-600" />
                <span>
                  <strong>Pickup:</strong> {donation.pickup_address}
                </span>
              </p>
              <p className="flex items-center gap-1.5">
                <Phone className="h-4 w-4 shrink-0 text-stone-500" />
                <span>
                  <strong>Contact:</strong> {donation.contact_phone}
                </span>
              </p>
            </div>
          </div>

          {!isCompleted && (
            <div className="space-y-3 border-t border-stone-200 pt-3.5">
              <div className="grid gap-3 sm:grid-cols-2">
                {donation.status === "PENDING_PICKUP" ? (
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-stone-700">
                      Volunteer Name
                    </label>
                    <input
                      type="text"
                      value={volunteerName}
                      onChange={(e) => setVolunteerName(e.target.value)}
                      placeholder="Enter your name to claim..."
                      className="w-full rounded-lg border border-stone-300 px-3 py-2 text-xs text-stone-900 focus:border-saffron-500 focus:outline-none"
                    />
                  </div>
                ) : (
                  <div className="flex items-center gap-2 text-xs text-stone-700">
                    <User className="h-4 w-4 text-stone-500" />
                    <span>
                      Assigned Volunteer:{" "}
                      <strong className="text-stone-900">
                        {donation.assigned_volunteer}
                      </strong>
                    </span>
                  </div>
                )}

                <div>
                  <label className="mb-1 block text-xs font-semibold text-stone-700">
                    Target {isGreen ? "Community Drop Point" : "Compost Hub"}
                  </label>
                  <select
                    value={selectedDropPointId}
                    onChange={(e) => handleDropPointChange(Number(e.target.value))}
                    disabled={busy}
                    className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs text-stone-900 focus:border-saffron-500 focus:outline-none"
                  >
                    {compatibleDropPoints.map((dp) => (
                      <option key={dp.id} value={dp.id}>
                        {dp.name} ({dp.area})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  {donation.status === "PENDING_PICKUP" && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleStatusTransition("ASSIGNED")}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-stone-900 px-4 py-2 text-xs font-semibold text-white hover:bg-stone-800 disabled:opacity-60"
                    >
                      {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      Claim Pickup
                    </button>
                  )}

                  {donation.status === "ASSIGNED" && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleStatusTransition("PICKED_UP")}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-saffron-500 px-4 py-2 text-xs font-semibold text-white hover:bg-saffron-600 disabled:opacity-60"
                    >
                      {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      Mark Picked Up from Donor
                    </button>
                  )}

                  {donation.status === "PICKED_UP" && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        handleStatusTransition(isGreen ? "DELIVERED" : "COMPOSTED")
                      }
                      className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold text-white disabled:opacity-60 ${
                        isGreen
                          ? "bg-emerald-600 hover:bg-emerald-700"
                          : "bg-red-600 hover:bg-red-700"
                      }`}
                    >
                      {busy ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <CheckCircle className="h-3.5 w-3.5" />
                      )}
                      {isGreen
                        ? "Mark Delivered to Drop Point"
                        : "Mark Delivered to Compost Hub"}
                    </button>
                  )}
                </div>

                {isActive && (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={toggleLiveGps}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                        gpsSharing
                          ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                          : "border-stone-300 bg-white text-stone-700 hover:bg-stone-50"
                      }`}
                    >
                      <Radio
                        className={`h-3.5 w-3.5 ${
                          gpsSharing ? "animate-pulse text-emerald-600" : ""
                        }`}
                      />
                      {gpsSharing ? "Sharing Live GPS" : "Share Live GPS"}
                    </button>

                    <button
                      type="button"
                      onClick={toggleSimulateTrail}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                        simulating
                          ? "border-saffron-300 bg-saffron-50 text-saffron-700"
                          : "border-stone-300 bg-white text-stone-700 hover:bg-stone-50"
                      }`}
                    >
                      {simulating ? (
                        <Square className="h-3 w-3 fill-current" />
                      ) : (
                        <Play className="h-3 w-3 fill-current" />
                      )}
                      {simulating
                        ? "Simulating Rider..."
                        : "Simulate Delivery Trail"}
                    </button>

                    <span className="inline-flex items-center gap-1 text-[11px] text-stone-500">
                      <Navigation className="h-3 w-3" />
                      {donation.trail_points.length} pts
                    </span>
                  </div>
                )}
              </div>

              {error && (
                <p className="text-xs font-medium text-red-600">{error}</p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
