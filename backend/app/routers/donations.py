import math
import random
import string
from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from sqlalchemy import or_
from sqlalchemy.orm import Session, joinedload
from app.config import get_settings
from app.database import get_db
from app.models import (
    DeliveryTrailPoint,
    DishCategory,
    Donation,
    DonationStatus,
    DropPoint,
    PointType,
    QuantityUnit,
    SafetyStatus,
    StorageCondition,
    utc_now,
)
from app.schemas import DonationRead, DonationStatusUpdate, VolunteerLocationUpdate
from app.services.safety_classifier import ClassifierUnavailableError, classify_donation
from app.services.storage import delete_food_image, save_food_image

router = APIRouter(prefix="/api/donations", tags=["donations"])


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    radius_km = 6371.0
    d_lat = math.radians(lat2 - lat1)
    d_lng = math.radians(lng2 - lng1)
    a = (
        math.sin(d_lat / 2) ** 2
        + math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(d_lng / 2) ** 2
    )
    return 2 * radius_km * math.asin(math.sqrt(a))


def generate_unique_tracking_code(db: Session) -> str:
    alphabet = string.digits + "ABCDEFGHJKLMNPQRSTUVWXYZ"
    for _ in range(25):
        suffix = "".join(random.choices(alphabet, k=4))
        code = f"ANP-{suffix}"
        exists = db.query(Donation.id).filter(Donation.tracking_code == code).first()
        if not exists:
            return code
    raise RuntimeError("Unable to generate unique tracking code")


def select_best_drop_point(
    db: Session,
    safety_status: SafetyStatus,
    pickup_lat: float | None,
    pickup_lng: float | None,
) -> DropPoint | None:
    required_type = (
        PointType.COMMUNITY_FRIDGE.value
        if safety_status == SafetyStatus.GREEN
        else PointType.COMPOST_HUB.value
    )
    candidates = (
        db.query(DropPoint)
        .filter(DropPoint.is_active.is_(True), DropPoint.point_type == required_type)
        .order_by(DropPoint.id.asc())
        .all()
    )
    if not candidates:
        return None
    if pickup_lat is None or pickup_lng is None:
        return candidates[0]
    return min(
        candidates,
        key=lambda dp: haversine_km(pickup_lat, pickup_lng, dp.latitude, dp.longitude),
    )


def serialize_donation(donation: Donation) -> DonationRead:
    return DonationRead(
        id=donation.id,
        tracking_code=donation.tracking_code,
        dish_name=donation.dish_name,
        quantity_value=donation.quantity_value,
        quantity_unit=QuantityUnit(donation.quantity_unit),
        dish_category=DishCategory(donation.dish_category),
        age_hours=donation.age_hours,
        storage_condition=StorageCondition(donation.storage_condition),
        image_url=f"/uploads/{donation.image_path}",
        donor_name=donation.donor_name,
        pickup_address=donation.pickup_address,
        pickup_lat=donation.pickup_lat,
        pickup_lng=donation.pickup_lng,
        contact_phone=donation.contact_phone,
        notes=donation.notes,
        safety_status=SafetyStatus(donation.safety_status),
        safety_score=donation.safety_score,
        classification_source=donation.classification_source,
        safety_reason=donation.safety_reason,
        ai_observations=donation.ai_observations,
        status=DonationStatus(donation.status),
        assigned_volunteer=donation.assigned_volunteer,
        target_drop_point_id=donation.target_drop_point_id,
        target_drop_point=donation.target_drop_point,
        volunteer_lat=donation.volunteer_lat,
        volunteer_lng=donation.volunteer_lng,
        volunteer_updated_at=donation.volunteer_updated_at,
        trail_points=list(donation.trail_points),
        created_at=donation.created_at,
        updated_at=donation.updated_at,
    )


@router.post("", response_model=DonationRead, status_code=status.HTTP_201_CREATED)
async def create_donation(
    dish_name: str = Form(..., min_length=2, max_length=160),
    quantity_value: float = Form(..., gt=0),
    quantity_unit: QuantityUnit = Form(...),
    dish_category: DishCategory = Form(...),
    age_hours: float = Form(..., ge=0, le=8760),
    storage_condition: StorageCondition = Form(...),
    pickup_address: str = Form(..., min_length=4, max_length=320),
    contact_phone: str = Form(..., min_length=6, max_length=40),
    donor_name: str | None = Form(default=None, max_length=120),
    notes: str | None = Form(default=None, max_length=1000),
    pickup_lat: float | None = Form(default=None, ge=-90.0, le=90.0),
    pickup_lng: float | None = Form(default=None, ge=-180.0, le=180.0),
    image: UploadFile = File(...),
    db: Session = Depends(get_db),
) -> DonationRead:
    settings = get_settings()
    saved_path, stored_filename = await save_food_image(
        upload=image,
        upload_dir=settings.upload_dir,
        max_bytes=settings.max_upload_bytes,
    )

    try:
        classification = classify_donation(
            image_path=saved_path,
            dish_name=dish_name.strip(),
            dish_category=dish_category,
            age_hours=age_hours,
            storage_condition=storage_condition,
        )
    except ClassifierUnavailableError as exc:
        delete_food_image(saved_path)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc

    best_drop_point = select_best_drop_point(
        db=db,
        safety_status=classification.safety_status,
        pickup_lat=pickup_lat,
        pickup_lng=pickup_lng,
    )
    tracking_code = generate_unique_tracking_code(db)

    donation = Donation(
        tracking_code=tracking_code,
        dish_name=dish_name.strip(),
        quantity_value=quantity_value,
        quantity_unit=quantity_unit.value,
        dish_category=dish_category.value,
        age_hours=age_hours,
        storage_condition=storage_condition.value,
        image_path=stored_filename,
        donor_name=donor_name.strip() if donor_name and donor_name.strip() else None,
        pickup_address=pickup_address.strip(),
        pickup_lat=pickup_lat,
        pickup_lng=pickup_lng,
        contact_phone=contact_phone.strip(),
        notes=notes.strip() if notes and notes.strip() else None,
        safety_status=classification.safety_status.value,
        safety_score=classification.safety_score,
        classification_source=classification.classification_source,
        safety_reason=classification.safety_reason,
        ai_observations=classification.ai_observations,
        status=DonationStatus.PENDING_PICKUP.value,
        target_drop_point_id=best_drop_point.id if best_drop_point else None,
    )
    db.add(donation)
    db.commit()

    refreshed = (
        db.query(Donation)
        .options(joinedload(Donation.target_drop_point), joinedload(Donation.trail_points))
        .filter(Donation.id == donation.id)
        .one()
    )
    return serialize_donation(refreshed)


@router.get("", response_model=list[DonationRead])
def list_donations(
    safety_status: SafetyStatus | None = Query(default=None),
    donation_status: DonationStatus | None = Query(default=None, alias="status"),
    q: str | None = Query(default=None, max_length=120),
    db: Session = Depends(get_db),
) -> list[DonationRead]:
    query = db.query(Donation).options(
        joinedload(Donation.target_drop_point),
        joinedload(Donation.trail_points),
    )

    if safety_status is not None:
        query = query.filter(Donation.safety_status == safety_status.value)
    if donation_status is not None:
        query = query.filter(Donation.status == donation_status.value)
    if q and q.strip():
        term = f"%{q.strip()}%"
        query = query.filter(
            or_(
                Donation.dish_name.ilike(term),
                Donation.tracking_code.ilike(term),
                Donation.pickup_address.ilike(term),
            )
        )

    donations = query.order_by(Donation.created_at.desc(), Donation.id.desc()).all()
    return [serialize_donation(item) for item in donations]


@router.get("/track/{tracking_code}", response_model=DonationRead)
def track_donation(tracking_code: str, db: Session = Depends(get_db)) -> DonationRead:
    normalized = tracking_code.strip().upper()
    donation = (
        db.query(Donation)
        .options(joinedload(Donation.target_drop_point), joinedload(Donation.trail_points))
        .filter(Donation.tracking_code == normalized)
        .first()
    )
    if donation is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"No donation found with tracking code '{normalized}'.",
        )
    return serialize_donation(donation)


VALID_TRANSITIONS: dict[DonationStatus, set[DonationStatus]] = {
    DonationStatus.PENDING_PICKUP: {DonationStatus.ASSIGNED},
    DonationStatus.ASSIGNED: {DonationStatus.ASSIGNED, DonationStatus.PICKED_UP},
    DonationStatus.PICKED_UP: {
        DonationStatus.PICKED_UP,
        DonationStatus.DELIVERED,
        DonationStatus.COMPOSTED,
    },
    DonationStatus.DELIVERED: set(),
    DonationStatus.COMPOSTED: set(),
}


@router.patch("/{donation_id}/status", response_model=DonationRead)
def update_donation_status(
    donation_id: int,
    payload: DonationStatusUpdate,
    db: Session = Depends(get_db),
) -> DonationRead:
    donation = (
        db.query(Donation)
        .options(joinedload(Donation.target_drop_point), joinedload(Donation.trail_points))
        .filter(Donation.id == donation_id)
        .first()
    )
    if donation is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Donation not found.")

    current_status = DonationStatus(donation.status)
    next_status = payload.status
    safety = SafetyStatus(donation.safety_status)

    if next_status not in VALID_TRANSITIONS[current_status]:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid status transition from {current_status.value} to {next_status.value}.",
        )

    # Enforce strict food-safety separation: RED can never be DELIVERED; GREEN goes to DELIVERED
    if safety == SafetyStatus.RED and next_status == DonationStatus.DELIVERED:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="RED (spoilt) donations cannot be delivered to a Community Drop Point; they must be marked COMPOSTED.",
        )
    if safety == SafetyStatus.GREEN and next_status == DonationStatus.COMPOSTED:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="GREEN (safe) donations are routed for community distribution (DELIVERED), not compost.",
        )

    if payload.target_drop_point_id is not None:
        drop_point = db.query(DropPoint).filter(DropPoint.id == payload.target_drop_point_id).first()
        if drop_point is None or not drop_point.is_active:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Selected drop point does not exist or is inactive.",
            )
        if safety == SafetyStatus.RED and drop_point.point_type != PointType.COMPOST_HUB.value:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="RED donations can only be routed to a Compost Hub.",
            )
        if safety == SafetyStatus.GREEN and drop_point.point_type != PointType.COMMUNITY_FRIDGE.value:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="GREEN donations must be routed to a Community Drop Point.",
            )
        donation.target_drop_point_id = drop_point.id

    if payload.assigned_volunteer and payload.assigned_volunteer.strip():
        donation.assigned_volunteer = payload.assigned_volunteer.strip()

    if next_status == DonationStatus.ASSIGNED and not donation.assigned_volunteer:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Volunteer name is required when claiming a pickup.",
        )

    donation.status = next_status.value
    now = utc_now()
    donation.updated_at = now

    if payload.volunteer_lat is not None and payload.volunteer_lng is not None:
        donation.volunteer_lat = payload.volunteer_lat
        donation.volunteer_lng = payload.volunteer_lng
        donation.volunteer_updated_at = now
        db.add(
            DeliveryTrailPoint(
                donation_id=donation.id,
                latitude=payload.volunteer_lat,
                longitude=payload.volunteer_lng,
                recorded_at=now,
            )
        )

    db.commit()
    refreshed = (
        db.query(Donation)
        .options(joinedload(Donation.target_drop_point), joinedload(Donation.trail_points))
        .filter(Donation.id == donation.id)
        .one()
    )
    return serialize_donation(refreshed)


@router.post("/{donation_id}/location", response_model=DonationRead)
def record_volunteer_location(
    donation_id: int,
    payload: VolunteerLocationUpdate,
    db: Session = Depends(get_db),
) -> DonationRead:
    donation = (
        db.query(Donation)
        .options(joinedload(Donation.target_drop_point), joinedload(Donation.trail_points))
        .filter(Donation.id == donation_id)
        .first()
    )
    if donation is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Donation not found.")

    if donation.status not in (DonationStatus.ASSIGNED.value, DonationStatus.PICKED_UP.value):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Live volunteer location can only be updated while the donation is ASSIGNED or PICKED_UP.",
        )

    now = utc_now()
    donation.volunteer_lat = payload.latitude
    donation.volunteer_lng = payload.longitude
    donation.volunteer_updated_at = now
    donation.updated_at = now

    db.add(
        DeliveryTrailPoint(
            donation_id=donation.id,
            latitude=payload.latitude,
            longitude=payload.longitude,
            recorded_at=now,
        )
    )
    db.commit()

    refreshed = (
        db.query(Donation)
        .options(joinedload(Donation.target_drop_point), joinedload(Donation.trail_points))
        .filter(Donation.id == donation.id)
        .one()
    )
    return serialize_donation(refreshed)
