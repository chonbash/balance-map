"""Очередь модерации."""

from typing import Annotated, Any

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.v1.deps import CurrentUser
from app.core.errors import err
from app.db.session import get_db
from app.models.entities import BalancingMap, BalancingMapVersion
from app.services.rbac import P_MODERATE, require_perm

router = APIRouter(tags=["moderation"])


@router.get("/moderation/inbox")
async def inbox(
    user: CurrentUser,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict[str, Any]:
    require_perm(user, P_MODERATE)
    r = await db.execute(
        select(BalancingMapVersion, BalancingMap)
        .join(BalancingMap, BalancingMapVersion.map_id == BalancingMap.id)
        .where(
            BalancingMapVersion.status == "pending_review",
            BalancingMap.deleted_at.is_(None),
        )
        .order_by(BalancingMapVersion.submitted_at.desc().nulls_last())
    )
    rows = r.all()
    items = []
    for ver, m in rows:
        items.append(
            {
                "map_id": str(m.id),
                "version_id": str(ver.id),
                "ris_code": m.ris_code,
                "fqdn": m.fqdn,
                "port": m.port,
                "version_number": ver.version_number,
                "status": ver.status,
                "submitted_at": ver.submitted_at.isoformat() if ver.submitted_at else None,
            }
        )
    return {"items": items}
