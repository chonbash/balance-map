"""RBAC + RIS-scope helpers (см. docs/02-data-model.md §5)."""

from __future__ import annotations

from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models.entities import BalancingMap, User, UserRole

# permission codes
P_MAPS_READ = "maps:read"
P_MAPS_CREATE = "maps:create"
P_MAPS_EDIT = "maps:edit"
P_MAPS_SUBMIT = "maps:submit"
P_MODERATE = "maps:moderate"
P_APPLY = "maps:apply"
P_USERS = "users:manage"
P_RULES = "rules:manage"
P_DICT = "dict:manage"
P_AUDIT = "audit:read"

ROLE_PERMISSIONS: dict[str, frozenset[str]] = {
    "balancing_admin": frozenset(
        {
            P_MAPS_READ,
            P_MAPS_CREATE,
            P_MAPS_EDIT,
            P_MAPS_SUBMIT,
            P_MODERATE,
            P_APPLY,
            P_USERS,
            P_RULES,
            P_DICT,
            P_AUDIT,
        }
    ),
    "moderator": frozenset({P_MAPS_READ, P_MODERATE, P_AUDIT}),
    "app_admin": frozenset({P_MAPS_READ, P_MAPS_CREATE, P_MAPS_EDIT, P_MAPS_SUBMIT}),
    "duty_admin": frozenset({P_MAPS_READ, P_APPLY, P_AUDIT}),
}


async def load_user_with_roles(session: AsyncSession, user_id: UUID) -> User | None:
    r = await session.execute(
        select(User)
        .options(selectinload(User.roles).selectinload(UserRole.role))
        .options(selectinload(User.scopes))
        .where(User.id == user_id)
    )
    return r.scalar_one_or_none()


def effective_permissions(user: User) -> set[str]:
    perms: set[str] = set()
    for ur in user.roles:
        code = ur.role.code
        perms |= set(ROLE_PERMISSIONS.get(code, frozenset()))
    return perms


def ris_codes_for_user(user: User) -> set[str]:
    return {s.ris_code for s in user.scopes}


def has_permission(user: User, perm: str) -> bool:
    return perm in effective_permissions(user)


def is_balancing_admin(user: User) -> bool:
    return any(ur.role.code == "balancing_admin" for ur in user.roles)


def assert_ris_write(user: User, map_ris: str) -> None:
    """Запись в карту RIS: duty/app требуют scope; balancing_admin — глобально."""
    if is_balancing_admin(user):
        return
    codes = ris_codes_for_user(user)
    if "*" in codes:
        return
    if map_ris not in codes:
        from app.core.errors import err

        raise err(403, "FORBIDDEN", "Недостаточно прав для данного RIS")


def assert_ris_apply_scope(user: User, map_ris: str) -> None:
    """Apply/rollback: duty_admin только в scope; balancing_admin — без ограничения."""
    if is_balancing_admin(user):
        return
    if any(ur.role.code == "duty_admin" for ur in user.roles):
        codes = ris_codes_for_user(user)
        if map_ris in codes or "*" in codes:
            return
        from app.core.errors import err

        raise err(403, "FORBIDDEN", "Недостаточно прав для apply в данном RIS")
    from app.core.errors import err

    raise err(403, "FORBIDDEN", "Недостаточно прав")


def can_read_map(user: User, _map: BalancingMap) -> bool:
    return has_permission(user, P_MAPS_READ)


def require_perm(user: User, perm: str) -> None:
    if not has_permission(user, perm):
        from app.core.errors import err

        raise err(403, "FORBIDDEN", "Недостаточно прав")
