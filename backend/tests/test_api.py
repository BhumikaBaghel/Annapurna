from io import BytesIO
from pathlib import Path
from unittest.mock import patch
from fastapi.testclient import TestClient
from PIL import Image
import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.config import Settings
from app.database import Base, get_db
from app.main import app
from app.models import SafetyStatus
from app.seed import seed_drop_points
from app.services.safety_classifier import (
    ClassifierUnavailableError,
    SafetyClassificationResult,
    UNAVAILABLE_MESSAGE,
)


def make_test_jpeg_bytes() -> bytes:
    buf = BytesIO()
    img = Image.new("RGB", (240, 180), color=(220, 150, 70))
    img.save(buf, format="JPEG")
    return buf.getvalue()


@pytest.fixture()
def test_env(tmp_path: Path):
    db_file = tmp_path / "test_annapurna.db"
    upload_dir = tmp_path / "uploads"
    upload_dir.mkdir(parents=True, exist_ok=True)

    engine = create_engine(
        f"sqlite:///{db_file.as_posix()}",
        connect_args={"check_same_thread": False},
        future=True,
    )
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine, future=True)
    Base.metadata.create_all(bind=engine)

    with TestingSessionLocal() as db:
        seed_drop_points(db)

    def override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    test_settings = Settings(
        database_url=f"sqlite:///{db_file.as_posix()}",
        upload_dir=str(upload_dir),
        gemini_api_key="test-key",
    )

    app.dependency_overrides[get_db] = override_get_db
    with patch("app.routers.donations.get_settings", return_value=test_settings):
        with TestClient(app) as client:
            yield client, upload_dir

    app.dependency_overrides.clear()
    engine.dispose()


def test_gemini_failure_returns_503_and_cleans_upload(test_env) -> None:
    client, upload_dir = test_env

    with patch(
        "app.routers.donations.classify_donation",
        side_effect=ClassifierUnavailableError(UNAVAILABLE_MESSAGE),
    ):
        resp = client.post(
            "/api/donations",
            data={
                "dish_name": "Dal Tadka",
                "quantity_value": "15",
                "quantity_unit": "servings",
                "dish_category": "COOKED_MEAL",
                "age_hours": "1.5",
                "storage_condition": "REFRIGERATED",
                "pickup_address": "12 MG Road, Bengaluru",
                "pickup_lat": "12.9750",
                "pickup_lng": "77.6060",
                "contact_phone": "+91 9876543210",
            },
            files={"image": ("dal.jpg", make_test_jpeg_bytes(), "image/jpeg")},
        )

    assert resp.status_code == 503
    assert resp.json()["detail"] == "We can't process this request at the moment"
    assert list(upload_dir.iterdir()) == []
    assert client.get("/api/donations").json() == []


def test_rejects_non_image_upload(test_env) -> None:
    client, _ = test_env
    resp = client.post(
        "/api/donations",
        data={
            "dish_name": "Rice",
            "quantity_value": "10",
            "quantity_unit": "servings",
            "dish_category": "COOKED_MEAL",
            "age_hours": "1",
            "storage_condition": "HOT_HELD",
            "pickup_address": "Indiranagar, Bengaluru",
            "contact_phone": "+91 9876543210",
        },
        files={"image": ("notes.txt", b"not an image", "text/plain")},
    )
    assert resp.status_code == 400


def test_green_flow_nearest_drop_point_and_live_trail(test_env) -> None:
    client, _ = test_env

    with patch(
        "app.routers.donations.classify_donation",
        return_value=SafetyClassificationResult(
            safety_status=SafetyStatus.GREEN,
            safety_score=91,
            classification_source="HYBRID_AI",
            safety_reason="SAFE TO EAT (GREEN): Fresh meal.",
            ai_observations="Fresh golden pulao in clean vessel.",
        ),
    ):
        create_resp = client.post(
            "/api/donations",
            data={
                "dish_name": "Vegetable Pulao",
                "quantity_value": "25",
                "quantity_unit": "servings",
                "dish_category": "COOKED_MEAL",
                "age_hours": "1.0",
                "storage_condition": "HOT_HELD",
                "donor_name": "Asha Kitchen",
                "pickup_address": "Near Indiranagar Metro, Bengaluru",
                "pickup_lat": "12.9780",
                "pickup_lng": "77.6400",
                "contact_phone": "+91 9988776655",
            },
            files={"image": ("pulao.jpg", make_test_jpeg_bytes(), "image/jpeg")},
        )

    assert create_resp.status_code == 201
    created = create_resp.json()
    assert created["safety_status"] == "GREEN"
    assert created["tracking_code"].startswith("ANP-")
    assert created["target_drop_point"]["point_type"] == "COMMUNITY_FRIDGE"
    assert "Indiranagar" in created["target_drop_point"]["name"]

    donation_id = created["id"]
    tracking_code = created["tracking_code"]

    # Cannot push live location before volunteer claims
    early_loc = client.post(
        f"/api/donations/{donation_id}/location",
        json={"latitude": 12.9775, "longitude": 77.6395},
    )
    assert early_loc.status_code == 400

    # Claim pickup
    claim_resp = client.patch(
        f"/api/donations/{donation_id}/status",
        json={"status": "ASSIGNED", "assigned_volunteer": "Rohan Kumar"},
    )
    assert claim_resp.status_code == 200
    assert claim_resp.json()["status"] == "ASSIGNED"

    # Push 2 breadcrumb trail points
    loc1 = client.post(
        f"/api/donations/{donation_id}/location",
        json={"latitude": 12.9780, "longitude": 77.6401},
    )
    assert loc1.status_code == 200
    loc2 = client.post(
        f"/api/donations/{donation_id}/location",
        json={"latitude": 12.9782, "longitude": 77.6405},
    )
    assert loc2.status_code == 200

    # Donor tracks live trail
    tracked = client.get(f"/api/donations/track/{tracking_code}").json()
    assert len(tracked["trail_points"]) == 2
    assert tracked["volunteer_lat"] == 12.9782
    assert tracked["assigned_volunteer"] == "Rohan Kumar"

    # Pick up & deliver
    pickup_resp = client.patch(
        f"/api/donations/{donation_id}/status",
        json={"status": "PICKED_UP"},
    )
    assert pickup_resp.status_code == 200

    deliver_resp = client.patch(
        f"/api/donations/{donation_id}/status",
        json={"status": "DELIVERED"},
    )
    assert deliver_resp.status_code == 200
    assert deliver_resp.json()["status"] == "DELIVERED"


def test_red_donation_blocked_from_community_fridge_and_delivery(test_env) -> None:
    client, _ = test_env

    with patch(
        "app.routers.donations.classify_donation",
        return_value=SafetyClassificationResult(
            safety_status=SafetyStatus.RED,
            safety_score=15,
            classification_source="HYBRID_AI",
            safety_reason="COMPOST ONLY (RED): Spoilt curry.",
            ai_observations="Visible surface spoilage.",
        ),
    ):
        create_resp = client.post(
            "/api/donations",
            data={
                "dish_name": "Old Curry",
                "quantity_value": "8",
                "quantity_unit": "kg",
                "dish_category": "COOKED_MEAL",
                "age_hours": "14",
                "storage_condition": "ROOM_TEMP",
                "pickup_address": "Domlur, Bengaluru",
                "pickup_lat": "12.9605",
                "pickup_lng": "77.6380",
                "contact_phone": "+91 9123456780",
            },
            files={"image": ("curry.jpg", make_test_jpeg_bytes(), "image/jpeg")},
        )

    assert create_resp.status_code == 201
    red_donation = create_resp.json()
    assert red_donation["safety_status"] == "RED"
    assert red_donation["target_drop_point"]["point_type"] == "COMPOST_HUB"
    donation_id = red_donation["id"]

    # Find a COMMUNITY_FRIDGE drop point id
    fridges = client.get("/api/drop-points?point_type=COMMUNITY_FRIDGE").json()
    fridge_id = fridges[0]["id"]

    # Attempt to assign RED food to a COMMUNITY_FRIDGE -> 400
    bad_assign = client.patch(
        f"/api/donations/{donation_id}/status",
        json={
            "status": "ASSIGNED",
            "assigned_volunteer": "Meera",
            "target_drop_point_id": fridge_id,
        },
    )
    assert bad_assign.status_code == 400

    # Valid assign + pickup
    client.patch(
        f"/api/donations/{donation_id}/status",
        json={"status": "ASSIGNED", "assigned_volunteer": "Meera"},
    )
    client.patch(
        f"/api/donations/{donation_id}/status",
        json={"status": "PICKED_UP"},
    )

    # Attempt to mark RED food as DELIVERED -> 400
    bad_deliver = client.patch(
        f"/api/donations/{donation_id}/status",
        json={"status": "DELIVERED"},
    )
    assert bad_deliver.status_code == 400

    # Valid COMPOSTED transition -> 200
    compost_resp = client.patch(
        f"/api/donations/{donation_id}/status",
        json={"status": "COMPOSTED"},
    )
    assert compost_resp.status_code == 200
    assert compost_resp.json()["status"] == "COMPOSTED"
