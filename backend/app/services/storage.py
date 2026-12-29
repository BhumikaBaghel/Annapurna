from io import BytesIO
from pathlib import Path
import uuid
from fastapi import HTTPException, UploadFile, status
from PIL import Image, ImageOps, UnidentifiedImageError

ALLOWED_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}
ALLOWED_CONTENT_TYPES = {"image/jpeg", "image/jpg", "image/png", "image/webp"}


async def save_food_image(upload: UploadFile, upload_dir: str, max_bytes: int) -> tuple[Path, str]:
    """Validate, sanitize, resize, and store an uploaded food image.

    Returns (full_path, stored_filename).
    """
    filename = upload.filename or ""
    ext = Path(filename).suffix.lower()
    content_type = (upload.content_type or "").lower()

    if ext not in ALLOWED_EXTENSIONS and content_type not in ALLOWED_CONTENT_TYPES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid image format. Please upload a JPG, PNG, or WEBP photo of the food.",
        )

    raw_bytes = await upload.read(max_bytes + 1)
    if not raw_bytes:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded image file is empty.",
        )
    if len(raw_bytes) > max_bytes:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Image exceeds maximum size of {max_bytes // (1024 * 1024)} MB.",
        )

    try:
        with Image.open(BytesIO(raw_bytes)) as img:
            img.verify()
        with Image.open(BytesIO(raw_bytes)) as img:
            oriented = ImageOps.exif_transpose(img)
            oriented.thumbnail((1280, 1280), Image.Resampling.LANCZOS)

            target_dir = Path(upload_dir)
            target_dir.mkdir(parents=True, exist_ok=True)

            if oriented.mode in ("RGBA", "LA"):
                stored_name = f"{uuid.uuid4().hex}.png"
                dest_path = target_dir / stored_name
                oriented.save(dest_path, format="PNG", optimize=True)
            else:
                rgb_img = oriented.convert("RGB")
                stored_name = f"{uuid.uuid4().hex}.jpg"
                dest_path = target_dir / stored_name
                rgb_img.save(dest_path, format="JPEG", quality=86, optimize=True)
    except UnidentifiedImageError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded file is not a valid image.",
        ) from exc
    except OSError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Could not process the uploaded image.",
        ) from exc

    return dest_path, stored_name


def delete_food_image(file_path: Path | None) -> None:
    """Safely remove an uploaded file if processing fails."""
    if file_path is None:
        return
    try:
        if file_path.exists():
            file_path.unlink()
    except OSError:
        pass
