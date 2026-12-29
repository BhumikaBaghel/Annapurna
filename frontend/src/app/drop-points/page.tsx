"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import DropPointCard from "@/components/DropPointCard";
import { fetchDropPoints } from "@/lib/api";
import { DropPoint, PointType } from "@/lib/types";

export default function DropPointsPage() {
  const [dropPoints, setDropPoints] = useState<DropPoint[]>([]);
  const [filter, setFilter] = useState<"ALL" | PointType>("ALL");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    setError(null);
    fetchDropPoints(filter === "ALL" ? undefined : filter)
      .then(setDropPoints)
      .catch((err) =>
        setError(
          err instanceof Error ? err.message : "Failed to load drop points."
        )
      )
      .finally(() => setLoading(false));
  }, [filter]);

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6 sm:py-10">
      <div className="space-y-2">
        <h1 className="text-2xl font-extrabold text-stone-900 sm:text-3xl">
          Community Drop Points &amp; Compost Hubs
        </h1>
        <p className="text-sm text-stone-600">
          People in need can collect safe, wholesome meals at{" "}
          <strong className="text-emerald-700">Community Drop Points</strong>.
          Spoilt food is strictly diverted to{" "}
          <strong className="text-amber-800">Compost Recovery Hubs</strong>.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {(
          [
            { key: "ALL", label: "All Locations" },
            {
              key: "COMMUNITY_FRIDGE",
              label: "Community Drop Points (Safe Food)",
            },
            { key: "COMPOST_HUB", label: "Compost Recovery Hubs" },
          ] as const
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setFilter(tab.key)}
            className={`rounded-xl px-4 py-2 text-xs font-semibold transition ${
              filter === tab.key
                ? "bg-stone-900 text-white shadow-sm"
                : "border border-stone-300 bg-white text-stone-700 hover:bg-stone-50"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center gap-2 rounded-2xl border border-stone-200 bg-white py-16 text-sm text-stone-500">
          <Loader2 className="h-5 w-5 animate-spin text-saffron-500" />
          <span>Loading community hubs...</span>
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {dropPoints.map((dp) => (
            <DropPointCard key={dp.id} dropPoint={dp} />
          ))}
        </div>
      )}
    </div>
  );
}
