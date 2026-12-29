from datetime import datetime
from pydantic import BaseModel, ConfigDict, Field
from app.models import (
    DishCategory,
    DonationStatus,
    PointType,
    QuantityUnit,
    SafetyStatus,
    StorageCondition,
)


class DropPointBase(BaseModel):
    id: int
    name: str
    point_type: PointType
    address: str
    area: str
    latitude: float
    longitude: float
    hours: str
    capacity_servings: int
    contact_phone: str
    is_active: bool

    model_config = ConfigDict(from_attributes=True)


class DropPointRead(DropPointBase):
    delivered_count: int = 0
    pending_count: int = 0
    delivered_servings: float = 0.0


class TrailPointRead(BaseModel):
    id: int
    latitude: float
    longitude: float
    recorded_at: datetime

    model_config = ConfigDict(from_attributes=True)


class VolunteerLocationUpdate(BaseModel):
    latitude: float = Field(..., ge=-90.0, le=90.0)
    longitude: float = Field(..., ge=-180.0, le=180.0)


class DonationStatusUpdate(BaseModel):
    status: DonationStatus
    assigned_volunteer: str | None = Field(default=None, max_length=120)
    target_drop_point_id: int | None = None
    volunteer_lat: float | None = Field(default=None, ge=-90.0, le=90.0)
    volunteer_lng: float | None = Field(default=None, ge=-180.0, le=180.0)


class DonationRead(BaseModel):
    id: int
    tracking_code: str
    dish_name: str
    quantity_value: float
    quantity_unit: QuantityUnit
    dish_category: DishCategory
    age_hours: float
    storage_condition: StorageCondition
    image_url: str

    donor_name: str | None
    pickup_address: str
    pickup_lat: float | None
    pickup_lng: float | None
    contact_phone: str
    notes: str | None

    safety_status: SafetyStatus
    safety_score: int
    classification_source: str
    safety_reason: str
    ai_observations: str

    status: DonationStatus
    assigned_volunteer: str | None
    target_drop_point_id: int | None
    target_drop_point: DropPointBase | None = None
    volunteer_lat: float | None
    volunteer_lng: float | None
    volunteer_updated_at: datetime | None
    trail_points: list[TrailPointRead] = []

    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class ImpactStats(BaseModel):
    total_donations: int
    green_safe_donations: int
    red_compost_donations: int
    safe_servings_rescued: float
    compost_items_diverted: int
    active_drop_points: int
    pending_pickups: int
