from typing import Annotated

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel, EmailStr
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.errors import err
from app.core.security import create_access_token
from app.db.session import get_db
from app.api.v1.deps import CurrentUser
from app.models.entities import User
from app.schemas.auth import MeResponse, MeUser, TokenResponse
from app.services import audit_service
from app.services.audit_service import request_meta
from app.services.rbac import ris_codes_for_user

router = APIRouter(tags=["auth"])


class DevLoginBody(BaseModel):
    email: EmailStr


@router.post("/auth/dev-login", response_model=TokenResponse)
async def dev_login(
    body: DevLoginBody,
    db: Annotated[AsyncSession, Depends(get_db)],
    request: Request,
) -> TokenResponse:
    settings = get_settings()
    if not settings.dev_auth_enabled:
        raise err(404, "NOT_FOUND", "Dev login отключён")
    r = await db.execute(select(User).where(User.email == body.email))
    user = r.scalar_one_or_none()
    if not user:
        raise err(404, "NOT_FOUND", "Пользователь не найден")
    token = create_access_token(str(user.id))
    ip, ua = request_meta(request)
    await audit_service.write_audit(
        db,
        actor_id=user.id,
        action="auth.dev_login",
        entity_type="User",
        entity_id=str(user.id),
        ip=ip,
        user_agent=ua,
    )
    await db.commit()
    return TokenResponse(access_token=token)


@router.get("/auth/me", response_model=MeResponse)
async def me(user: CurrentUser) -> MeResponse:
    roles = [ur.role.code for ur in user.roles]
    ris = sorted(ris_codes_for_user(user))
    return MeResponse(
        user=MeUser(
            id=str(user.id),
            email=user.email,
            display_name=user.display_name,
            roles=roles,
            ris_scope=ris,
        )
    )


@router.post("/auth/logout")
async def logout() -> dict:
    return {"ok": True}
