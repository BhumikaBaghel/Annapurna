export type PointType = "COMMUNITY_FRIDGE" | "COMPOST_HUB";

export type DishCategory =
  | "COOKED_MEAL"
  | "DRY_GOODS"
  | "BAKERY"
  | "RAW_PRODUCE"
  | "DAIRY"
  | "BEVERAGE";

export type QuantityUnit = "servings" | "kg" | "boxes" | "plates";

export type StorageCondition =
  | "REFRIGERATED"
  | "ROOM_TEMP"
  | "HOT_HELD"
  | "FROZEN";

export type SafetyStatus = "GREEN" | "RED";

export type DonationStatus =
  | "PENDING_PICKUP"
  | "ASSIGNED"
  | "PICKED_UP"
  | "DELIVERED"
  | "COMPOSTED";

export interface DropPoint {
  id: number;
  name: string;
  point_type: PointType;
  address: string;
  area: string;
  latitude: number;
  longitude: number;
  hours: string;
  capacity_servings: number;
  contact_phone: string;
  is_active: boolean;
  delivered_count?: number;
  pending_count?: number;
  delivered_servings?: number;
}

export interface TrailPoint {
  id: number;
  latitude: number;
  longitude: number;
  recorded_at: string;
}

export interface Donation {
  id: number;
  tracking_code: string;
  dish_name: string;
  quantity_value: number;
  quantity_unit: QuantityUnit;
  dish_category: DishCategory;
  age_hours: number;
  storage_condition: StorageCondition;
  image_url: string;

  donor_name: string | null;
  pickup_address: string;
  pickup_lat: number | null;
  pickup_lng: number | null;
  contact_phone: string;
  notes: string | null;

  safety_status: SafetyStatus;
  safety_score: number;
  classification_source: string;
  safety_reason: string;
  ai_observations: string;

  status: DonationStatus;
  assigned_volunteer: string | null;
  target_drop_point_id: number | null;
  target_drop_point: DropPoint | null;
  volunteer_lat: number | null;
  volunteer_lng: number | null;
  volunteer_updated_at: string | null;
  trail_points: TrailPoint[];

  created_at: string;
  updated_at: string;
}

export interface ImpactStats {
  total_donations: number;
  green_safe_donations: number;
  red_compost_donations: number;
  safe_servings_rescued: number;
  compost_items_diverted: number;
  active_drop_points: number;
  pending_pickups: number;
}
