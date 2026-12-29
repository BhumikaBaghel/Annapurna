import { Clock, ExternalLink, Leaf, MapPin, Phone, Utensils } from "lucide-react";
import { DropPoint } from "@/lib/types";

interface DropPointCardProps {
  dropPoint: DropPoint;
}

export default function DropPointCard({ dropPoint }: DropPointCardProps) {
  const isFridge = dropPoint.point_type === "COMMUNITY_FRIDGE";
  const mapsHref = `https://www.google.com/maps/search/?api=1&query=${dropPoint.latitude},${dropPoint.longitude}`;

  return (
    <div className="flex flex-col justify-between rounded-2xl border border-stone-200 bg-white p-5 shadow-sm transition hover:shadow-md">
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-3">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold border ${
              isFridge
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-amber-200 bg-amber-50 text-amber-900"
            }`}
          >
            {isFridge ? (
              <Utensils className="h-3.5 w-3.5 text-emerald-600" />
            ) : (
              <Leaf className="h-3.5 w-3.5 text-amber-600" />
            )}
            {isFridge ? "Community Drop Point" : "Compost Recovery Hub"}
          </span>
          <span className="rounded-md bg-stone-100 px-2.5 py-1 text-xs font-medium text-stone-600">
            {dropPoint.area}
          </span>
        </div>

        <h3 className="text-lg font-bold text-stone-900">{dropPoint.name}</h3>

        <div className="space-y-1.5 text-sm text-stone-600">
          <p className="flex items-start gap-2">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-stone-400" />
            <span>{dropPoint.address}</span>
          </p>
          <p className="flex items-center gap-2">
            <Clock className="h-4 w-4 shrink-0 text-stone-400" />
            <span>{dropPoint.hours}</span>
          </p>
          <p className="flex items-center gap-2">
            <Phone className="h-4 w-4 shrink-0 text-stone-400" />
            <span>{dropPoint.contact_phone}</span>
          </p>
        </div>
      </div>

      <div className="mt-5 space-y-3 border-t border-stone-100 pt-4">
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-lg bg-stone-50 p-2">
            <span className="block text-base font-bold text-stone-900">
              {dropPoint.delivered_count ?? 0}
            </span>
            <span className="block text-[11px] text-stone-500">
              {isFridge ? "Deliveries" : "Composted"}
            </span>
          </div>
          <div className="rounded-lg bg-stone-50 p-2">
            <span className="block text-base font-bold text-stone-900">
              {dropPoint.pending_count ?? 0}
            </span>
            <span className="block text-[11px] text-stone-500">En Route</span>
          </div>
          <div className="rounded-lg bg-stone-50 p-2">
            <span className="block text-base font-bold text-stone-900">
              {dropPoint.capacity_servings}
            </span>
            <span className="block text-[11px] text-stone-500">Max Cap.</span>
          </div>
        </div>

        <a
          href={mapsHref}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-stone-200 bg-stone-50 px-3 py-2 text-xs font-semibold text-stone-700 transition hover:bg-stone-100"
        >
          <span>Open in Google Maps</span>
          <ExternalLink className="h-3.5 w-3.5" />
        </a>
      </div>
    </div>
  );
}
