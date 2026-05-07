from fastapi import APIRouter

from app.api.v1 import audit, auth, dictionaries, duty, maps, moderation, users, validation

api_router = APIRouter()
api_router.include_router(auth.router)
api_router.include_router(users.router)
api_router.include_router(maps.router)
api_router.include_router(moderation.router)
api_router.include_router(duty.router)
api_router.include_router(validation.router)
api_router.include_router(dictionaries.router)
api_router.include_router(audit.router)
