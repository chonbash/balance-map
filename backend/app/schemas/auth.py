from pydantic import BaseModel, EmailStr


class DevLoginRequest(BaseModel):
    email: EmailStr


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"


class MeUser(BaseModel):
    id: str
    email: str | None
    display_name: str | None
    roles: list[str]
    ris_scope: list[str]


class MeResponse(BaseModel):
    user: MeUser
