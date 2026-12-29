from sqlalchemy.orm import Session
from app.models import DropPoint, PointType

INITIAL_DROP_POINTS = [
    {
        "name": "Annapurna Community Fridge — Indiranagar",
        "point_type": PointType.COMMUNITY_FRIDGE.value,
        "address": "100 Feet Road, Near Metro Station, Indiranagar, Bengaluru 560038",
        "area": "Indiranagar",
        "latitude": 12.9784,
        "longitude": 77.6408,
        "hours": "Open Daily · 7:00 AM – 10:30 PM",
        "capacity_servings": 250,
        "contact_phone": "+91 80 4123 1001",
    },
    {
        "name": "Seva Sadan Community Kitchen & Drop Point",
        "point_type": PointType.COMMUNITY_FRIDGE.value,
        "address": "4th Block, Near Sony World Signal, Koramangala, Bengaluru 560034",
        "area": "Koramangala",
        "latitude": 12.9352,
        "longitude": 77.6245,
        "hours": "Open Daily · 6:30 AM – 11:00 PM",
        "capacity_servings": 300,
        "contact_phone": "+91 80 4123 1002",
    },
    {
        "name": "Janata Shelter Meal Distribution Hub",
        "point_type": PointType.COMMUNITY_FRIDGE.value,
        "address": "11th Main Road, 3rd Block, Jayanagar, Bengaluru 560011",
        "area": "Jayanagar",
        "latitude": 12.9299,
        "longitude": 77.5826,
        "hours": "Open 24 Hours",
        "capacity_servings": 400,
        "contact_phone": "+91 80 4123 1003",
    },
    {
        "name": "Swachh Bio-Compost Recovery Park — East",
        "point_type": PointType.COMPOST_HUB.value,
        "address": "Old Airport Road, Domlur Layout, Bengaluru 560071",
        "area": "Domlur",
        "latitude": 12.9610,
        "longitude": 77.6387,
        "hours": "Open Daily · 6:00 AM – 9:00 PM",
        "capacity_servings": 600,
        "contact_phone": "+91 80 4123 2001",
    },
    {
        "name": "GreenCycle Urban Composting Center — South",
        "point_type": PointType.COMPOST_HUB.value,
        "address": "27th Main Road, Sector 1, HSR Layout, Bengaluru 560102",
        "area": "HSR Layout",
        "latitude": 12.9121,
        "longitude": 77.6446,
        "hours": "Open Daily · 7:00 AM – 8:30 PM",
        "capacity_servings": 500,
        "contact_phone": "+91 80 4123 2002",
    },
]


def seed_drop_points(db: Session) -> None:
    existing_count = db.query(DropPoint).count()
    if existing_count > 0:
        return
    for item in INITIAL_DROP_POINTS:
        db.add(DropPoint(**item, is_active=True))
    db.commit()
