"""Точка входа FastAPI."""

from contextlib import asynccontextmanager
from time import time

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1.router import api_router
from app.core.config import get_settings
from app.db.base import Base
from app.db.session import SessionLocal, engine
from app.services.seed import ensure_reference_data, ensure_seed


@asynccontextmanager
async def lifespan(app: FastAPI):
    get_settings().check_production_secrets()
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    async with SessionLocal() as session:
        await ensure_seed(session)
    async with SessionLocal() as session:
        await ensure_reference_data(session)
    yield


app = FastAPI(title="Balancing Maps API", lifespan=lifespan)
settings = get_settings()

app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in settings.cors_origins.split(",") if o.strip()],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


_rate_bucket: dict[str, list[float]] = {}


@app.middleware("http")
async def rate_limit_light(request: Request, call_next):
    """Простой лимит запросов по IP (см. NFR)."""
    settings = get_settings()
    if not request.url.path.startswith("/api/"):
        return await call_next(request)
    ip = request.client.host if request.client else "unknown"
    now = time()
    window = 60.0
    cap = float(settings.rate_limit_per_minute)
    bucket = _rate_bucket.setdefault(ip, [])
    bucket[:] = [t for t in bucket if now - t < window]
    if len(bucket) >= cap:
        from fastapi.responses import JSONResponse

        return JSONResponse(
            status_code=429,
            content={"error": {"code": "RATE_LIMIT", "message": "Слишком много запросов", "details": {}}},
        )
    bucket.append(now)
    return await call_next(request)


@app.middleware("http")
async def add_security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    return response


app.include_router(api_router, prefix=settings.api_v1_prefix)


@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok"}
