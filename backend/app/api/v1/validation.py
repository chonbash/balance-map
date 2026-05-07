"""Правила валидации."""

from __future__ import annotations

from typing import Annotated, Any
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.v1.deps import CurrentUser
from app.core.errors import err
from app.db.session import get_db
from app.models.entities import ValidationRule
from app.services import audit_service
from app.services.rbac import P_RULES, require_perm
from app.services import validation_engine

router = APIRouter(tags=["validation"])


class RuleCreate(BaseModel):
    code: str
    name: str
    type: str
    severity: str
    config: dict[str, Any]
    applies_at: list[str]
    is_active: bool = True
    priority: int = 0


class RulePatch(BaseModel):
    name: str | None = None
    is_active: bool | None = None
    config: dict[str, Any] | None = None
    applies_at: list[str] | None = None
    priority: int | None = None


class RuleTestBody(BaseModel):
    sample: dict[str, Any]
    phase: str = "submit"


@router.get("/validation-rules")
async def list_rules(
    user: CurrentUser,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict[str, Any]:
    r = await db.execute(select(ValidationRule).order_by(ValidationRule.priority))
    rules = list(r.scalars().all())
    return {
        "items": [
            {
                "id": str(x.id),
                "code": x.code,
                "name": x.name,
                "type": x.type,
                "severity": x.severity,
                "config": x.config,
                "applies_at": x.applies_at,
                "is_active": x.is_active,
                "priority": x.priority,
            }
            for x in rules
        ]
    }


@router.post("/validation-rules", status_code=201)
async def create_rule(
    user: CurrentUser,
    db: Annotated[AsyncSession, Depends(get_db)],
    body: RuleCreate,
) -> dict[str, str]:
    require_perm(user, P_RULES)
    rid = uuid4()
    row = ValidationRule(
        id=rid,
        code=body.code,
        name=body.name,
        type=body.type,
        severity=body.severity,
        config=body.config,
        applies_at=body.applies_at,
        is_active=body.is_active,
        priority=body.priority,
    )
    db.add(row)
    await audit_service.write_audit(
        db,
        actor_id=user.id,
        action="validation_rule.create",
        entity_type="ValidationRule",
        entity_id=str(rid),
    )
    await db.commit()
    return {"id": str(rid)}


@router.patch("/validation-rules/{rule_id}")
async def patch_rule(
    user: CurrentUser,
    db: Annotated[AsyncSession, Depends(get_db)],
    rule_id: UUID,
    body: RulePatch,
) -> dict[str, str]:
    require_perm(user, P_RULES)
    row = await db.get(ValidationRule, rule_id)
    if not row:
        raise err(404, "NOT_FOUND", "Правило не найдено")
    if body.name is not None:
        row.name = body.name
    if body.is_active is not None:
        row.is_active = body.is_active
    if body.config is not None:
        row.config = body.config
    if body.applies_at is not None:
        row.applies_at = body.applies_at
    if body.priority is not None:
        row.priority = body.priority
    await audit_service.write_audit(
        db,
        actor_id=user.id,
        action="validation_rule.update",
        entity_type="ValidationRule",
        entity_id=str(rule_id),
    )
    await db.commit()
    return {"id": str(rule_id)}


@router.post("/validation-rules/{rule_id}/test")
async def test_rule(
    user: CurrentUser,
    db: Annotated[AsyncSession, Depends(get_db)],
    rule_id: UUID,
    body: RuleTestBody,
) -> dict[str, Any]:
    require_perm(user, P_RULES)
    row = await db.get(ValidationRule, rule_id)
    if not row:
        raise err(404, "NOT_FOUND", "Правило не найдено")
    msg = validation_engine.evaluate_rule(row, body.sample, body.phase)
    return {"matched_message": msg}
