from __future__ import annotations

from typing import Any
from uuid import UUID

from fastapi import Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.entities import AuditLog


def request_meta(request: Request | None) -> tuple[str | None, str | None]:
    """Извлечь IP и User-Agent для записи в audit (см. docs/05-security-auth.md §6)."""
    if request is None:
        return None, None
    ip = request.client.host if request.client else None
    ua = request.headers.get("user-agent")
    if ua is not None and len(ua) > 512:
        ua = ua[:512]
    return ip, ua


async def write_audit(
    session: AsyncSession,
    *,
    actor_id: UUID,
    action: str,
    entity_type: str,
    entity_id: str,
    payload: dict[str, Any] | None = None,
    ip: str | None = None,
    user_agent: str | None = None,
) -> None:
    row = AuditLog(
        actor_id=actor_id,
        action=action,
        entity_type=entity_type,
        entity_id=entity_id,
        payload=payload,
        ip=ip,
        user_agent=user_agent,
    )
    session.add(row)
