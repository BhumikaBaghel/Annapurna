import {
  Donation,
  DonationStatus,
  DropPoint,
  ImpactStats,
  PointType,
  SafetyStatus,
} from "./types";

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") || "http://localhost:8000";

export function resolveImageUrl(imageUrl: string): string {
  if (!imageUrl) return "";
  if (imageUrl.startsWith("http://") || imageUrl.startsWith("https://")) {
    return imageUrl;
  }
  return `${API_BASE_URL}${imageUrl.startsWith("/") ? "" : "/"}${imageUrl}`;
}

async function parseErrorMessage(response: Response): Promise<string> {
  try {
    const payload = await response.json();
    if (typeof payload?.detail === "string") {
      return payload.detail;
    }
    if (Array.isArray(payload?.detail) && payload.detail.length > 0) {
      return payload.detail.map((e: { msg?: string }) => e.msg || "Invalid input").join("; ");
    }
  } catch {
    // ignore JSON parse failure
  }
  return `Request failed (${response.status})`;
}

export async function fetchImpactStats(): Promise<ImpactStats> {
  const res = await fetch(`${API_BASE_URL}/api/stats`, { cache: "no-store" });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res));
  }
  return res.json();
}

export async function createDonation(formData: FormData): Promise<Donation> {
  const res = await fetch(`${API_BASE_URL}/api/donations`, {
    method: "POST",
    body: formData,
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res));
  }
  return res.json();
}

export async function fetchDonations(params?: {
  safety_status?: SafetyStatus;
  status?: DonationStatus;
  q?: string;
}): Promise<Donation[]> {
  const search = new URLSearchParams();
  if (params?.safety_status) search.set("safety_status", params.safety_status);
  if (params?.status) search.set("status", params.status);
  if (params?.q) search.set("q", params.q);
  const qs = search.toString();

  const res = await fetch(`${API_BASE_URL}/api/donations${qs ? `?${qs}` : ""}`, {
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res));
  }
  return res.json();
}

export async function trackDonationByCode(trackingCode: string): Promise<Donation> {
  const clean = encodeURIComponent(trackingCode.trim().toUpperCase());
  const res = await fetch(`${API_BASE_URL}/api/donations/track/${clean}`, {
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res));
  }
  return res.json();
}

export async function updateDonationStatus(
  donationId: number,
  payload: {
    status: DonationStatus;
    assigned_volunteer?: string;
    target_drop_point_id?: number;
    volunteer_lat?: number;
    volunteer_lng?: number;
  }
): Promise<Donation> {
  const res = await fetch(`${API_BASE_URL}/api/donations/${donationId}/status`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res));
  }
  return res.json();
}

export async function recordVolunteerLocation(
  donationId: number,
  latitude: number,
  longitude: number
): Promise<Donation> {
  const res = await fetch(`${API_BASE_URL}/api/donations/${donationId}/location`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ latitude, longitude }),
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res));
  }
  return res.json();
}

export async function fetchDropPoints(pointType?: PointType): Promise<DropPoint[]> {
  const qs = pointType ? `?point_type=${pointType}` : "";
  const res = await fetch(`${API_BASE_URL}/api/drop-points${qs}`, {
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res));
  }
  return res.json();
}
