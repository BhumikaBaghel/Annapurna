import { CheckCircle2, OctagonAlert } from "lucide-react";
import { SafetyStatus } from "@/lib/types";

interface SafetyBadgeProps {
  status: SafetyStatus;
  score?: number;
  size?: "sm" | "md" | "lg";
}

export default function SafetyBadge({
  status,
  score,
  size = "md",
}: SafetyBadgeProps) {
  const isGreen = status === "GREEN";

  const sizeClasses = {
    sm: "px-2.5 py-1 text-xs gap-1.5",
    md: "px-3 py-1.5 text-xs sm:text-sm gap-2",
    lg: "px-4 py-2 text-sm sm:text-base gap-2.5",
  }[size];

  return (
    <span
      className={`inline-flex items-center rounded-full font-semibold border ${sizeClasses} ${
        isGreen
          ? "bg-emerald-50 text-emerald-800 border-emerald-300"
          : "bg-red-50 text-red-800 border-red-300"
      }`}
    >
      {isGreen ? (
        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
      ) : (
        <OctagonAlert className="h-4 w-4 shrink-0 text-red-600" />
      )}
      <span>
        {isGreen ? "GREEN · Safe to Eat" : "RED · Compost Only"}
      </span>
      {typeof score === "number" && (
        <span
          className={`ml-0.5 rounded-full px-2 py-0.5 text-[11px] font-bold ${
            isGreen
              ? "bg-emerald-200/70 text-emerald-900"
              : "bg-red-200/70 text-red-900"
          }`}
        >
          {score}/100
        </span>
      )}
    </span>
  );
}
