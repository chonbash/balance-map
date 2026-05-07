"""Начальные роли, права и тестовые пользователи (dev)."""

from __future__ import annotations

from collections.abc import Sequence
from uuid import UUID, uuid4

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.entities import (
    AccessScope,
    Dictionary,
    DictionaryItem,
    Permission,
    Role,
    RolePermission,
    User,
    UserRole,
    ValidationRule,
)
from app.services.rbac import ROLE_PERMISSIONS


async def ensure_seed(session: AsyncSession) -> None:
    r = await session.execute(select(Role).limit(1))
    if r.scalar_one_or_none():
        return

    perm_map: dict[str, Permission] = {}
    all_codes: set[str] = set()
    for codes in ROLE_PERMISSIONS.values():
        all_codes |= set(codes)
    for code in sorted(all_codes):
        p = Permission(code=code)
        session.add(p)
        await session.flush()
        perm_map[code] = p

    roles: dict[str, Role] = {}
    for code, name in [
        ("balancing_admin", "Администратор балансировки"),
        ("moderator", "Модератор"),
        ("app_admin", "Администратор приложения"),
        ("duty_admin", "Дежурный"),
    ]:
        role = Role(code=code, name=name)
        session.add(role)
        await session.flush()
        roles[code] = role
        for pc in ROLE_PERMISSIONS.get(code, frozenset()):
            session.add(RolePermission(role_id=role.id, permission_id=perm_map[pc].id))

    users_spec: list[tuple[UUID, str, str, str | None, list[str], list[str]]] = [
        (
            UUID("00000000-0000-0000-0000-000000000001"),
            "dev:balancing_admin",
            "balancing@example.com",
            "Балансировка Админ",
            ["balancing_admin"],
            ["*"],
        ),
        (
            UUID("00000000-0000-0000-0000-000000000002"),
            "dev:app_admin",
            "app@example.com",
            "App Admin",
            ["app_admin"],
            ["1000"],
        ),
        (
            UUID("00000000-0000-0000-0000-000000000003"),
            "dev:moderator",
            "mod@example.com",
            "Модератор",
            ["moderator"],
            [],
        ),
        (
            UUID("00000000-0000-0000-0000-000000000004"),
            "dev:duty_admin",
            "duty@example.com",
            "Дежурный",
            ["duty_admin"],
            ["1000"],
        ),
    ]

    for uid, sub, email, dn, role_codes, ris in users_spec:
        u = User(id=uid, external_sub=sub, email=email, display_name=dn)
        session.add(u)
        await session.flush()
        for rc in role_codes:
            session.add(UserRole(user_id=u.id, role_id=roles[rc].id))
        for ris_code in ris:
            session.add(AccessScope(user_id=u.id, ris_code=ris_code))

    await session.commit()


async def ensure_reference_data(session: AsyncSession) -> None:
    await _ensure_dictionary(
        session,
        code="monitor_types",
        name="Типы мониторов",
        items=[("HTTP", "HTTP"), ("HTTPS", "HTTPS"), ("TCP", "TCP")],
    )
    await _ensure_dictionary(
        session,
        code="security_zones",
        name="Зоны безопасности",
        items=[
            ("PROD-SRV-APP", "PROD-SRV-APP"),
            ("TEST-SYNT-APP", "TEST-SYNT-APP"),
            ("TEST-REAL-APP", "TEST-REAL-APP"),
            ("PROD-SRV-INF", "PROD-SRV-INF"),
        ],
    )
    await _ensure_dictionary(
        session,
        code="data_centers",
        name="ЦОД",
        items=[
            ("КШ37/ЧМ4", "КШ37/ЧМ4"),
            ("ПШ1/ОП22", "ПШ1/ОП22"),
        ],
    )

    required_rules = [
        (
            "meta_ris_required",
            "Код РИС обязателен",
            "/meta/risCode",
            5,
        ),
        (
            "meta_fqdn_required",
            "FQDN сервиса обязателен",
            "/meta/fqdn",
            6,
        ),
        (
            "meta_port_required",
            "Порт обязателен",
            "/meta/port",
            7,
        ),
        (
            "meta_tz_date_required",
            "Дата ТЗ обязательна",
            "/meta/tzDate",
            8,
        ),
        (
            "meta_author_required",
            "Составитель обязателен",
            "/meta/author",
            9,
        ),
        (
            "meta_contour_purpose_required",
            "Назначение контура обязательно",
            "/meta/contourPurpose",
            10,
        ),
        (
            "meta_system_name_required",
            "Название системы обязательно",
            "/meta/systemName",
            11,
        ),
    ]
    for code, name, path, priority in required_rules:
        await _ensure_required_rule(
            session,
            code=code,
            name=name,
            path=path,
            priority=priority,
        )
    await session.commit()


async def _ensure_dictionary(
    session: AsyncSession,
    *,
    code: str,
    name: str,
    items: Sequence[tuple[str, str]],
) -> None:
    d = await session.scalar(select(Dictionary).where(Dictionary.code == code))
    if not d:
        d = Dictionary(id=uuid4(), code=code, name=name, version=1)
        session.add(d)
        await session.flush()

    existing_items = list(
        (
            await session.execute(
                select(DictionaryItem)
                .where(DictionaryItem.dictionary_id == d.id)
                .order_by(DictionaryItem.sort_order)
            )
        )
        .scalars()
        .all()
    )
    existing_keys = {item.key for item in existing_items}
    next_sort_order = max((item.sort_order for item in existing_items), default=-1) + 1
    added = False
    for key, value in items:
        if key in existing_keys:
            continue
        session.add(
            DictionaryItem(
                id=uuid4(),
                dictionary_id=d.id,
                key=key,
                value=value,
                sort_order=next_sort_order,
                is_active=True,
            )
        )
        next_sort_order += 1
        added = True

    if added and existing_items:
        d.version = (d.version or 0) + 1


async def _ensure_required_rule(
    session: AsyncSession,
    *,
    code: str,
    name: str,
    path: str,
    priority: int,
) -> None:
    rule = await session.scalar(select(ValidationRule).where(ValidationRule.code == code))
    if rule:
        return
    session.add(
        ValidationRule(
            id=uuid4(),
            code=code,
            name=name,
            type="required",
            severity="block",
            config={"path": path},
            applies_at=["submit", "approve", "apply"],
            is_active=True,
            priority=priority,
        )
    )
