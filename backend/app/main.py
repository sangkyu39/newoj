from contextlib import asynccontextmanager

from sqlalchemy import text

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.trustedhost import TrustedHostMiddleware
from sqlalchemy.orm import Session

from app.api.admin import router as admin_router
from app.api.auth import router as auth_router
from app.api.exam import router as exam_router
from app.api.problem import router as problem_router
from app.api.submission import router as submission_router
from app.api.testcase import router as testcase_router
from app.api.testcase import template_router as testcase_template_router
from app.core.config import get_settings
from app.core.database import Base, SessionLocal, engine
from app.core.security import hash_password
from app.models import Problem, Submission, TestCase, User

settings = get_settings()


def get_cors_origins() -> list[str]:
    if settings.cors_origins.strip():
        return [origin.strip() for origin in settings.cors_origins.split(",") if origin.strip()]
    if settings.debug:
        return ["http://localhost:5173", "http://localhost:5174"]
    return []


def get_allowed_hosts() -> list[str]:
    if settings.allowed_hosts.strip():
        return [host.strip() for host in settings.allowed_hosts.split(",") if host.strip()]
    if settings.debug:
        return ["localhost", "127.0.0.1", "[::1]"]
    return []


def validate_runtime_settings() -> None:
    if not settings.debug:
        weak_keys = {"change-this-in-production", "local-development-secret-change-before-deploy"}
        if settings.secret_key in weak_keys or len(settings.secret_key) < 32:
            raise RuntimeError("SECRET_KEY must be a strong random value in production")


def run_bootstrap_migrations() -> None:
    statements = [
        "ALTER TABLE users ADD COLUMN IF NOT EXISTS password_hash VARCHAR(255) NOT NULL DEFAULT ''",
        "ALTER TABLE users ADD COLUMN IF NOT EXISTS is_admin BOOLEAN NOT NULL DEFAULT FALSE",
        "ALTER TABLE users ADD COLUMN IF NOT EXISTS nickname VARCHAR(50) NOT NULL DEFAULT ''",
        "ALTER TABLE problems ADD COLUMN IF NOT EXISTS display_order INTEGER NOT NULL DEFAULT 0",
        "ALTER TABLE problems ADD COLUMN IF NOT EXISTS exam_id INTEGER",
        "ALTER TABLE exams ADD COLUMN IF NOT EXISTS is_public BOOLEAN NOT NULL DEFAULT FALSE",
        "ALTER TABLE submissions ADD COLUMN IF NOT EXISTS passed_testcases INTEGER NOT NULL DEFAULT 0",
        "ALTER TABLE submissions ADD COLUMN IF NOT EXISTS total_testcases INTEGER NOT NULL DEFAULT 0",
        "ALTER TABLE submissions ADD COLUMN IF NOT EXISTS score INTEGER NOT NULL DEFAULT 0",
        "UPDATE users SET nickname = username WHERE nickname = ''",
        "UPDATE problems SET display_order = id WHERE display_order = 0",
    ]
    with engine.begin() as connection:
        for statement in statements:
            connection.execute(text(statement))


def seed_users() -> None:
    if not settings.default_user_username or not settings.default_admin_password or not settings.default_user_email:
        return

    db: Session = SessionLocal()
    try:
        existing_admin = (
            db.query(User)
            .filter(
                User.is_admin.is_(True)
            )
            .order_by(User.id.asc())
            .first()
        )
        if existing_admin:
            return

        duplicate_user = db.query(User).filter(User.username == settings.default_user_username).first()
        if duplicate_user:
            return

        db.add(
            User(
                username=settings.default_user_username,
                nickname=settings.default_user_username,
                email=settings.default_user_email,
                password_hash=hash_password(settings.default_admin_password),
                is_admin=True,
            )
        )
        db.commit()
    finally:
        db.close()


@asynccontextmanager
async def lifespan(_: FastAPI):
    validate_runtime_settings()
    Base.metadata.create_all(bind=engine)
    run_bootstrap_migrations()
    seed_users()
    yield


app = FastAPI(
    title=settings.app_name,
    debug=settings.debug,
    lifespan=lifespan,
    docs_url="/docs" if settings.debug else None,
    redoc_url="/redoc" if settings.debug else None,
    openapi_url="/openapi.json" if settings.debug else None,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=get_cors_origins(),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

allowed_hosts = get_allowed_hosts()
if allowed_hosts:
    app.add_middleware(TrustedHostMiddleware, allowed_hosts=allowed_hosts)


@app.middleware("http")
async def add_security_headers(request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "same-origin"
    response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
    response.headers["Content-Security-Policy"] = "default-src 'self'; connect-src 'self' http: https:; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; font-src 'self' data:;"
    return response

app.include_router(problem_router, prefix=settings.api_prefix)
app.include_router(admin_router, prefix=settings.api_prefix)
app.include_router(auth_router, prefix=settings.api_prefix)
app.include_router(exam_router, prefix=settings.api_prefix)
app.include_router(testcase_router, prefix=settings.api_prefix)
app.include_router(testcase_template_router, prefix=settings.api_prefix)
app.include_router(submission_router, prefix=settings.api_prefix)


@app.get("/health")
def health_check() -> dict[str, str]:
    return {"status": "ok"}
