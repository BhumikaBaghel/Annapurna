"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  Copy,
  Loader2,
  MapPin,
  RotateCcw,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import DonorLocationPicker from "@/components/DonorLocationPicker";
import ImageUploadPreview from "@/components/ImageUploadPreview";
import SafetyBadge from "@/components/SafetyBadge";
import { createDonation, resolveImageUrl } from "@/lib/api";
import {
  DishCategory,
  Donation,
  QuantityUnit,
  StorageCondition,
} from "@/lib/types";

const DISH_CATEGORIES: { value: DishCategory; label: string }[] = [
  { value: "COOKED_MEAL", label: "Cooked Meal (Rice, Curry, Dal, Sabzi, Pasta)" },
  { value: "BAKERY", label: "Bakery & Bread (Roti, Buns, Loaves, Pastries)" },
  { value: "RAW_PRODUCE", label: "Raw Produce (Fruits & Vegetables)" },
  { value: "DAIRY", label: "Dairy & Sweets (Milk, Curd, Paneer)" },
  { value: "DRY_GOODS", label: "Dry / Packaged Goods (Grains, Biscuits)" },
  { value: "BEVERAGE", label: "Beverages / Juices" },
];

const QUANTITY_UNITS: { value: QuantityUnit; label: string }[] = [
  { value: "servings", label: "Servings" },
  { value: "plates", label: "Plates" },
  { value: "boxes", label: "Boxes / Containers" },
  { value: "kg", label: "Kilograms (kg)" },
];

const STORAGE_OPTIONS: { value: StorageCondition; label: string; hint: string }[] = [
  {
    value: "REFRIGERATED",
    label: "Refrigerated (≤ 5°C)",
    hint: "Stored in fridge / cold box",
  },
  {
    value: "HOT_HELD",
    label: "Hot-Held (≥ 60°C)",
    hint: "Kept hot in insulated vessel / chafing dish",
  },
  {
    value: "ROOM_TEMP",
    label: "Room Temperature",
    hint: "On counter / ambient temperature",
  },
  {
    value: "FROZEN",
    label: "Frozen (≤ -18°C)",
    hint: "Stored in freezer",
  },
];

export default function DonatePage() {
  const [dishName, setDishName] = useState("");
  const [dishCategory, setDishCategory] = useState<DishCategory>("COOKED_MEAL");
  const [quantityValue, setQuantityValue] = useState("10");
  const [quantityUnit, setQuantityUnit] = useState<QuantityUnit>("servings");
  const [ageHours, setAgeHours] = useState("2");
  const [storageCondition, setStorageCondition] =
    useState<StorageCondition>("REFRIGERATED");
  const [imageFile, setImageFile] = useState<File | null>(null);

  const [pickupAddress, setPickupAddress] = useState("");
  const [pickupLat, setPickupLat] = useState<number | null>(null);
  const [pickupLng, setPickupLng] = useState<number | null>(null);
  const [contactPhone, setContactPhone] = useState("");
  const [donorName, setDonorName] = useState("");
  const [notes, setNotes] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [result, setResult] = useState<Donation | null>(null);
  const [copied, setCopied] = useState(false);

  const resetForm = () => {
    setDishName("");
    setDishCategory("COOKED_MEAL");
    setQuantityValue("10");
    setQuantityUnit("servings");
    setAgeHours("2");
    setStorageCondition("REFRIGERATED");
    setImageFile(null);
    setNotes("");
    setSubmitError(null);
    setResult(null);
    setCopied(false);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    if (!imageFile) {
      setSubmitError("Please upload a photo of the food before submitting.");
      return;
    }
    if (!pickupAddress.trim()) {
      setSubmitError("Please enter or detect your pickup location.");
      return;
    }

    const formData = new FormData();
    formData.append("dish_name", dishName.trim());
    formData.append("dish_category", dishCategory);
    formData.append("quantity_value", quantityValue);
    formData.append("quantity_unit", quantityUnit);
    formData.append("age_hours", ageHours);
    formData.append("storage_condition", storageCondition);
    formData.append("pickup_address", pickupAddress.trim());
    formData.append("contact_phone", contactPhone.trim());
    if (donorName.trim()) formData.append("donor_name", donorName.trim());
    if (notes.trim()) formData.append("notes", notes.trim());
    if (pickupLat !== null) formData.append("pickup_lat", String(pickupLat));
    if (pickupLng !== null) formData.append("pickup_lng", String(pickupLng));
    formData.append("image", imageFile);

    setSubmitting(true);
    try {
      const created = await createDonation(formData);
      setResult(created);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : "We can't process this request at the moment"
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (result) {
    const isGreen = result.safety_status === "GREEN";
    return (
      <div className="mx-auto max-w-3xl space-y-6 px-4 py-10 sm:px-6">
        <div
          className={`overflow-hidden rounded-3xl border-2 bg-white shadow-md ${
            isGreen ? "border-emerald-300" : "border-red-300"
          }`}
        >
          <div
            className={`px-6 py-5 sm:px-8 ${
              isGreen ? "bg-emerald-50/90" : "bg-red-50/90"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <SafetyBadge
                status={result.safety_status}
                score={result.safety_score}
                size="lg"
              />
              <span className="rounded-full bg-white/90 px-3 py-1 text-xs font-semibold text-stone-700 shadow-sm">
                Pre-Pickup Triage Complete
              </span>
            </div>
            <h1 className="mt-4 text-2xl font-extrabold text-stone-900">
              {isGreen
                ? "Thank you! Your dish is cleared for Community Distribution."
                : "Dish flagged as unsafe to eat — routed to Compost Recovery."}
            </h1>
            <p className="mt-1.5 text-sm text-stone-700">
              {result.safety_reason}
            </p>
          </div>

          <div className="space-y-6 p-6 sm:p-8">
            {/* Tracking code banner */}
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-stone-200 bg-stone-50 p-4">
              <div>
                <span className="block text-xs font-semibold uppercase tracking-wider text-stone-500">
                  Your Delivery Tracking Code (Save This)
                </span>
                <span className="mt-0.5 block font-mono text-2xl font-extrabold tracking-wider text-stone-900">
                  {result.tracking_code}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(result.tracking_code);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 2000);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3.5 py-2 text-xs font-semibold text-stone-800 hover:bg-stone-100"
                >
                  {copied ? (
                    <Check className="h-4 w-4 text-emerald-600" />
                  ) : (
                    <Copy className="h-4 w-4" />
                  )}
                  {copied ? "Copied!" : "Copy Code"}
                </button>
                <Link
                  href={`/track?code=${result.tracking_code}`}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-saffron-500 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-saffron-600"
                >
                  <span>Track Live Delivery Trail</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </div>

            {/* Dish + AI Observations */}
            <div className="grid gap-5 sm:grid-cols-[180px_1fr]">
              <div className="overflow-hidden rounded-xl border border-stone-200 bg-stone-100">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={resolveImageUrl(result.image_url)}
                  alt={result.dish_name}
                  className="h-40 w-full object-cover"
                />
              </div>
              <div className="space-y-3 text-sm">
                <div>
                  <h2 className="text-lg font-bold text-stone-900">
                    {result.dish_name} ({result.quantity_value}{" "}
                    {result.quantity_unit})
                  </h2>
                  <p className="text-xs text-stone-500">
                    Age: {result.age_hours}h · Storage:{" "}
                    {result.storage_condition.replace("_", " ")}
                  </p>
                </div>

                <div className="rounded-xl border border-stone-200 bg-stone-50 p-3 text-xs text-stone-700">
                  <span className="flex items-center gap-1.5 font-bold text-stone-900">
                    <Sparkles className="h-3.5 w-3.5 text-saffron-600" />
                    Gemini Vision Inspection
                  </span>
                  <p className="mt-1 leading-relaxed">{result.ai_observations}</p>
                </div>
              </div>
            </div>

            {/* Destination Hub */}
            {result.target_drop_point && (
              <div className="rounded-2xl border border-stone-200 bg-white p-4">
                <span className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                  Matched Nearest{" "}
                  {isGreen ? "Community Drop Point" : "Compost Hub"}
                </span>
                <h3 className="mt-1 text-base font-bold text-stone-900">
                  {result.target_drop_point.name}
                </h3>
                <p className="mt-1 flex items-start gap-1.5 text-xs text-stone-600">
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-saffron-600" />
                  <span>{result.target_drop_point.address}</span>
                </p>
                <p className="mt-1 text-xs text-stone-500">
                  {result.target_drop_point.hours}
                </p>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-stone-200 pt-4">
              <button
                type="button"
                onClick={resetForm}
                className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 px-4 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Donate Another Dish
              </button>
              <Link
                href="/volunteer"
                className="text-xs font-semibold text-saffron-600 hover:underline"
              >
                Open Volunteer Pickup Queue →
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-10">
      <div className="mb-6 space-y-2">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-saffron-100 px-3 py-1 text-xs font-semibold text-saffron-700">
          <ShieldCheck className="h-3.5 w-3.5" />
          No Sign-Up Required · Pre-Pickup Food Safety Check
        </span>
        <h1 className="text-2xl font-extrabold text-stone-900 sm:text-3xl">
          Donate Surplus Food
        </h1>
        <p className="text-sm text-stone-600">
          Before a volunteer picks up your food, share the dish details and a photo so Annapurna can verify if it is{" "}
          <strong className="text-emerald-700">Green (Safe to Eat)</strong> or{" "}
          <strong className="text-red-700">Red (Compost)</strong>.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-6 rounded-3xl border border-stone-200 bg-white p-6 shadow-sm sm:p-8"
      >
        {submitError && (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-900"
          >
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
            <div>
              <p className="font-bold">{submitError}</p>
            </div>
          </div>
        )}

        {/* Section 1: Dish Details */}
        <div className="space-y-4">
          <h2 className="border-b border-stone-100 pb-2 text-base font-bold text-stone-900">
            1. Dish Information
          </h2>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-sm font-semibold text-stone-800">
                Name of the Dish <span className="text-red-600">*</span>
              </label>
              <input
                type="text"
                required
                minLength={2}
                value={dishName}
                onChange={(e) => setDishName(e.target.value)}
                placeholder="e.g., Vegetable Biryani, Chapati & Dal, Mixed Fruit Bowls"
                className="w-full rounded-lg border border-stone-300 px-3.5 py-2.5 text-sm text-stone-900 focus:border-saffron-500 focus:outline-none focus:ring-2 focus:ring-saffron-500/20"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-semibold text-stone-800">
                Dish Category <span className="text-red-600">*</span>
              </label>
              <select
                value={dishCategory}
                onChange={(e) => setDishCategory(e.target.value as DishCategory)}
                className="w-full rounded-lg border border-stone-300 bg-white px-3.5 py-2.5 text-sm text-stone-900 focus:border-saffron-500 focus:outline-none"
              >
                {DISH_CATEGORIES.map((cat) => (
                  <option key={cat.value} value={cat.value}>
                    {cat.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-sm font-semibold text-stone-800">
                  Quantity <span className="text-red-600">*</span>
                </label>
                <input
                  type="number"
                  required
                  min="0.5"
                  step="0.5"
                  value={quantityValue}
                  onChange={(e) => setQuantityValue(e.target.value)}
                  className="w-full rounded-lg border border-stone-300 px-3 py-2.5 text-sm text-stone-900 focus:border-saffron-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-semibold text-stone-800">
                  Unit
                </label>
                <select
                  value={quantityUnit}
                  onChange={(e) =>
                    setQuantityUnit(e.target.value as QuantityUnit)
                  }
                  className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2.5 text-sm text-stone-900 focus:border-saffron-500 focus:outline-none"
                >
                  {QUANTITY_UNITS.map((u) => (
                    <option key={u.value} value={u.value}>
                      {u.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-sm font-semibold text-stone-800">
                How Old Is the Dish? (Hours) <span className="text-red-600">*</span>
              </label>
              <input
                type="number"
                required
                min="0"
                max="8760"
                step="0.5"
                value={ageHours}
                onChange={(e) => setAgeHours(e.target.value)}
                placeholder="Hours since prepared"
                className="w-full rounded-lg border border-stone-300 px-3.5 py-2.5 text-sm text-stone-900 focus:border-saffron-500 focus:outline-none"
              />
              <p className="mt-1 text-xs text-stone-500">
                Time elapsed since the food was cooked or prepared.
              </p>
            </div>

            <div>
              <label className="mb-1 block text-sm font-semibold text-stone-800">
                Current Storage Condition <span className="text-red-600">*</span>
              </label>
              <select
                value={storageCondition}
                onChange={(e) =>
                  setStorageCondition(e.target.value as StorageCondition)
                }
                className="w-full rounded-lg border border-stone-300 bg-white px-3.5 py-2.5 text-sm text-stone-900 focus:border-saffron-500 focus:outline-none"
              >
                {STORAGE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <p className="mt-1 text-xs text-stone-500">
                {
                  STORAGE_OPTIONS.find((o) => o.value === storageCondition)
                    ?.hint
                }
              </p>
            </div>
          </div>

          <ImageUploadPreview file={imageFile} onFileChange={setImageFile} />
        </div>

        {/* Section 2: Pickup & Location */}
        <div className="space-y-4 pt-2">
          <h2 className="border-b border-stone-100 pb-2 text-base font-bold text-stone-900">
            2. Pickup Location &amp; Contact (No Account Needed)
          </h2>

          <DonorLocationPicker
            address={pickupAddress}
            latitude={pickupLat}
            longitude={pickupLng}
            onAddressChange={setPickupAddress}
            onCoordinatesChange={(lat, lng) => {
              setPickupLat(lat);
              setPickupLng(lng);
            }}
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-semibold text-stone-800">
                Contact Phone for Volunteer <span className="text-red-600">*</span>
              </label>
              <input
                type="tel"
                required
                minLength={6}
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                placeholder="+91 98765 43210"
                className="w-full rounded-lg border border-stone-300 px-3.5 py-2.5 text-sm text-stone-900 focus:border-saffron-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-semibold text-stone-800">
                Donor / Kitchen Name{" "}
                <span className="font-normal text-stone-400">(Optional)</span>
              </label>
              <input
                type="text"
                value={donorName}
                onChange={(e) => setDonorName(e.target.value)}
                placeholder="Anonymous Donor or Kitchen Name"
                className="w-full rounded-lg border border-stone-300 px-3.5 py-2.5 text-sm text-stone-900 focus:border-saffron-500 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-sm font-semibold text-stone-800">
                Pickup Notes / Packaging Info{" "}
                <span className="font-normal text-stone-400">(Optional)</span>
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g., Packed in disposable foil containers, ask security at Gate 2..."
                className="w-full rounded-lg border border-stone-300 px-3.5 py-2 text-sm text-stone-900 focus:border-saffron-500 focus:outline-none"
              />
            </div>
          </div>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-saffron-500 px-6 py-3.5 text-sm font-bold text-white shadow-md transition hover:bg-saffron-600 disabled:opacity-60"
        >
          {submitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Analyzing Food Safety with Gemini Vision...</span>
            </>
          ) : (
            <span>Check Food Safety &amp; Request Pickup</span>
          )}
        </button>
      </form>
    </div>
  );
}
