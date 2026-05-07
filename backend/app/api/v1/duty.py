"""Очередь внедрения для duty/balancing_admin."""

from typing import Annotated, Any

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.v1.deps import CurrentUser
from app.db.session import get_db
from app.models.entities import BalancingMap, BalancingMapVersion
from app.services.rbac import P_APPLY, require_perm

router = APIRouter(tags=["duty"])


@router.get("/duty/inbox")
async def inbox(
    user: CurrentUser,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict[str, Any]:
    require_perm(user, P_APPLY)
    r = await db.execute(
        select(BalancingMapVersion, BalancingMap)
        .join(BalancingMap, BalancingMapVersion.map_id == BalancingMap.id)
        .where(
            BalancingMapVersion.status == "approved",
            BalancingMap.deleted_at.is_(None),
        )
        .order_by(BalancingMapVersion.version_number.desc())
    )
    rows = r.all()
    items = []
    seen_maps: set[str] = set()
    for ver, m in rows:
        map_id = str(m.id)
        if map_id in seen_maps:
            continue
        seen_maps.add(map_id)
        items.append(
            {
                "map_id": map_id,
                "ris_code": m.ris_code,
                "fqdn": m.fqdn,
                "port": m.port,
                "version_id": str(ver.id),
                "version_number": ver.version_number,
                "status": ver.status,
                "submitted_at": ver.submitted_at.isoformat() if ver.submitted_at else None,
                "current_applied_version_id": str(m.current_applied_version_id)
                if m.current_applied_version_id
                else None,
            }
        )
    return {"items": items}
