"""Пользователи, роли, scope."""

from __future__ import annotations

from typing import Annotated, Any
from uuid import UUID

from fastapi import APIRouter, Depends, Request
from starlette.responses import Response
from pydantic import BaseModel, Field
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.v1.deps import CurrentUser
from app.core.errors import err
from app.db.session import get_db
from app.models.entities import AccessScope, Role, User, UserRole
from app.services import audit_service
from app.services.audit_service import request_meta
from app.services.rbac import P_USERS, is_balancing_admin, require_perm

router = APIRouter(tags=["users"])


class ScopesPut(BaseModel):
    ris_codes: list[str] = Field(default_factory=list)


@router.get("/users")
async def list_users(
    user: CurrentUser,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict[str, Any]:
    require_perm(user, P_USERS)
    r = await db.execute(select(User))
    users = list(r.scalars().all())
    return {
        "items": [
            {
                "id": str(u.id),
                "email": u.email,
                "display_name": u.display_name,
                "is_active": u.is_active,
            }
            for u in users
        ]
    }


@router.get("/users/{user_id}")
async def get_user(
    user: CurrentUser,
    db: Annotated[AsyncSession, Depends(get_db)],
    user_id: UUID,
) -> dict[str, Any]:
    require_perm(user, P_USERS)
    u = await db.get(User, user_id)
    if not u:
        raise err(404, "NOT_FOUND", "Пользователь не найден")
    r = await db.execute(
        select(Role.code)
        .select_from(UserRole)
        .join(Role, UserRole.role_id == Role.id)
        .where(UserRole.user_id == u.id)
    )
    roles = [row[0] for row in r.all()]
    sc = await db.execute(select(AccessScope.ris_code).where(AccessScope.user_id == u.id))
    ris = [row[0] for row in sc.all()]
    return {
        "id": str(u.id),
        "email": u.email,
        "display_name": u.display_name,
        "is_active": u.is_active,
        "roles": roles,
        "ris_scope": ris,
    }


@router.put("/users/{user_id}/scopes")
async def put_scopes(
    user: CurrentUser,
    db: Annotated[AsyncSession, Depends(get_db)],
    user_id: UUID,
    body: ScopesPut,
    request: Request,
) -> Response:
    require_perm(user, P_USERS)
    if "*" in body.ris_codes and not is_balancing_admin(user):
        raise err(
            403,
            "FORBIDDEN",
            "Wildcard scope `*` доступен только balancing_admin",
        )
    u = await db.get(User, user_id)
    if not u:
        raise err(404, "NOT_FOUND", "Пользователь не найден")
    await db.execute(delete(AccessScope).where(AccessScope.user_id == user_id))
    for rc in body.ris_codes:
        db.add(AccessScope(user_id=user_id, ris_code=rc))
    ip, ua = request_meta(request)
    await audit_service.write_audit(
        db,
        actor_id=user.id,
        action="user.scopes",
        entity_type="User",
        entity_id=str(user_id),
        payload={"ris_codes": body.ris_codes},
        ip=ip,
        user_agent=ua,
    )
    await db.commit()
    return Response(status_code=204)


@router.get("/roles")
async def list_roles(
    user: CurrentUser,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict[str, Any]:
    r = await db.execute(select(Role))
    roles = list(r.scalars().all())
    return {"items": [{"code": x.code, "name": x.name} for x in roles]}


@router.get("/permissions")
async def list_permissions(
    user: CurrentUser,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict[str, Any]:
    require_perm(user, P_USERS)
    from app.models.entities import Permission

    r = await db.execute(select(Permission))
    perms = list(r.scalars().all())
    return {"items": [{"code": p.code} for p in perms]}
