from dataclasses import dataclass
import json
import logging
import mimetypes
from pathlib import Path
from google import genai
from google.genai import errors as genai_errors
from google.genai import types
from pydantic import BaseModel, Field
from app.config import get_settings
from app.models import DishCategory, SafetyStatus, StorageCondition

logger = logging.getLogger(__name__)

UNAVAILABLE_MESSAGE = "We can't process this request at the moment"
FALLBACK_GEMINI_MODEL = "gemini-flash-latest"


class ClassifierUnavailableError(Exception):
    """Raised when Gemini Vision API is missing, invalid, or unreachable."""


# Maximum safe age in hours by (DishCategory, StorageCondition).
# None means that storage condition is unsafe/unsupported for that category.
MAX_SAFE_HOURS: dict[DishCategory, dict[StorageCondition, float | None]] = {
    DishCategory.COOKED_MEAL: {
        StorageCondition.ROOM_TEMP: 4.0,
        StorageCondition.HOT_HELD: 4.0,
        StorageCondition.REFRIGERATED: 48.0,
        StorageCondition.FROZEN: 168.0,
    },
    DishCategory.DAIRY: {
        StorageCondition.ROOM_TEMP: 2.0,
        StorageCondition.HOT_HELD: 2.0,
        StorageCondition.REFRIGERATED: 72.0,
        StorageCondition.FROZEN: 168.0,
    },
    DishCategory.BEVERAGE: {
        StorageCondition.ROOM_TEMP: 4.0,
        StorageCondition.HOT_HELD: 4.0,
        StorageCondition.REFRIGERATED: 72.0,
        StorageCondition.FROZEN: 168.0,
    },
    DishCategory.BAKERY: {
        StorageCondition.ROOM_TEMP: 48.0,
        StorageCondition.HOT_HELD: 4.0,
        StorageCondition.REFRIGERATED: 120.0,
        StorageCondition.FROZEN: 336.0,
    },
    DishCategory.RAW_PRODUCE: {
        StorageCondition.ROOM_TEMP: 72.0,
        StorageCondition.HOT_HELD: None,
        StorageCondition.REFRIGERATED: 168.0,
        StorageCondition.FROZEN: 336.0,
    },
    DishCategory.DRY_GOODS: {
        StorageCondition.ROOM_TEMP: 720.0,
        StorageCondition.HOT_HELD: None,
        StorageCondition.REFRIGERATED: 720.0,
        StorageCondition.FROZEN: 720.0,
    },
}

STORAGE_LABELS: dict[StorageCondition, str] = {
    StorageCondition.ROOM_TEMP: "room temperature",
    StorageCondition.HOT_HELD: "hot-held storage",
    StorageCondition.REFRIGERATED: "refrigerated storage",
    StorageCondition.FROZEN: "frozen storage",
}

CATEGORY_LABELS: dict[DishCategory, str] = {
    DishCategory.COOKED_MEAL: "cooked meal",
    DishCategory.DAIRY: "dairy item",
    DishCategory.BEVERAGE: "beverage",
    DishCategory.BAKERY: "bakery item",
    DishCategory.RAW_PRODUCE: "raw produce",
    DishCategory.DRY_GOODS: "dry goods",
}


@dataclass
class RuleVerdict:
    status: SafetyStatus
    score: int
    reason: str


class VisionSchema(BaseModel):
    visual_status: SafetyStatus = Field(
        description="GREEN if food visibly looks fresh, hygienic, and safe to eat; RED if any spoilage, mold, rot, contamination, or non-food image is detected."
    )
    confidence: int = Field(ge=0, le=100, description="Confidence score from 0 to 100.")
    observations: str = Field(
        description="Concise visual inspection summary describing freshness, texture, color, and packaging hygiene."
    )
    risk_factors: list[str] = Field(
        default_factory=list,
        description="List of any visual food-safety risks observed (empty if safe).",
    )


@dataclass
class SafetyClassificationResult:
    safety_status: SafetyStatus
    safety_score: int
    classification_source: str
    safety_reason: str
    ai_observations: str


def evaluate_food_rules(
    dish_category: DishCategory,
    age_hours: float,
    storage_condition: StorageCondition,
) -> RuleVerdict:
    """Deterministic time-and-temperature food safety rule check."""
    category_limits = MAX_SAFE_HOURS[dish_category]
    max_hours = category_limits.get(storage_condition)
    category_label = CATEGORY_LABELS[dish_category]
    storage_label = STORAGE_LABELS[storage_condition]

    if max_hours is None:
        return RuleVerdict(
            status=SafetyStatus.RED,
            score=15,
            reason=(
                f"Unsafe storage method: {category_label} stored in {storage_label} is not safe "
                "for human redistribution and must go to compost."
            ),
        )

    if age_hours > max_hours:
        over_by = round(age_hours - max_hours, 1)
        penalty = min(30, int(over_by * 3))
        return RuleVerdict(
            status=SafetyStatus.RED,
            score=max(5, 35 - penalty),
            reason=(
                f"Exceeds safe holding time: {category_label} at {storage_label} is {age_hours:g}h old "
                f"(maximum safe limit is {max_hours:g}h; exceeded by {over_by:g}h)."
            ),
        )

    ratio = age_hours / max_hours if max_hours > 0 else 0.0
    score = max(62, round(98 - (ratio * 32)))
    return RuleVerdict(
        status=SafetyStatus.GREEN,
        score=score,
        reason=(
            f"Passes food-safety holding rules: {category_label} at {storage_label} is {age_hours:g}h old "
            f"(within the {max_hours:g}h safe threshold)."
        ),
    )


def inspect_food_image_with_gemini(
    image_path: Path,
    dish_name: str,
    dish_category: DishCategory,
    age_hours: float,
    storage_condition: StorageCondition,
    api_key: str | None = None,
    model_name: str | None = None,
) -> VisionSchema:
    """Analyze the uploaded food photo using Google Gemini Vision.

    Raises ClassifierUnavailableError if the API key is missing, invalid, or request fails.
    """
    settings = get_settings()
    resolved_key = (api_key if api_key is not None else settings.gemini_api_key).strip()
    resolved_model = (model_name if model_name is not None else settings.gemini_model).strip()

    if not resolved_key:
        raise ClassifierUnavailableError(UNAVAILABLE_MESSAGE)

    try:
        image_bytes = image_path.read_bytes()
    except OSError as exc:
        raise ClassifierUnavailableError(UNAVAILABLE_MESSAGE) from exc

    mime_type, _ = mimetypes.guess_type(str(image_path))
    if not mime_type:
        mime_type = "image/jpeg"

    prompt = (
        "You are an expert food safety inspector for Annapurna, a community food rescue network.\n"
        f"Dish Name: {dish_name}\n"
        f"Category: {CATEGORY_LABELS[dish_category]}\n"
        f"Reported Age: {age_hours:g} hours\n"
        f"Storage Condition: {STORAGE_LABELS[storage_condition]}\n\n"
        "Carefully inspect the attached photo:\n"
        "1. Verify the image actually shows edible food matching a food donation.\n"
        "2. Check for any visible signs of spoilage: mold, fuzz, slime, severe discoloration, "
        "curdling, fermentation bubbles, shriveling/rot, insect contamination, or unsanitary handling.\n"
        "3. Return visual_status = 'GREEN' ONLY if the food clearly looks fresh, wholesome, and hygienically kept.\n"
        "4. Return visual_status = 'RED' if there is ANY sign of spoilage, contamination, or if the image does not show food."
    )

    try:
        client = genai.Client(api_key=resolved_key)
        contents = [
            types.Part.from_bytes(data=image_bytes, mime_type=mime_type),
            prompt,
        ]
        gen_config = types.GenerateContentConfig(
            response_mime_type="application/json",
            response_schema=VisionSchema,
            temperature=0.1,
        )
        try:
            response = client.models.generate_content(
                model=resolved_model,
                contents=contents,
                config=gen_config,
            )
        except genai_errors.ClientError as client_err:
            # Auto-fallback to evergreen alias if a pinned model version was deprecated (404)
            if getattr(client_err, "code", None) == 404 and resolved_model != FALLBACK_GEMINI_MODEL:
                logger.warning(
                    "Model '%s' returned 404; retrying with '%s'",
                    resolved_model,
                    FALLBACK_GEMINI_MODEL,
                )
                response = client.models.generate_content(
                    model=FALLBACK_GEMINI_MODEL,
                    contents=contents,
                    config=gen_config,
                )
            else:
                raise

        if getattr(response, "parsed", None) is not None and isinstance(response.parsed, VisionSchema):
            return response.parsed

        raw_text = (response.text or "").strip()
        if not raw_text:
            raise ClassifierUnavailableError(UNAVAILABLE_MESSAGE)
        data = json.loads(raw_text)
        return VisionSchema.model_validate(data)
    except ClassifierUnavailableError:
        raise
    except Exception as exc:
        logger.exception("Gemini Vision request failed: %s", exc)
        raise ClassifierUnavailableError(UNAVAILABLE_MESSAGE) from exc


def classify_donation(
    image_path: Path,
    dish_name: str,
    dish_category: DishCategory,
    age_hours: float,
    storage_condition: StorageCondition,
    api_key: str | None = None,
    model_name: str | None = None,
) -> SafetyClassificationResult:
    """Hybrid classifier combining deterministic food-safety rules and required Gemini Vision check.

    Fail-safe guarantee: final verdict is GREEN only if BOTH rules and Gemini Vision return GREEN.
    """
    rule_verdict = evaluate_food_rules(
        dish_category=dish_category,
        age_hours=age_hours,
        storage_condition=storage_condition,
    )
    vision_verdict = inspect_food_image_with_gemini(
        image_path=image_path,
        dish_name=dish_name,
        dish_category=dish_category,
        age_hours=age_hours,
        storage_condition=storage_condition,
        api_key=api_key,
        model_name=model_name,
    )

    ai_obs = vision_verdict.observations.strip()
    if vision_verdict.risk_factors:
        risks_str = "; ".join(vision_verdict.risk_factors)
        ai_obs = f"{ai_obs} (Risks noted: {risks_str})"

    if rule_verdict.status == SafetyStatus.GREEN and vision_verdict.visual_status == SafetyStatus.GREEN:
        combined_score = round((rule_verdict.score * 0.5) + (max(60, vision_verdict.confidence) * 0.5))
        reason = (
            f"SAFE TO EAT (GREEN): {rule_verdict.reason} "
            "Gemini Vision confirmed the dish appears fresh and hygienically stored. "
            "Cleared for Community Drop Point distribution."
        )
        return SafetyClassificationResult(
            safety_status=SafetyStatus.GREEN,
            safety_score=min(100, max(60, combined_score)),
            classification_source="HYBRID_AI",
            safety_reason=reason,
            ai_observations=ai_obs,
        )

    reasons: list[str] = []
    if rule_verdict.status == SafetyStatus.RED:
        reasons.append(rule_verdict.reason)
    if vision_verdict.visual_status == SafetyStatus.RED:
        reasons.append(f"Visual inspection flagged food as unsafe: {ai_obs}")

    combined_red_score = min(rule_verdict.score, 35) if rule_verdict.status == SafetyStatus.RED else 20
    return SafetyClassificationResult(
        safety_status=SafetyStatus.RED,
        safety_score=max(5, combined_red_score),
        classification_source="HYBRID_AI",
        safety_reason=(
            "COMPOST ONLY (RED): "
            + " ".join(reasons)
            + " Routed to a Compost Hub — do not serve for consumption."
        ),
        ai_observations=ai_obs,
    )
