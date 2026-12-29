"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Camera,
  CheckCircle2,
  Leaf,
  MapPin,
  Navigation,
  ShieldCheck,
  Sparkles,
  Truck,
  Utensils,
} from "lucide-react";
import { fetchImpactStats } from "@/lib/api";
import { ImpactStats } from "@/lib/types";

export default function HomePage() {
  const [stats, setStats] = useState<ImpactStats | null>(null);

  useEffect(() => {
    fetchImpactStats()
      .then(setStats)
      .catch(() => {
        // Backend may not be running yet; keep graceful placeholder
      });
  }, []);

  return (
    <div className="mx-auto max-w-6xl space-y-16 px-4 py-10 sm:px-6 sm:py-14">
      {/* Hero */}
      <section className="relative overflow-hidden rounded-3xl border border-stone-200 bg-gradient-to-br from-white via-[#fffaf2] to-saffron-50 p-8 shadow-sm sm:p-12">
        <div className="max-w-3xl space-y-6">
          <span className="inline-flex items-center gap-2 rounded-full border border-saffron-200 bg-white px-3.5 py-1 text-xs font-semibold text-saffron-700 shadow-sm">
            <Sparkles className="h-3.5 w-3.5" />
            Zero Sign-Up Needed for Donors · AI + Food-Safety Triage
          </span>

          <h1 className="text-3xl font-extrabold tracking-tight text-stone-900 sm:text-5xl">
            Share Surplus Food.{" "}
            <span className="text-saffron-600">Nourish Your Community.</span>
          </h1>

          <p className="text-base leading-relaxed text-stone-600 sm:text-lg">
            Upload a photo and quick details of your surplus dish—no account required.
            Annapurna verifies food safety before pickup, routing{" "}
            <strong className="text-emerald-700">Green (Safe to Eat)</strong> meals to
            Community Drop Points and{" "}
            <strong className="text-red-700">Red (Spoilt)</strong> food to Compost Hubs,
            with a live Google Maps delivery trail for every donation.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link
              href="/donate"
              className="inline-flex items-center gap-2 rounded-xl bg-saffron-500 px-6 py-3.5 text-sm font-bold text-white shadow-md transition hover:bg-saffron-600"
            >
              <span>Donate Surplus Food</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/track"
              className="inline-flex items-center gap-2 rounded-xl border border-stone-300 bg-white px-5 py-3.5 text-sm font-semibold text-stone-800 transition hover:bg-stone-50"
            >
              <Navigation className="h-4 w-4 text-saffron-600" />
              <span>Track Live Delivery</span>
            </Link>
            <Link
              href="/volunteer"
              className="inline-flex items-center gap-2 rounded-xl border border-stone-300 bg-white px-5 py-3.5 text-sm font-semibold text-stone-800 transition hover:bg-stone-50"
            >
              <Truck className="h-4 w-4 text-stone-600" />
              <span>Volunteer Pickup Queue</span>
            </Link>
          </div>
        </div>
      </section>

      {/* Live Impact Strip */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-stone-500">
              Safe Quantity Rescued
            </span>
            <Utensils className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-3xl font-extrabold text-stone-900">
            {stats ? stats.safe_servings_rescued : "—"}
          </p>
          <p className="mt-1 text-xs text-emerald-700 font-medium">
            {stats ? `${stats.green_safe_donations} GREEN donations` : "Cleared for Community Drop Points"}
          </p>
        </div>

        <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-stone-500">
              Diverted to Compost
            </span>
            <Leaf className="h-4 w-4 text-red-600" />
          </div>
          <p className="mt-2 text-3xl font-extrabold text-stone-900">
            {stats ? stats.compost_items_diverted : "—"}
          </p>
          <p className="mt-1 text-xs text-red-700 font-medium">
            RED items safely kept out of meals
          </p>
        </div>

        <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-stone-500">
              Active Drop Points &amp; Hubs
            </span>
            <MapPin className="h-4 w-4 text-saffron-600" />
          </div>
          <p className="mt-2 text-3xl font-extrabold text-stone-900">
            {stats ? stats.active_drop_points : "5"}
          </p>
          <p className="mt-1 text-xs text-stone-500">
            Community Fridges + Compost Centers
          </p>
        </div>

        <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-stone-500">
              Active Pickups
            </span>
            <Truck className="h-4 w-4 text-stone-700" />
          </div>
          <p className="mt-2 text-3xl font-extrabold text-stone-900">
            {stats ? stats.pending_pickups : "—"}
          </p>
          <p className="mt-1 text-xs text-stone-500">
            Awaiting or en route with volunteers
          </p>
        </div>
      </section>

      {/* How it works */}
      <section className="space-y-6">
        <div className="space-y-1">
          <h2 className="text-2xl font-bold text-stone-900">
            How Annapurna Works
          </h2>
          <p className="text-sm text-stone-600">
            Every donation is checked before pickup so volunteers know exactly where to take it.
          </p>
        </div>

        <div className="grid gap-6 md:grid-cols-3">
          <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm space-y-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-saffron-100 text-saffron-700">
              <Camera className="h-5 w-5" />
            </div>
            <h3 className="text-base font-bold text-stone-900">
              1. Share Dish Info &amp; Photo (No Login)
            </h3>
            <p className="text-sm text-stone-600">
              Enter dish name, quantity, how old it is, storage condition, upload a photo, and detect your current pickup location via Google Maps.
            </p>
          </div>

          <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm space-y-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <h3 className="text-base font-bold text-stone-900">
              2. Instant Green / Red Safety Triage
            </h3>
            <p className="text-sm text-stone-600">
              Holding-time rules + Gemini Vision classify your dish:{" "}
              <strong className="text-emerald-700">GREEN</strong> routes to the nearest Community Drop Point;{" "}
              <strong className="text-red-700">RED</strong> routes strictly to a Compost Hub.
            </p>
          </div>

          <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm space-y-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-stone-900 text-white">
              <CheckCircle2 className="h-5 w-5" />
            </div>
            <h3 className="text-base font-bold text-stone-900">
              3. Live Volunteer Trail to Drop Point
            </h3>
            <p className="text-sm text-stone-600">
              Use your instant tracking code (<code className="font-mono">ANP-XXXX</code>) to watch the volunteer&apos;s live GPS trail all the way to the destination drop point.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
