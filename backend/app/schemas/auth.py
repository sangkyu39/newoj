from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.core.security import PASSWORD_MAX_LENGTH, validate_password


class UserRegister(BaseModel):
    username: str = Field(..., min_length=3, max_length=50, pattern=r"^[A-Za-z0-9_][A-Za-z0-9_-]{2,49}$")
    nickname: str = Field(..., min_length=2, max_length=50, pattern=r"^[^\r\n\t]{2,50}$")
    password: str = Field(..., max_length=PASSWORD_MAX_LENGTH)

    @field_validator("password", mode="before")
    @classmethod
    def password_matches_policy(cls, value: str) -> str:
        return validate_password(value)


class UserLogin(BaseModel):
    username: str = Field(..., min_length=3, max_length=50, pattern=r"^[A-Za-z0-9_][A-Za-z0-9_-]{2,49}$")
    password: str = Field(..., min_length=1, max_length=128)


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"


class UserRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    username: str
    nickname: str
    is_admin: bool
    created_at: datetime


class UserAdminUpdate(BaseModel):
    username: str = Field(..., min_length=3, max_length=50, pattern=r"^[A-Za-z0-9_][A-Za-z0-9_-]{2,49}$")
    nickname: str = Field(..., min_length=2, max_length=50, pattern=r"^[^\r\n\t]{2,50}$")
    password: str | None = Field(default=None, max_length=PASSWORD_MAX_LENGTH)
    is_admin: bool = False

    @field_validator("password", mode="before")
    @classmethod
    def password_matches_policy(cls, value: str | None) -> str | None:
        if value is None:
            return value
        return validate_password(value)
