from pathlib import Path
from unittest.mock import patch
import pytest
from app.models import DishCategory, SafetyStatus, StorageCondition
from app.services.safety_classifier import (
    ClassifierUnavailableError,
    UNAVAILABLE_MESSAGE,
    VisionSchema,
    classify_donation,
    evaluate_food_rules,
    inspect_food_image_with_gemini,
)


def test_rule_thresholds_cooked_meal() -> None:
    fresh = evaluate_food_rules(DishCategory.COOKED_MEAL, 2.0, StorageCondition.ROOM_TEMP)
    assert fresh.status == SafetyStatus.GREEN

    spoiled = evaluate_food_rules(DishCategory.COOKED_MEAL, 6.0, StorageCondition.ROOM_TEMP)
    assert spoiled.status == SafetyStatus.RED
    assert "Exceeds safe holding time" in spoiled.reason

    chilled = evaluate_food_rules(DishCategory.COOKED_MEAL, 24.0, StorageCondition.REFRIGERATED)
    assert chilled.status == SafetyStatus.GREEN


def test_rule_thresholds_dairy_and_unsupported_hot_produce() -> None:
    dairy_ok = evaluate_food_rules(DishCategory.DAIRY, 1.5, StorageCondition.ROOM_TEMP)
    assert dairy_ok.status == SafetyStatus.GREEN

    dairy_old = evaluate_food_rules(DishCategory.DAIRY, 3.0, StorageCondition.ROOM_TEMP)
    assert dairy_old.status == SafetyStatus.RED

    hot_produce = evaluate_food_rules(DishCategory.RAW_PRODUCE, 1.0, StorageCondition.HOT_HELD)
    assert hot_produce.status == SafetyStatus.RED
    assert "Unsafe storage method" in hot_produce.reason


def test_missing_gemini_key_raises_unavailable(tmp_path: Path) -> None:
    dummy_img = tmp_path / "meal.jpg"
    dummy_img.write_bytes(b"fake-bytes")

    with pytest.raises(ClassifierUnavailableError) as exc_info:
        inspect_food_image_with_gemini(
            image_path=dummy_img,
            dish_name="Veg Pulao",
            dish_category=DishCategory.COOKED_MEAL,
            age_hours=1.0,
            storage_condition=StorageCondition.REFRIGERATED,
            api_key="",
        )
    assert str(exc_info.value) == UNAVAILABLE_MESSAGE


def test_hybrid_merge_fail_safe(tmp_path: Path) -> None:
    dummy_img = tmp_path / "meal.jpg"
    dummy_img.write_bytes(b"fake-bytes")

    # Case 1: Both GREEN -> GREEN
    with patch(
        "app.services.safety_classifier.inspect_food_image_with_gemini",
        return_value=VisionSchema(
            visual_status=SafetyStatus.GREEN,
            confidence=92,
            observations="Freshly cooked rice and vegetables in clean steel container.",
            risk_factors=[],
        ),
    ):
        res_green = classify_donation(
            image_path=dummy_img,
            dish_name="Veg Pulao",
            dish_category=DishCategory.COOKED_MEAL,
            age_hours=1.5,
            storage_condition=StorageCondition.REFRIGERATED,
        )
        assert res_green.safety_status == SafetyStatus.GREEN
        assert res_green.classification_source == "HYBRID_AI"

    # Case 2: Rules GREEN, AI RED -> Final RED (fail-safe)
    with patch(
        "app.services.safety_classifier.inspect_food_image_with_gemini",
        return_value=VisionSchema(
            visual_status=SafetyStatus.RED,
            confidence=95,
            observations="Visible white mold spots on bread surface.",
            risk_factors=["mold growth"],
        ),
    ):
        res_ai_red = classify_donation(
            image_path=dummy_img,
            dish_name="Bread Loaves",
            dish_category=DishCategory.BAKERY,
            age_hours=5.0,
            storage_condition=StorageCondition.ROOM_TEMP,
        )
        assert res_ai_red.safety_status == SafetyStatus.RED
        assert "mold" in res_ai_red.ai_observations.lower()

    # Case 3: Rules RED, AI GREEN -> Final RED (fail-safe)
    with patch(
        "app.services.safety_classifier.inspect_food_image_with_gemini",
        return_value=VisionSchema(
            visual_status=SafetyStatus.GREEN,
            confidence=85,
            observations="Looks visually normal.",
            risk_factors=[],
        ),
    ):
        res_rule_red = classify_donation(
            image_path=dummy_img,
            dish_name="Paneer Curry",
            dish_category=DishCategory.COOKED_MEAL,
            age_hours=10.0,
            storage_condition=StorageCondition.ROOM_TEMP,
        )
        assert res_rule_red.safety_status == SafetyStatus.RED
        assert "Exceeds safe holding time" in res_rule_red.safety_reason
