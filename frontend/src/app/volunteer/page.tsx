"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2, RefreshCw, Search } from "lucide-react";
import DonationCard from "@/components/DonationCard";
import { fetchDonations, fetchDropPoints } from "@/lib/api";
import { Donation, DropPoint, SafetyStatus } from "@/lib/types";

type StatusTab = "ACTIVE" | "PENDING_PICKUP" | "COMPLETED" | "ALL";

export default function VolunteerPage() {
  const [donations, setDonations] = useState<Donation[]>([]);
  const [dropPoints, setDropPoints] = useState<DropPoint[]>([]);
  const [safetyFilter, setSafetyFilter] = useState<"ALL" | SafetyStatus>("ALL");
  const [statusTab, setStatusTab] = useState<StatusTab>("ACTIVE");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [donList, dpList] = await Promise.all([
        fetchDonations({
          safety_status: safetyFilter === "ALL" ? undefined : safetyFilter,
          q: search.trim() || undefined,
        }),
        fetchDropPoints(),
      ]);
      setDonations(donList);
      setDropPoints(dpList);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not load pickup queue."
      );
    } finally {
      setLoading(false);
    }
  }, [safetyFilter, search]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const filteredDonations = donations.filter((item) => {
    if (statusTab === "ACTIVE") {
      return (
        item.status === "PENDING_PICKUP" ||
        item.status === "ASSIGNED" ||
        item.status === "PICKED_UP"
      );
    }
    if (statusTab === "PENDING_PICKUP") {
      return item.status === "PENDING_PICKUP";
    }
    if (statusTab === "COMPLETED") {
      return item.status === "DELIVERED" || item.status === "COMPOSTED";
    }
    return true;
  });

  const handleUpdatedDonation = (updated: Donation) => {
    setDonations((prev) =>
      prev.map((d) => (d.id === updated.id ? updated : d))
    );
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6 sm:py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-extrabold text-stone-900 sm:text-3xl">
            Volunteer Pickup &amp; Delivery Queue
          </h1>
          <p className="text-sm text-stone-600">
            Claim pre-inspected pickups, select your destination hub, and share your live GPS trail so donors can follow the delivery.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadData()}
          className="inline-flex items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-4 py-2 text-xs font-semibold text-stone-800 hover:bg-stone-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh Queue
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { key: "ALL", label: "All Categories" },
              { key: "GREEN", label: "GREEN · Drop Points" },
              { key: "RED", label: "RED · Compost Only" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setSafetyFilter(tab.key)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                safetyFilter === tab.key
                  ? tab.key === "GREEN"
                    ? "bg-emerald-600 text-white"
                    : tab.key === "RED"
                    ? "bg-red-600 text-white"
                    : "bg-stone-900 text-white"
                  : "bg-stone-100 text-stone-700 hover:bg-stone-200"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { key: "ACTIVE", label: "Active" },
              { key: "PENDING_PICKUP", label: "Unclaimed" },
              { key: "COMPLETED", label: "Completed" },
              { key: "ALL", label: "All" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setStatusTab(tab.key)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                statusTab === tab.key
                  ? "bg-saffron-500 text-white"
                  : "bg-stone-100 text-stone-700 hover:bg-stone-200"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-60">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-stone-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search dish, code, area..."
            className="w-full rounded-lg border border-stone-300 py-1.5 pl-8 pr-3 text-xs text-stone-900 focus:border-saffron-500 focus:outline-none"
          />
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center gap-2 rounded-2xl border border-stone-200 bg-white py-16 text-sm text-stone-500">
          <Loader2 className="h-5 w-5 animate-spin text-saffron-500" />
          <span>Loading volunteer queue...</span>
        </div>
      ) : filteredDonations.length === 0 ? (
        <div className="rounded-2xl border border-stone-200 bg-white py-16 text-center text-sm text-stone-500">
          No donations match the current filters.
        </div>
      ) : (
        <div className="space-y-4">
          {filteredDonations.map((donation) => (
            <DonationCard
              key={donation.id}
              donation={donation}
              dropPoints={dropPoints}
              onUpdated={handleUpdatedDonation}
            />
          ))}
        </div>
      )}
    </div>
  );
}
