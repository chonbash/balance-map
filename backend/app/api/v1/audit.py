"""Журнал аудита."""

from __future__ import annotations

from datetime import datetime
from typing import Annotated, Any
from uuid import UUID

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.v1.deps import CurrentUser
from app.core.errors import err
from app.db.session import get_db
from app.models.entities import AuditLog
from app.services.rbac import P_AUDIT, require_perm

router = APIRouter(tags=["audit"])


@router.get("/audit")
async def list_audit(
    user: CurrentUser,
    db: Annotated[AsyncSession, Depends(get_db)],
    from_ts: datetime | None = Query(None, alias="from"),
    to_ts: datetime | None = Query(None, alias="to"),
    actor_id: str | None = None,
    action: str | None = None,
    entity_type: str | None = None,
    limit: int = Query(100, ge=1, le=500),
) -> dict[str, Any]:
    require_perm(user, P_AUDIT)
    stmt = select(AuditLog)
    if from_ts:
        stmt = stmt.where(AuditLog.ts >= from_ts)
    if to_ts:
        stmt = stmt.where(AuditLog.ts <= to_ts)
    if actor_id:
        try:
            actor_uuid = UUID(actor_id)
        except ValueError:
            raise err(422, "VALIDATION_ERROR", "actor_id должен быть UUID")
        stmt = stmt.where(AuditLog.actor_id == actor_uuid)
    if action:
        stmt = stmt.where(AuditLog.action == action)
    if entity_type:
        stmt = stmt.where(AuditLog.entity_type == entity_type)
    stmt = stmt.order_by(AuditLog.ts.desc()).limit(limit)
    r = await db.execute(stmt)
    rows = list(r.scalars().all())
    return {
        "items": [
            {
                "id": x.id,
                "ts": x.ts.isoformat(),
                "actor_id": str(x.actor_id),
                "action": x.action,
                "entity_type": x.entity_type,
                "entity_id": x.entity_id,
                "payload": x.payload,
            }
            for x in rows
        ]
    }


@router.get("/audit/entities/{entity_type}/{entity_id}")
async def audit_entity(
    user: CurrentUser,
    db: Annotated[AsyncSession, Depends(get_db)],
    entity_type: str,
    entity_id: str,
) -> dict[str, Any]:
    require_perm(user, P_AUDIT)
    r = await db.execute(
        select(AuditLog)
        .where(AuditLog.entity_type == entity_type, AuditLog.entity_id == entity_id)
        .order_by(AuditLog.ts.desc())
        .limit(200)
    )
    rows = list(r.scalars().all())
    return {
        "items": [
            {
                "id": x.id,
                "ts": x.ts.isoformat(),
                "actor_id": str(x.actor_id),
                "action": x.action,
                "payload": x.payload,
            }
            for x in rows
        ]
    }
