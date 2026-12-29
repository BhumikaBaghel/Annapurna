from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import Donation, DonationStatus, DropPoint, PointType, SafetyStatus
from app.schemas import DropPointRead, ImpactStats

router = APIRouter(prefix="/api", tags=["drop-points"])


@router.get("/drop-points", response_model=list[DropPointRead])
def list_drop_points(
    point_type: PointType | None = Query(default=None),
    db: Session = Depends(get_db),
) -> list[DropPointRead]:
    query = db.query(DropPoint).filter(DropPoint.is_active.is_(True))
    if point_type is not None:
        query = query.filter(DropPoint.point_type == point_type.value)

    points = query.order_by(DropPoint.point_type.asc(), DropPoint.id.asc()).all()
    all_donations = db.query(Donation).all()

    results: list[DropPointRead] = []
    for dp in points:
        linked = [d for d in all_donations if d.target_drop_point_id == dp.id]
        completed = [
            d
            for d in linked
            if d.status in (DonationStatus.DELIVERED.value, DonationStatus.COMPOSTED.value)
        ]
        pending = [
            d
            for d in linked
            if d.status
            in (
                DonationStatus.PENDING_PICKUP.value,
                DonationStatus.ASSIGNED.value,
                DonationStatus.PICKED_UP.value,
            )
        ]
        servings_sum = round(sum(d.quantity_value for d in completed), 1)
        results.append(
            DropPointRead(
                id=dp.id,
                name=dp.name,
                point_type=PointType(dp.point_type),
                address=dp.address,
                area=dp.area,
                latitude=dp.latitude,
                longitude=dp.longitude,
                hours=dp.hours,
                capacity_servings=dp.capacity_servings,
                contact_phone=dp.contact_phone,
                is_active=dp.is_active,
                delivered_count=len(completed),
                pending_count=len(pending),
                delivered_servings=servings_sum,
            )
        )
    return results


@router.get("/stats", response_model=ImpactStats)
def get_impact_stats(db: Session = Depends(get_db)) -> ImpactStats:
    donations = db.query(Donation).all()
    active_points = db.query(DropPoint).filter(DropPoint.is_active.is_(True)).count()

    green = [d for d in donations if d.safety_status == SafetyStatus.GREEN.value]
    red = [d for d in donations if d.safety_status == SafetyStatus.RED.value]
    pending = [
        d
        for d in donations
        if d.status
        in (
            DonationStatus.PENDING_PICKUP.value,
            DonationStatus.ASSIGNED.value,
            DonationStatus.PICKED_UP.value,
        )
    ]

    return ImpactStats(
        total_donations=len(donations),
        green_safe_donations=len(green),
        red_compost_donations=len(red),
        safe_servings_rescued=round(sum(d.quantity_value for d in green), 1),
        compost_items_diverted=len(red),
        active_drop_points=active_points,
        pending_pickups=len(pending),
    )
