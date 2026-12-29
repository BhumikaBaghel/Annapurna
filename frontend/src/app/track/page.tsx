"use client";

import { FormEvent, Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  CheckCircle2,
  Clock,
  Loader2,
  MapPin,
  Search,
  Sparkles,
  User,
} from "lucide-react";
import DeliveryTrailMap from "@/components/DeliveryTrailMap";
import SafetyBadge from "@/components/SafetyBadge";
import { resolveImageUrl, trackDonationByCode } from "@/lib/api";
import { Donation, DonationStatus } from "@/lib/types";

function getTimelineSteps(isGreen: boolean): {
  key: DonationStatus;
  label: string;
}[] {
  return [
    { key: "PENDING_PICKUP", label: "Pending Pickup" },
    { key: "ASSIGNED", label: "Volunteer Assigned" },
    { key: "PICKED_UP", label: "Picked Up" },
    {
      key: isGreen ? "DELIVERED" : "COMPOSTED",
      label: isGreen ? "Delivered to Drop Point" : "Composted at Hub",
    },
  ];
}

function TrackContent() {
  const searchParams = useSearchParams();
  const initialCode = searchParams.get("code") || "";

  const [codeInput, setCodeInput] = useState(initialCode);
  const [donation, setDonation] = useState<Donation | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadDonation = useCallback(async (code: string, silent = false) => {
    if (!code.trim()) return;
    if (!silent) {
      setLoading(true);
      setError(null);
    }
    try {
      const data = await trackDonationByCode(code);
      setDonation(data);
    } catch (err) {
      if (!silent) {
        setDonation(null);
        setError(
          err instanceof Error ? err.message : "Could not find tracking code."
        );
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initialCode) {
      setCodeInput(initialCode);
      void loadDonation(initialCode);
    }
  }, [initialCode, loadDonation]);

  // Poll every 4s while volunteer is assigned or en route so trail updates live
  useEffect(() => {
    if (!donation) return;
    if (donation.status !== "ASSIGNED" && donation.status !== "PICKED_UP") {
      return;
    }
    const timer = setInterval(() => {
      void loadDonation(donation.tracking_code, true);
    }, 4000);
    return () => clearInterval(timer);
  }, [donation, loadDonation]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void loadDonation(codeInput);
  };

  const steps = donation
    ? getTimelineSteps(donation.safety_status === "GREEN")
    : [];
  const activeStepIndex = donation
    ? steps.findIndex((s) => s.key === donation.status)
    : -1;

  return (
    <div className="mx-auto max-w-5xl space-y-8 px-4 py-8 sm:px-6 sm:py-10">
      <div className="space-y-2">
        <h1 className="text-2xl font-extrabold text-stone-900 sm:text-3xl">
          Track Your Food Donation &amp; Delivery Trail
        </h1>
        <p className="text-sm text-stone-600">
          Enter your tracking code (e.g., <code className="font-mono">ANP-4821</code>) to see live volunteer status, destination drop point, and the delivery trail on Google Maps.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="flex flex-col gap-3 rounded-2xl border border-stone-200 bg-white p-4 shadow-sm sm:flex-row"
      >
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-stone-400" />
          <input
            type="text"
            required
            value={codeInput}
            onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
            placeholder="Enter tracking code (e.g., ANP-4821)"
            className="w-full rounded-xl border border-stone-300 py-2.5 pl-10 pr-4 font-mono text-sm uppercase text-stone-900 focus:border-saffron-500 focus:outline-none"
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-saffron-500 px-6 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-saffron-600 disabled:opacity-60"
        >
          {loading && <Loader2 className="h-4 w-4 animate-spin" />}
          <span>Track Delivery</span>
        </button>
      </form>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-medium text-red-800">
          {error}
        </div>
      )}

      {donation && (
        <div className="space-y-6">
          {/* Progress Timeline */}
          <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="font-mono text-xs font-bold uppercase text-stone-500">
                  Tracking Code · {donation.tracking_code}
                </span>
                <h2 className="text-xl font-extrabold text-stone-900">
                  {donation.dish_name} ({donation.quantity_value}{" "}
                  {donation.quantity_unit})
                </h2>
              </div>
              <SafetyBadge
                status={donation.safety_status}
                score={donation.safety_score}
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-4">
              {steps.map((step, idx) => {
                const completed = idx <= activeStepIndex;
                const current = idx === activeStepIndex;
                return (
                  <div
                    key={step.key}
                    className={`rounded-xl border p-3.5 transition ${
                      current
                        ? "border-saffron-400 bg-saffron-50/70"
                        : completed
                        ? "border-emerald-200 bg-emerald-50/50"
                        : "border-stone-200 bg-stone-50/60 opacity-70"
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <CheckCircle2
                        className={`h-4 w-4 ${
                          completed ? "text-emerald-600" : "text-stone-400"
                        }`}
                      />
                      <span className="text-xs font-bold text-stone-900">
                        Step {idx + 1}
                      </span>
                    </div>
                    <p className="mt-1 text-xs font-semibold text-stone-700">
                      {step.label}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Live Delivery Trail Map */}
          <DeliveryTrailMap donation={donation} />

          {/* Details & Destination Grid */}
          <div className="grid gap-6 md:grid-cols-2">
            <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm space-y-4">
              <h3 className="text-sm font-bold uppercase tracking-wider text-stone-500">
                Dish &amp; Safety Inspection
              </h3>
              <div className="flex gap-4">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={resolveImageUrl(donation.image_url)}
                  alt={donation.dish_name}
                  className="h-24 w-24 shrink-0 rounded-xl border border-stone-200 object-cover"
                />
                <div className="space-y-1 text-xs text-stone-600">
                  <p className="text-sm font-bold text-stone-900">
                    {donation.dish_name}
                  </p>
                  <p className="flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5" />
                    {donation.age_hours}h old ·{" "}
                    {donation.storage_condition.replace("_", " ")}
                  </p>
                  <p>{donation.safety_reason}</p>
                </div>
              </div>
              <div className="rounded-xl bg-stone-50 p-3 text-xs text-stone-700">
                <span className="flex items-center gap-1 font-bold text-stone-900">
                  <Sparkles className="h-3.5 w-3.5 text-saffron-600" />
                  Gemini Vision Notes
                </span>
                <p className="mt-1">{donation.ai_observations}</p>
              </div>
            </div>

            <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm space-y-4">
              <h3 className="text-sm font-bold uppercase tracking-wider text-stone-500">
                Volunteer &amp; Destination Hub
              </h3>

              <div className="space-y-3 text-xs text-stone-700">
                <div className="flex items-center gap-2 rounded-xl bg-stone-50 p-3">
                  <User className="h-4 w-4 text-stone-500" />
                  <span>
                    Delivery Volunteer:{" "}
                    <strong className="text-stone-900">
                      {donation.assigned_volunteer ||
                        "Awaiting volunteer claim"}
                    </strong>
                  </span>
                </div>

                <div className="rounded-xl border border-stone-200 p-3.5 space-y-1">
                  <span className="text-[11px] font-semibold uppercase text-stone-400">
                    Pickup From
                  </span>
                  <p className="flex items-start gap-1.5 font-medium text-stone-800">
                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-stone-500" />
                    <span>{donation.pickup_address}</span>
                  </p>
                </div>

                {donation.target_drop_point && (
                  <div className="rounded-xl border border-stone-200 p-3.5 space-y-1">
                    <span className="text-[11px] font-semibold uppercase text-stone-400">
                      Delivering To (
                      {donation.target_drop_point.point_type ===
                      "COMMUNITY_FRIDGE"
                        ? "Community Drop Point"
                        : "Compost Hub"}
                      )
                    </span>
                    <p className="text-sm font-bold text-stone-900">
                      {donation.target_drop_point.name}
                    </p>
                    <p className="flex items-start gap-1.5 text-stone-600">
                      <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-saffron-600" />
                      <span>{donation.target_drop_point.address}</span>
                    </p>
                    <p className="text-stone-500">
                      {donation.target_drop_point.hours}
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function TrackPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-5xl px-4 py-12 text-sm text-stone-500">
          Loading delivery tracker...
        </div>
      }
    >
      <TrackContent />
    </Suspense>
  );
}
