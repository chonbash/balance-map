from typing import Annotated
from uuid import UUID

from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import err
from app.core.security import decode_token
from app.db.session import get_db
from app.models.entities import User
from app.services.rbac import load_user_with_roles

bearer_scheme = HTTPBearer(auto_error=False)


async def get_current_user(
    cred: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer_scheme)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> User:
    if cred is None or not cred.credentials:
        raise err(401, "UNAUTHORIZED", "Требуется аутентификация")
    try:
        payload = decode_token(cred.credentials)
        sub = payload.get("sub")
        uid = UUID(str(sub))
    except Exception:
        raise err(401, "UNAUTHORIZED", "Недействительный токен")
    user = await load_user_with_roles(db, uid)
    if not user or not user.is_active:
        raise err(403, "FORBIDDEN", "Пользователь неактивен")
    return user


CurrentUser = Annotated[User, Depends(get_current_user)]
