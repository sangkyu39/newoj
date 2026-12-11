from datetime import datetime, timedelta, timezone
import re

from jose import JWTError, jwt
from passlib.context import CryptContext

from app.core.config import get_settings

settings = get_settings()
pwd_context = CryptContext(
    schemes=["argon2", "bcrypt"],
    deprecated="auto",
    argon2__type="ID",
    argon2__memory_cost=65536,
    argon2__time_cost=3,
    argon2__parallelism=2,
)
ALGORITHM = "HS256"

PASSWORD_MIN_LENGTH = 8
PASSWORD_MAX_LENGTH = 128


def password_policy_errors(password: str) -> list[str]:
    """Return every password-policy requirement the value does not meet."""
    errors: list[str] = []
    if len(password) < PASSWORD_MIN_LENGTH:
        errors.append(f"비밀번호는 {PASSWORD_MIN_LENGTH}자 이상이어야 합니다.")
    if len(password) > PASSWORD_MAX_LENGTH:
        errors.append(f"비밀번호는 {PASSWORD_MAX_LENGTH}자 이하여야 합니다.")
    if not re.search(r"[A-Za-z]", password):
        errors.append("영문을 1자 이상 포함해야 합니다.")
    if not re.search(r"\d", password):
        errors.append("숫자를 1자 이상 포함해야 합니다.")
    return errors


def validate_password(password: str) -> str:
    errors = password_policy_errors(password)
    if errors:
        raise ValueError(" ".join(errors))
    return password


def hash_password(password: str) -> str:
    return pwd_context.hash(password)


def verify_password(plain_password: str, hashed_password: str) -> bool:
    if not hashed_password:
        return False
    try:
        return pwd_context.verify(plain_password, hashed_password)
    except (TypeError, ValueError):
        return False


def password_needs_rehash(hashed_password: str) -> bool:
    return pwd_context.needs_update(hashed_password)


def create_access_token(subject: str) -> str:
    expire = datetime.now(timezone.utc) + timedelta(minutes=settings.access_token_expire_minutes)
    payload = {"sub": subject, "exp": expire}
    return jwt.encode(payload, settings.secret_key, algorithm=ALGORITHM)


def decode_access_token(token: str) -> dict:
    try:
        return jwt.decode(token, settings.secret_key, algorithms=[ALGORITHM])
    except JWTError as exc:
        raise ValueError("Invalid token") from exc
