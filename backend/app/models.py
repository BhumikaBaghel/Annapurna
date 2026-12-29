from datetime import datetime, timezone
from enum import Enum
from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.database import Base


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class PointType(str, Enum):
    COMMUNITY_FRIDGE = "COMMUNITY_FRIDGE"
    COMPOST_HUB = "COMPOST_HUB"


class DishCategory(str, Enum):
    COOKED_MEAL = "COOKED_MEAL"
    DRY_GOODS = "DRY_GOODS"
    BAKERY = "BAKERY"
    RAW_PRODUCE = "RAW_PRODUCE"
    DAIRY = "DAIRY"
    BEVERAGE = "BEVERAGE"


class QuantityUnit(str, Enum):
    SERVINGS = "servings"
    KG = "kg"
    BOXES = "boxes"
    PLATES = "plates"


class StorageCondition(str, Enum):
    REFRIGERATED = "REFRIGERATED"
    ROOM_TEMP = "ROOM_TEMP"
    HOT_HELD = "HOT_HELD"
    FROZEN = "FROZEN"


class SafetyStatus(str, Enum):
    GREEN = "GREEN"
    RED = "RED"


class DonationStatus(str, Enum):
    PENDING_PICKUP = "PENDING_PICKUP"
    ASSIGNED = "ASSIGNED"
    PICKED_UP = "PICKED_UP"
    DELIVERED = "DELIVERED"
    COMPOSTED = "COMPOSTED"


class DropPoint(Base):
    __tablename__ = "drop_points"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String(140), nullable=False)
    point_type: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    address: Mapped[str] = mapped_column(String(280), nullable=False)
    area: Mapped[str] = mapped_column(String(100), nullable=False)
    latitude: Mapped[float] = mapped_column(Float, nullable=False)
    longitude: Mapped[float] = mapped_column(Float, nullable=False)
    hours: Mapped[str] = mapped_column(String(100), nullable=False)
    capacity_servings: Mapped[int] = mapped_column(Integer, nullable=False, default=150)
    contact_phone: Mapped[str] = mapped_column(String(40), nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)

    donations: Mapped[list["Donation"]] = relationship("Donation", back_populates="target_drop_point")


class Donation(Base):
    __tablename__ = "donations"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    tracking_code: Mapped[str] = mapped_column(String(20), unique=True, index=True, nullable=False)

    # Food details
    dish_name: Mapped[str] = mapped_column(String(160), nullable=False)
    quantity_value: Mapped[float] = mapped_column(Float, nullable=False)
    quantity_unit: Mapped[str] = mapped_column(String(24), nullable=False)
    dish_category: Mapped[str] = mapped_column(String(32), nullable=False)
    age_hours: Mapped[float] = mapped_column(Float, nullable=False)
    storage_condition: Mapped[str] = mapped_column(String(32), nullable=False)
    image_path: Mapped[str] = mapped_column(String(260), nullable=False)

    # Donor & pickup info (no account required)
    donor_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    pickup_address: Mapped[str] = mapped_column(String(320), nullable=False)
    pickup_lat: Mapped[float | None] = mapped_column(Float, nullable=True)
    pickup_lng: Mapped[float | None] = mapped_column(Float, nullable=True)
    contact_phone: Mapped[str] = mapped_column(String(40), nullable=False)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)

    # Safety classification
    safety_status: Mapped[str] = mapped_column(String(16), nullable=False, index=True)
    safety_score: Mapped[int] = mapped_column(Integer, nullable=False)
    classification_source: Mapped[str] = mapped_column(String(32), nullable=False, default="HYBRID_AI")
    safety_reason: Mapped[str] = mapped_column(Text, nullable=False)
    ai_observations: Mapped[str] = mapped_column(Text, nullable=False)

    # Lifecycle & volunteer delivery tracking
    status: Mapped[str] = mapped_column(
        String(24), nullable=False, default=DonationStatus.PENDING_PICKUP.value, index=True
    )
    assigned_volunteer: Mapped[str | None] = mapped_column(String(120), nullable=True)
    target_drop_point_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("drop_points.id"), nullable=True
    )
    volunteer_lat: Mapped[float | None] = mapped_column(Float, nullable=True)
    volunteer_lng: Mapped[float | None] = mapped_column(Float, nullable=True)
    volunteer_updated_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False
    )

    target_drop_point: Mapped[DropPoint | None] = relationship("DropPoint", back_populates="donations")
    trail_points: Mapped[list["DeliveryTrailPoint"]] = relationship(
        "DeliveryTrailPoint",
        back_populates="donation",
        cascade="all, delete-orphan",
        order_by="DeliveryTrailPoint.recorded_at.asc(), DeliveryTrailPoint.id.asc()",
    )


class DeliveryTrailPoint(Base):
    __tablename__ = "delivery_trail_points"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    donation_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("donations.id", ondelete="CASCADE"), nullable=False, index=True
    )
    latitude: Mapped[float] = mapped_column(Float, nullable=False)
    longitude: Mapped[float] = mapped_column(Float, nullable=False)
    recorded_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)

    donation: Mapped[Donation] = relationship("Donation", back_populates="trail_points")
