from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager
from pathlib import Path
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from app.config import get_settings
from app.database import Base, SessionLocal, engine
import app.models  # noqa: F401 - register ORM tables
from app.routers.donations import router as donations_router
from app.routers.drop_points import router as drop_points_router
from app.seed import seed_drop_points

settings = get_settings()
upload_path = Path(settings.upload_dir)
upload_path.mkdir(parents=True, exist_ok=True)


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncGenerator[None, None]:
    Base.metadata.create_all(bind=engine)
    with SessionLocal() as db:
        seed_drop_points(db)
    yield


app = FastAPI(
    title="Annapurna Food Rescue & Safety Triage API",
    description="No-signup surplus food donation, hybrid AI food-safety triage, and live volunteer delivery trail tracking.",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.mount("/uploads", StaticFiles(directory=str(upload_path)), name="uploads")
app.include_router(donations_router)
app.include_router(drop_points_router)


@app.get("/api/health", tags=["health"])
def health_check() -> dict[str, str]:
    return {"status": "ok", "service": "annapurna-backend"}
