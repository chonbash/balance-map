"""Переходы статусов версии (см. docs/03-workflows-state-machine.md)."""

from __future__ import annotations

from app.models.entities import VersionStatus

ALLOWED: dict[tuple[str, str], bool] = {
    (VersionStatus.draft.value, "submit"): True,
    (VersionStatus.pending_review.value, "approve"): True,
    (VersionStatus.pending_review.value, "reject"): True,
    (VersionStatus.pending_review.value, "rework"): True,
    (VersionStatus.approved.value, "apply"): True,
    (VersionStatus.applied.value, "rollback"): True,
}


def can_transition(from_status: str, operation: str) -> bool:
    return ALLOWED.get((from_status, operation), False)


def assert_transition(from_status: str, operation: str) -> None:
    if not can_transition(from_status, operation):
        from app.core.errors import err

        raise err(
            409,
            "INVALID_STATE",
            f"Операция {operation} недопустима для статуса {from_status}",
        )
