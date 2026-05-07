"""Карты и версии."""

from __future__ import annotations

import base64
import json
import re
from typing import Annotated, Any
from uuid import UUID

from fastapi import APIRouter, Depends, Query, Request
from starlette.responses import Response
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.v1.deps import CurrentUser
from app.core.config import get_settings
from app.core.errors import err
from app.db.session import get_db
from app.models.entities import (
    ApprovalRequest,
    BalancingMap,
    BalancingMapVersion,
    ReviewDecision,
    ReviewRemark,
)
from app.services import maps_workflow
from app.services.audit_service import request_meta
from app.services.json_diff import compute_diff
from app.services.rbac import P_MAPS_READ, require_perm

router = APIRouter(tags=["maps"])


class MapCreate(BaseModel):
    ris_code: str = Field(pattern=r"^\d+(_\d+)?$")
    fqdn: str
    port: int = Field(ge=1, le=65535)


class VersionPatch(BaseModel):
    content: dict[str, Any] | None = None
    schema_version: str | None = None
    lock_version: int | None = None


class VersionCreateBody(BaseModel):
    fork_from_version_id: UUID | None = None


class MapListResponse(BaseModel):
    items: list[dict[str, Any]]
    next_cursor: str | None = None


def _encode_cursor(offset: int) -> str:
    return base64.urlsafe_b64encode(json.dumps({"o": offset}).encode()).decode()


def _decode_cursor(cur: str | None) -> int:
    if not cur:
        return 0
    try:
        raw = base64.urlsafe_b64decode(cur.encode())
        data = json.loads(raw.decode())
        return int(data.get("o", 0))
    except Exception:
        return 0


@router.get("/maps", response_model=MapListResponse)
async def list_maps(
    user: CurrentUser,
    db: Annotated[AsyncSession, Depends(get_db)],
    ris_code: str | None = None,
    q: str | None = None,
    cursor: str | None = None,
    limit: int = Query(50, ge=1, le=100),
) -> MapListResponse:
    require_perm(user, P_MAPS_READ)
    offset = _decode_cursor(cursor)
    stmt = select(BalancingMap).where(BalancingMap.deleted_at.is_(None))
    if ris_code:
        stmt = stmt.where(BalancingMap.ris_code == ris_code)
    if q:
        stmt = stmt.where(BalancingMap.fqdn_normalized.contains(q.lower()))
    stmt = stmt.order_by(BalancingMap.created_at.desc()).offset(offset).limit(limit + 1)
    r = await db.execute(stmt)
    rows = list(r.scalars().all())
    has_more = len(rows) > limit
    rows = rows[:limit]
    items = []
    for m in rows:
        st = "unknown"
        if m.current_applied_version_id:
            cv = await db.get(BalancingMapVersion, m.current_applied_version_id)
            if cv:
                st = cv.status
        items.append(
            {
                "id": str(m.id),
                "ris_code": m.ris_code,
                "fqdn": m.fqdn,
                "port": m.port,
                "current_status": st,
                "deleted_at": m.deleted_at.isoformat() if m.deleted_at else None,
            }
        )
    next_c = _encode_cursor(offset + limit) if has_more else None
    return MapListResponse(items=items, next_cursor=next_c)


@router.post("/maps", status_code=201)
async def create_map(
    user: CurrentUser,
    db: Annotated[AsyncSession, Depends(get_db)],
    body: MapCreate,
    request: Request,
) -> dict[str, Any]:
    ip, ua = request_meta(request)
    m = await maps_workflow.create_map(
        db,
        user,
        ris_code=body.ris_code,
        fqdn=body.fqdn,
        port=body.port,
        ip=ip,
        user_agent=ua,
    )
    await db.commit()
    await db.refresh(m)
    return {"id": str(m.id)}


@router.get("/maps/{map_id}")
async def get_map(
    user: CurrentUser,
    db: Annotated[AsyncSession, Depends(get_db)],
    map_id: UUID,
) -> dict[str, Any]:
    require_perm(user, P_MAPS_READ)
    m = await db.get(BalancingMap, map_id)
    if not m or m.deleted_at is not None:
        raise err(404, "NOT_FOUND", "Карта не найдена")
    return {
        "id": str(m.id),
        "ris_code": m.ris_code,
        "fqdn": m.fqdn,
        "port": m.port,
        "current_applied_version_id": str(m.current_applied_version_id)
        if m.current_applied_version_id
        else None,
    }


@router.get("/maps/{map_id}/versions")
async def list_versions(
    user: CurrentUser,
    db: Annotated[AsyncSession, Depends(get_db)],
    map_id: UUID,
) -> dict[str, Any]:
    require_perm(user, P_MAPS_READ)
    m = await db.get(BalancingMap, map_id)
    if not m or m.deleted_at is not None:
        raise err(404, "NOT_FOUND", "Карта не найдена")
    r = await db.execute(
        select(BalancingMapVersion)
        .where(BalancingMapVersion.map_id == map_id)
        .order_by(BalancingMapVersion.version_number.desc())
    )
    vers = list(r.scalars().all())
    return {
        "items": [
            {
                "id": str(v.id),
                "version_number": v.version_number,
                "status": v.status,
                "created_at": v.created_at.isoformat(),
                "applied_at": v.applied_at.isoformat() if v.applied_at else None,
                "work_ticket": v.work_ticket,
                "rejected_kind": v.rejected_kind,
                "rollback_reason": v.rollback_reason,
            }
            for v in vers
        ]
    }


@router.post("/maps/{map_id}/versions", status_code=201)
async def post_version(
    user: CurrentUser,
    db: Annotated[AsyncSession, Depends(get_db)],
    map_id: UUID,
    body: VersionCreateBody | None = None,
) -> dict[str, str]:
    fork = body.fork_from_version_id if body else None
    v = await maps_workflow.create_version(db, user, map_id, fork_from_version_id=fork)
    await db.commit()
    await db.refresh(v)
    return {"id": str(v.id)}


@router.get("/maps/{map_id}/versions/{version_id:uuid}")
async def get_version(
    user: CurrentUser,
    db: Annotated[AsyncSession, Depends(get_db)],
    map_id: UUID,
    version_id: UUID,
) -> dict[str, Any]:
    require_perm(user, P_MAPS_READ)
    m = await db.get(BalancingMap, map_id)
    if not m or m.deleted_at is not None:
        raise err(404, "NOT_FOUND", "Карта не найдена")
    v = await db.get(BalancingMapVersion, version_id)
    if not v or v.map_id != map_id:
        raise err(404, "NOT_FOUND", "Версия не найдена")
    rmk = await db.execute(
        select(ReviewRemark)
        .join(ReviewDecision, ReviewRemark.review_decision_id == ReviewDecision.id)
        .join(ApprovalRequest, ReviewDecision.approval_request_id == ApprovalRequest.id)
        .where(ApprovalRequest.version_id == version_id)
    )
    remarks = [
        {"field_path": rm.field_path, "text": rm.text}
        for rm in rmk.scalars().all()
    ]
    return {
        "id": str(v.id),
        "version_number": v.version_number,
        "status": v.status,
        "content": v.content,
        "schema_version": v.schema_version,
        "lock_version": v.lock_version,
        "remarks": remarks,
        "applied_at": v.applied_at.isoformat() if v.applied_at else None,
        "work_ticket": v.work_ticket,
        "rejected_kind": v.rejected_kind,
        "rollback_reason": v.rollback_reason,
    }


@router.patch("/maps/{map_id}/versions/{version_id:uuid}")
async def patch_version(
    user: CurrentUser,
    db: Annotated[AsyncSession, Depends(get_db)],
    map_id: UUID,
    version_id: UUID,
    body: VersionPatch,
) -> dict[str, Any]:
    v = await maps_workflow.patch_version(
        db,
        user,
        map_id,
        version_id,
        body.content,
        body.schema_version,
        body.lock_version,
    )
    await db.commit()
    await db.refresh(v)
    return {"id": str(v.id), "lock_version": v.lock_version}


@router.post("/maps/{map_id}/versions/{version_id:uuid}/submit")
async def submit(
    user: CurrentUser,
    db: Annotated[AsyncSession, Depends(get_db)],
    map_id: UUID,
    version_id: UUID,
    request: Request,
) -> Response:
    ip, ua = request_meta(request)
    await maps_workflow.submit_version(db, user, map_id, version_id, ip=ip, user_agent=ua)
    await db.commit()
    return Response(status_code=204)


@router.post("/maps/{map_id}/versions/{version_id:uuid}/approve")
async def approve(
    user: CurrentUser,
    db: Annotated[AsyncSession, Depends(get_db)],
    map_id: UUID,
    version_id: UUID,
    request: Request,
) -> Response:
    ip, ua = request_meta(request)
    await maps_workflow.approve_version(db, user, map_id, version_id, ip=ip, user_agent=ua)
    await db.commit()
    return Response(status_code=204)


class RejectBody(BaseModel):
    comment: str | None = None


@router.post("/maps/{map_id}/versions/{version_id:uuid}/reject")
async def reject(
    user: CurrentUser,
    db: Annotated[AsyncSession, Depends(get_db)],
    map_id: UUID,
    version_id: UUID,
    request: Request,
    body: RejectBody | None = None,
) -> Response:
    ip, ua = request_meta(request)
    await maps_workflow.reject_version(
        db, user, map_id, version_id, body.comment if body else None, ip=ip, user_agent=ua
    )
    await db.commit()
    return Response(status_code=204)


class ReworkBody(BaseModel):
    remarks: list[dict[str, Any]]


@router.post("/maps/{map_id}/versions/{version_id:uuid}/rework")
async def rework(
    user: CurrentUser,
    db: Annotated[AsyncSession, Depends(get_db)],
    map_id: UUID,
    version_id: UUID,
    body: ReworkBody,
    request: Request,
) -> Response:
    ip, ua = request_meta(request)
    await maps_workflow.rework_version(
        db, user, map_id, version_id, body.remarks, ip=ip, user_agent=ua
    )
    await db.commit()
    return Response(status_code=204)


class ApplyBody(BaseModel):
    work_ticket: str

    @field_validator("work_ticket")
    @classmethod
    def validate_work_ticket(cls, v: str) -> str:
        pattern = get_settings().work_ticket_pattern
        if not re.fullmatch(pattern, v):
            raise ValueError(f"work_ticket не соответствует паттерну {pattern}")
        return v


@router.post("/maps/{map_id}/versions/{version_id:uuid}/apply")
async def apply(
    user: CurrentUser,
    db: Annotated[AsyncSession, Depends(get_db)],
    map_id: UUID,
    version_id: UUID,
    body: ApplyBody,
    request: Request,
) -> Response:
    ip, ua = request_meta(request)
    await maps_workflow.apply_version(
        db, user, map_id, version_id, body.work_ticket, ip=ip, user_agent=ua
    )
    await db.commit()
    return Response(status_code=204)


class RollbackBody(BaseModel):
    reason: str | None = None
    to_version_id: UUID | None = None


@router.post("/maps/{map_id}/rollback")
async def rollback(
    user: CurrentUser,
    db: Annotated[AsyncSession, Depends(get_db)],
    map_id: UUID,
    request: Request,
    body: RollbackBody | None = None,
) -> Response:
    ip, ua = request_meta(request)
    await maps_workflow.rollback_map(
        db,
        user,
        map_id,
        body.to_version_id if body else None,
        body.reason if body else None,
        ip=ip,
        user_agent=ua,
    )
    await db.commit()
    return Response(status_code=204)


@router.get("/maps/{map_id}/versions/diff")
async def diff_versions(
    user: CurrentUser,
    db: Annotated[AsyncSession, Depends(get_db)],
    map_id: UUID,
    from_version: UUID = Query(alias="from"),
    to_version: UUID = Query(alias="to"),
) -> dict[str, Any]:
    require_perm(user, P_MAPS_READ)
    m = await db.get(BalancingMap, map_id)
    if not m or m.deleted_at is not None:
        raise err(404, "NOT_FOUND", "Карта не найдена")
    a = await db.get(BalancingMapVersion, from_version)
    b = await db.get(BalancingMapVersion, to_version)
    if not a or not b or a.map_id != map_id or b.map_id != map_id:
        raise err(404, "NOT_FOUND", "Версия не найдена")
    changes = compute_diff(a.content, b.content)
    return {
        "from_version_id": str(from_version),
        "to_version_id": str(to_version),
        "changes": changes[:500],
    }


class ImportParsedBody(BaseModel):
    data: dict[str, Any]
    import_report: dict[str, Any] | None = None


@router.post("/maps/{map_id}/versions/{version_id:uuid}/import/parsed")
async def import_parsed(
    user: CurrentUser,
    db: Annotated[AsyncSession, Depends(get_db)],
    map_id: UUID,
    version_id: UUID,
    body: ImportParsedBody,
) -> dict[str, Any]:
    settings = get_settings()
    max_bytes = settings.max_json_body_mb * 1024 * 1024
    raw = json.dumps(body.data).encode()
    if len(raw) > max_bytes:
        raise err(413, "PAYLOAD_TOO_LARGE", "Слишком большой JSON")
    v = await maps_workflow.patch_version(
        db,
        user,
        map_id,
        version_id,
        body.data,
        None,
        None,
    )
    # attach import_report into content meta if needed (re-assign для отслеживания SQLAlchemy)
    if body.import_report:
        new_content = dict(v.content)
        new_meta = dict(new_content.get("meta") or {})
        new_meta["import_report"] = body.import_report
        new_content["meta"] = new_meta
        v.content = new_content
    await db.commit()
    return {"id": str(v.id), "lock_version": v.lock_version}
