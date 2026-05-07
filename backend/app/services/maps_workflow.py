"""Операции с картами и workflow версий."""

from __future__ import annotations

from copy import deepcopy
from datetime import datetime, timezone
from typing import Any
from uuid import UUID, uuid4

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import err
from app.domain import state_machine
from app.models.entities import (
    ApprovalRequest,
    ApprovalRequestStatus,
    BalancingMap,
    BalancingMapVersion,
    ReviewDecision,
    ReviewRemark,
    User,
    VersionStatus,
)
from app.services import audit_service, validation_engine
from app.services.fqdn_norm import normalize_fqdn
from app.services.map_content import default_map_content
from app.services.rbac import (
    P_APPLY,
    P_MAPS_CREATE,
    P_MAPS_EDIT,
    P_MAPS_SUBMIT,
    P_MODERATE,
    assert_ris_apply_scope,
    assert_ris_write,
    has_permission,
    require_perm,
)


async def _next_version_number(session: AsyncSession, map_id: UUID) -> int:
    r = await session.execute(
        select(func.coalesce(func.max(BalancingMapVersion.version_number), 0)).where(
            BalancingMapVersion.map_id == map_id
        )
    )
    return int(r.scalar_one()) + 1


async def _count_drafts(session: AsyncSession, map_id: UUID) -> int:
    r = await session.execute(
        select(func.count())
        .select_from(BalancingMapVersion)
        .where(
            BalancingMapVersion.map_id == map_id,
            BalancingMapVersion.status == VersionStatus.draft.value,
        )
    )
    return int(r.scalar_one())


async def duplicate_map_exists(
    session: AsyncSession,
    ris_code: str,
    fqdn_normalized: str,
    port: int,
    exclude_map_id: UUID | None = None,
) -> bool:
    q = select(BalancingMap).where(
        BalancingMap.ris_code == ris_code,
        BalancingMap.fqdn_normalized == fqdn_normalized,
        BalancingMap.port == port,
        BalancingMap.deleted_at.is_(None),
    )
    if exclude_map_id:
        q = q.where(BalancingMap.id != exclude_map_id)
    r = await session.execute(q)
    return r.scalar_one_or_none() is not None


async def create_map(
    session: AsyncSession,
    user: User,
    *,
    ris_code: str,
    fqdn: str,
    port: int,
    ip: str | None = None,
    user_agent: str | None = None,
) -> BalancingMap:
    require_perm(user, P_MAPS_CREATE)
    assert_ris_write(user, ris_code)
    fn = normalize_fqdn(fqdn)
    if await duplicate_map_exists(session, ris_code, fn, port):
        raise err(409, "DUPLICATE_MAP", "Карта с таким RIS, FQDN и портом уже существует")
    m = BalancingMap(
        ris_code=ris_code,
        fqdn=fqdn.strip(),
        fqdn_normalized=fn,
        port=port,
        created_by_id=user.id,
    )
    session.add(m)
    await session.flush()
    content = default_map_content()
    content["meta"]["risCode"] = ris_code
    content["meta"]["fqdn"] = fqdn.strip()
    content["meta"]["port"] = port
    v = BalancingMapVersion(
        map_id=m.id,
        version_number=1,
        status=VersionStatus.draft.value,
        content=content,
        schema_version="1.0",
        created_by_id=user.id,
    )
    session.add(v)
    await session.flush()
    await audit_service.write_audit(
        session,
        actor_id=user.id,
        action="map.create",
        entity_type="BalancingMap",
        entity_id=str(m.id),
        ip=ip,
        user_agent=user_agent,
    )
    return m


async def create_version(
    session: AsyncSession,
    user: User,
    map_id: UUID,
    fork_from_version_id: UUID | None = None,
) -> BalancingMapVersion:
    require_perm(user, P_MAPS_EDIT)
    m = await session.get(BalancingMap, map_id)
    if not m or m.deleted_at is not None:
        raise err(404, "NOT_FOUND", "Карта не найдена")
    assert_ris_write(user, m.ris_code)
    if await _count_drafts(session, map_id) >= 2:
        raise err(409, "TOO_MANY_DRAFTS", "Не более двух активных черновиков на карту")
    n = await _next_version_number(session, map_id)
    content = default_map_content()
    schema_version = "1.0"
    src: BalancingMapVersion | None = None
    if fork_from_version_id:
        src = await session.get(BalancingMapVersion, fork_from_version_id)
        if not src or src.map_id != map_id:
            raise err(404, "NOT_FOUND", "Исходная версия не найдена")
    elif m.current_applied_version_id:
        src = await session.get(BalancingMapVersion, m.current_applied_version_id)
        if src and src.map_id != map_id:
            src = None
    if src is None:
        latest_q = await session.execute(
            select(BalancingMapVersion)
            .where(BalancingMapVersion.map_id == map_id)
            .order_by(BalancingMapVersion.version_number.desc())
            .limit(1)
        )
        src = latest_q.scalar_one_or_none()
    if src is not None:
        content = deepcopy(src.content)
        schema_version = src.schema_version
    else:
        content["meta"]["risCode"] = m.ris_code
        content["meta"]["fqdn"] = m.fqdn
        content["meta"]["port"] = m.port
    v = BalancingMapVersion(
        map_id=map_id,
        version_number=n,
        status=VersionStatus.draft.value,
        content=content,
        schema_version=schema_version,
        created_by_id=user.id,
    )
    session.add(v)
    await session.flush()
    return v


async def patch_version(
    session: AsyncSession,
    user: User,
    map_id: UUID,
    version_id: UUID,
    content: dict[str, Any] | None,
    schema_version: str | None,
    expected_lock: int | None,
) -> BalancingMapVersion:
    require_perm(user, P_MAPS_EDIT)
    m = await session.get(BalancingMap, map_id)
    if not m or m.deleted_at is not None:
        raise err(404, "NOT_FOUND", "Карта не найдена")
    assert_ris_write(user, m.ris_code)
    v = await session.get(BalancingMapVersion, version_id)
    if not v or v.map_id != map_id:
        raise err(404, "NOT_FOUND", "Версия не найдена")
    if v.status not in (VersionStatus.draft.value,):
        raise err(409, "NOT_EDITABLE", "Редактирование только в статусе draft")
    if expected_lock is not None and v.lock_version != expected_lock:
        raise err(409, "CONFLICT", "Версия изменена параллельно", {"lock_version": v.lock_version})
    if content is not None:
        v.content = content
    if schema_version is not None:
        v.schema_version = schema_version
    v.lock_version += 1
    return v


async def submit_version(
    session: AsyncSession,
    user: User,
    map_id: UUID,
    version_id: UUID,
    *,
    ip: str | None = None,
    user_agent: str | None = None,
) -> None:
    require_perm(user, P_MAPS_SUBMIT)
    m = await session.get(BalancingMap, map_id)
    if not m or m.deleted_at is not None:
        raise err(404, "NOT_FOUND", "Карта не найдена")
    assert_ris_write(user, m.ris_code)
    v = await session.get(BalancingMapVersion, version_id)
    if not v or v.map_id != map_id:
        raise err(404, "NOT_FOUND", "Версия не найдена")
    state_machine.assert_transition(v.status, "submit")
    blocks, crits, _w = await validation_engine.validate_content(session, v.content, "submit")
    if blocks or crits:
        raise err(
            422,
            "VALIDATION_FAILED",
            "Нельзя отправить на согласование",
            {"block": blocks, "crit": crits},
        )
    # дублирующаяся открытая заявка
    r0 = await session.execute(
        select(ApprovalRequest).where(
            ApprovalRequest.version_id == v.id,
            ApprovalRequest.status == ApprovalRequestStatus.open.value,
        )
    )
    if r0.scalar_one_or_none():
        raise err(409, "DUPLICATE_REQUEST", "Уже есть открытая заявка")
    v.status = VersionStatus.pending_review.value
    v.submitted_at = datetime.now(timezone.utc)
    ar = ApprovalRequest(
        version_id=v.id,
        status=ApprovalRequestStatus.open.value,
    )
    session.add(ar)
    await audit_service.write_audit(
        session,
        actor_id=user.id,
        action="version.submit",
        entity_type="BalancingMapVersion",
        entity_id=str(v.id),
        ip=ip,
        user_agent=user_agent,
    )


async def approve_version(
    session: AsyncSession,
    user: User,
    map_id: UUID,
    version_id: UUID,
    *,
    ip: str | None = None,
    user_agent: str | None = None,
) -> None:
    require_perm(user, P_MODERATE)
    m = await session.get(BalancingMap, map_id)
    if not m or m.deleted_at is not None:
        raise err(404, "NOT_FOUND", "Карта не найдена")
    v = await session.get(BalancingMapVersion, version_id)
    if not v or v.map_id != map_id:
        raise err(404, "NOT_FOUND", "Версия не найдена")
    state_machine.assert_transition(v.status, "approve")
    blocks, crits, _ = await validation_engine.validate_content(session, v.content, "approve")
    if blocks or crits:
        raise err(422, "VALIDATION_FAILED", "Валидация approve", {"block": blocks, "crit": crits})
    ar = (
        await session.execute(
            select(ApprovalRequest).where(
                ApprovalRequest.version_id == v.id,
                ApprovalRequest.status == ApprovalRequestStatus.open.value,
            )
        )
    ).scalar_one_or_none()
    if not ar:
        raise err(409, "NO_REQUEST", "Нет открытой заявки")
    ar.status = ApprovalRequestStatus.closed.value
    rd = ReviewDecision(
        approval_request_id=ar.id,
        decision="approve",
        actor_id=user.id,
        comment=None,
    )
    session.add(rd)
    v.status = VersionStatus.approved.value
    v.approved_at = datetime.now(timezone.utc)
    await audit_service.write_audit(
        session,
        actor_id=user.id,
        action="version.approve",
        entity_type="BalancingMapVersion",
        entity_id=str(v.id),
        ip=ip,
        user_agent=user_agent,
    )


async def reject_version(
    session: AsyncSession,
    user: User,
    map_id: UUID,
    version_id: UUID,
    comment: str | None,
    *,
    ip: str | None = None,
    user_agent: str | None = None,
) -> None:
    require_perm(user, P_MODERATE)
    m = await session.get(BalancingMap, map_id)
    if not m or m.deleted_at is not None:
        raise err(404, "NOT_FOUND", "Карта не найдена")
    v = await session.get(BalancingMapVersion, version_id)
    if not v or v.map_id != map_id:
        raise err(404, "NOT_FOUND", "Версия не найдена")
    state_machine.assert_transition(v.status, "reject")
    ar = (
        await session.execute(
            select(ApprovalRequest).where(
                ApprovalRequest.version_id == v.id,
                ApprovalRequest.status == ApprovalRequestStatus.open.value,
            )
        )
    ).scalar_one_or_none()
    if not ar:
        raise err(409, "NO_REQUEST", "Нет открытой заявки")
    ar.status = ApprovalRequestStatus.closed.value
    rd = ReviewDecision(
        approval_request_id=ar.id,
        decision="reject",
        actor_id=user.id,
        comment=comment,
    )
    session.add(rd)
    v.status = VersionStatus.rejected.value
    v.rejected_kind = "moderator"
    await audit_service.write_audit(
        session,
        actor_id=user.id,
        action="version.reject",
        entity_type="BalancingMapVersion",
        entity_id=str(v.id),
        ip=ip,
        user_agent=user_agent,
    )


async def rework_version(
    session: AsyncSession,
    user: User,
    map_id: UUID,
    version_id: UUID,
    remarks: list[dict[str, Any]],
    *,
    ip: str | None = None,
    user_agent: str | None = None,
) -> None:
    require_perm(user, P_MODERATE)
    if not remarks:
        raise err(422, "VALIDATION_ERROR", "Нужны замечания для rework")
    m = await session.get(BalancingMap, map_id)
    if not m or m.deleted_at is not None:
        raise err(404, "NOT_FOUND", "Карта не найдена")
    v = await session.get(BalancingMapVersion, version_id)
    if not v or v.map_id != map_id:
        raise err(404, "NOT_FOUND", "Версия не найдена")
    state_machine.assert_transition(v.status, "rework")
    ar = (
        await session.execute(
            select(ApprovalRequest).where(
                ApprovalRequest.version_id == v.id,
                ApprovalRequest.status == ApprovalRequestStatus.open.value,
            )
        )
    ).scalar_one_or_none()
    if not ar:
        raise err(409, "NO_REQUEST", "Нет открытой заявки")
    ar.status = ApprovalRequestStatus.closed.value
    rd = ReviewDecision(
        approval_request_id=ar.id,
        decision="rework",
        actor_id=user.id,
        comment=None,
    )
    session.add(rd)
    await session.flush()
    for rem in remarks:
        session.add(
            ReviewRemark(
                review_decision_id=rd.id,
                field_path=rem.get("field_path"),
                text=rem["text"],
            )
        )
    v.status = VersionStatus.needs_rework.value
    await audit_service.write_audit(
        session,
        actor_id=user.id,
        action="version.rework",
        entity_type="BalancingMapVersion",
        entity_id=str(v.id),
        ip=ip,
        user_agent=user_agent,
    )


async def apply_version(
    session: AsyncSession,
    user: User,
    map_id: UUID,
    version_id: UUID,
    work_ticket: str,
    *,
    ip: str | None = None,
    user_agent: str | None = None,
) -> None:
    if not has_permission(user, P_APPLY):
        from app.core.errors import err as _e

        raise _e(403, "FORBIDDEN", "Недостаточно прав")
    m = await session.get(BalancingMap, map_id)
    if not m or m.deleted_at is not None:
        raise err(404, "NOT_FOUND", "Карта не найдена")
    assert_ris_apply_scope(user, m.ris_code)
    v = await session.get(BalancingMapVersion, version_id)
    if not v or v.map_id != map_id:
        raise err(404, "NOT_FOUND", "Версия не найдена")
    # идемпотентность: повтор с тем же номером работ — no-op
    if v.status == VersionStatus.applied.value and v.work_ticket == work_ticket:
        return
    state_machine.assert_transition(v.status, "apply")
    blocks, crits, warns = await validation_engine.validate_content(session, v.content, "apply")
    if blocks or crits:
        raise err(422, "VALIDATION_FAILED", "Нельзя применить", {"block": blocks, "crit": crits})
    # warn на apply — в MVP только логируем
    _ = warns
    v.status = VersionStatus.applied.value
    v.applied_at = datetime.now(timezone.utc)
    v.work_ticket = work_ticket
    m.current_applied_version_id = v.id
    await audit_service.write_audit(
        session,
        actor_id=user.id,
        action="version.apply",
        entity_type="BalancingMapVersion",
        entity_id=str(v.id),
        payload={"work_ticket": work_ticket},
        ip=ip,
        user_agent=user_agent,
    )


async def rollback_map(
    session: AsyncSession,
    user: User,
    map_id: UUID,
    to_version_id: UUID | None,
    reason: str | None,
    *,
    ip: str | None = None,
    user_agent: str | None = None,
) -> None:
    if not has_permission(user, P_APPLY):
        raise err(403, "FORBIDDEN", "Недостаточно прав")
    m = await session.get(BalancingMap, map_id)
    if not m or m.deleted_at is not None:
        raise err(404, "NOT_FOUND", "Карта не найдена")
    assert_ris_apply_scope(user, m.ris_code)
    if not m.current_applied_version_id:
        raise err(409, "NO_APPLIED", "Нет применённой версии")
    current = await session.get(BalancingMapVersion, m.current_applied_version_id)
    if not current or current.status != VersionStatus.applied.value:
        raise err(409, "INVALID_STATE", "Текущая версия не applied")
    state_machine.assert_transition(current.status, "rollback")
    r = await session.execute(
        select(BalancingMapVersion)
        .where(
            BalancingMapVersion.map_id == map_id,
            BalancingMapVersion.status == VersionStatus.applied.value,
        )
        .order_by(BalancingMapVersion.applied_at.asc())
    )
    chron = list(r.scalars().all())
    idx = next((i for i, x in enumerate(chron) if x.id == current.id), None)
    if idx is None:
        raise err(409, "INVALID_STATE", "Текущая applied не в истории")
    target: BalancingMapVersion | None = None
    if to_version_id:
        target = await session.get(BalancingMapVersion, to_version_id)
        if not target or target.map_id != map_id or target.status != VersionStatus.applied.value:
            raise err(404, "NOT_FOUND", "Целевая версия не найдена")
        tidx = next((i for i, x in enumerate(chron) if x.id == target.id), None)
        if tidx is None or tidx >= idx:
            raise err(422, "INVALID_TARGET", "Откат только на более раннюю applied версию")
    else:
        if idx == 0:
            raise err(409, "NO_ROLLBACK_TARGET", "Нет предыдущей applied версии")
        target = chron[idx - 1]
    assert target is not None
    current.status = VersionStatus.rejected.value
    current.rejected_kind = "rollback"
    current.rollback_reason = reason
    m.current_applied_version_id = target.id
    await audit_service.write_audit(
        session,
        actor_id=user.id,
        action="map.rollback",
        entity_type="BalancingMap",
        entity_id=str(m.id),
        payload={"from_version": str(current.id), "to_version": str(target.id)},
        ip=ip,
        user_agent=user_agent,
    )
