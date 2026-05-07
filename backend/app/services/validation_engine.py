"""Движок ValidationRule (см. docs/08-validation-dictionaries.md)."""

from __future__ import annotations

import re
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.entities import ValidationRule


def _get_path(obj: Any, path: str) -> Any:
    """Простой path вида /meta/risCode или meta.risCode."""
    p = path.strip().lstrip("/").replace("/", ".")
    cur: Any = obj
    for part in p.split("."):
        if not part:
            continue
        if cur is None:
            return None
        if isinstance(cur, dict):
            cur = cur.get(part)
        else:
            return None
    return cur


async def load_active_rules(session: AsyncSession) -> list[ValidationRule]:
    r = await session.execute(
        select(ValidationRule).where(ValidationRule.is_active.is_(True)).order_by(ValidationRule.priority)
    )
    return list(r.scalars().all())


def evaluate_rule(rule: ValidationRule, content: dict[str, Any], phase: str) -> str | None:
    applies = rule.applies_at
    if isinstance(applies, list) and phase not in applies:
        return None
    cfg = rule.config or {}
    t = rule.type
    if t == "required":
        path = cfg.get("path", "")
        v = _get_path(content, path)
        if v is None or v == "":
            return f"{rule.code}: обязательное поле"
    elif t == "regex":
        path = cfg.get("path", "")
        pattern = cfg.get("pattern", ".*")
        v = _get_path(content, path)
        if v is None:
            return f"{rule.code}: значение отсутствует"
        if not re.match(pattern, str(v)):
            return f"{rule.code}: не соответствует формату"
    elif t == "range":
        path = cfg.get("path", "")
        mn = cfg.get("min")
        mx = cfg.get("max")
        v = _get_path(content, path)
        try:
            n = float(v)
        except (TypeError, ValueError):
            return f"{rule.code}: ожидалось число"
        if mn is not None and n < mn:
            return f"{rule.code}: ниже минимума"
        if mx is not None and n > mx:
            return f"{rule.code}: выше максимума"
    return None


async def validate_content(
    session: AsyncSession,
    content: dict[str, Any],
    phase: str,
) -> tuple[list[str], list[str], list[str]]:
    """Возвращает (block_messages, crit_messages, warn_messages)."""
    rules = await load_active_rules(session)
    blocks: list[str] = []
    crits: list[str] = []
    warns: list[str] = []
    for rule in rules:
        msg = evaluate_rule(rule, content, phase)
        if not msg:
            continue
        if rule.severity == "block":
            blocks.append(msg)
        elif rule.severity == "crit":
            crits.append(msg)
        elif rule.severity == "warn":
            warns.append(msg)
    return blocks, crits, warns
