"""Справочники."""

from __future__ import annotations

from typing import Annotated, Any
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends
from starlette.responses import Response
from pydantic import BaseModel
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.v1.deps import CurrentUser
from app.core.errors import err
from app.db.session import get_db
from app.models.entities import Dictionary, DictionaryItem
from app.services import audit_service
from app.services.rbac import P_DICT, require_perm

router = APIRouter(tags=["dictionaries"])


class DictItem(BaseModel):
    key: str | None = None
    value: str
    sort_order: int = 0
    is_active: bool = True


class DictPutItems(BaseModel):
    items: list[DictItem]


@router.get("/dictionaries")
async def list_dicts(
    user: CurrentUser,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict[str, Any]:
    r = await db.execute(select(Dictionary))
    rows = list(r.scalars().all())
    return {
        "items": [
            {"code": d.code, "name": d.name, "version": d.version} for d in rows
        ]
    }


@router.get("/dictionaries/{code}/items")
async def dict_items(
    user: CurrentUser,
    db: Annotated[AsyncSession, Depends(get_db)],
    code: str,
) -> dict[str, Any]:
    r = await db.execute(select(Dictionary).where(Dictionary.code == code))
    d = r.scalar_one_or_none()
    if not d:
        raise err(404, "NOT_FOUND", "Справочник не найден")
    r2 = await db.execute(
        select(DictionaryItem)
        .where(DictionaryItem.dictionary_id == d.id)
        .order_by(DictionaryItem.sort_order)
    )
    items = list(r2.scalars().all())
    return {
        "dictionary": {"code": d.code, "version": d.version},
        "items": [
            {
                "key": i.key,
                "value": i.value,
                "sort_order": i.sort_order,
                "is_active": i.is_active,
            }
            for i in items
        ],
    }


@router.post("/dictionaries", status_code=201)
async def create_dict(
    user: CurrentUser,
    db: Annotated[AsyncSession, Depends(get_db)],
    body: dict[str, Any],
) -> dict[str, str]:
    require_perm(user, P_DICT)
    code = body.get("code")
    name = body.get("name")
    if not code or not name:
        raise err(422, "VALIDATION_ERROR", "code и name обязательны")
    d = Dictionary(id=uuid4(), code=code, name=name, version=1)
    db.add(d)
    await audit_service.write_audit(
        db,
        actor_id=user.id,
        action="dictionary.create",
        entity_type="Dictionary",
        entity_id=code,
    )
    await db.commit()
    return {"id": str(d.id)}


@router.put("/dictionaries/{code}/items")
async def put_items(
    user: CurrentUser,
    db: Annotated[AsyncSession, Depends(get_db)],
    code: str,
    body: DictPutItems,
) -> Response:
    require_perm(user, P_DICT)
    r = await db.execute(select(Dictionary).where(Dictionary.code == code))
    d = r.scalar_one_or_none()
    if not d:
        raise err(404, "NOT_FOUND", "Справочник не найден")
    await db.execute(delete(DictionaryItem).where(DictionaryItem.dictionary_id == d.id))
    for it in body.items:
        key = (it.key or "").strip() or str(uuid4())
        db.add(
            DictionaryItem(
                id=uuid4(),
                dictionary_id=d.id,
                key=key,
                value=it.value,
                sort_order=it.sort_order,
                is_active=it.is_active,
            )
        )
    d.version = (d.version or 0) + 1
    await audit_service.write_audit(
        db,
        actor_id=user.id,
        action="dictionary.items",
        entity_type="Dictionary",
        entity_id=code,
    )
    await db.commit()
    return Response(status_code=204)
