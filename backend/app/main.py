from sqlalchemy import text
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session

from app.api.problem import router as problem_router
from app.api.auth import router as auth_router
from app.api.submission import router as submission_router
from app.api.testcase import router as testcase_router
from app.api.testcase import template_router as testcase_template_router
from app.core.config import get_settings
from app.core.database import Base, SessionLocal, engine
from app.core.security import hash_password
from app.models import Problem, Submission, TestCase, User

settings = get_settings()


def run_bootstrap_migrations() -> None:
    statements = [
        "ALTER TABLE users ADD COLUMN IF NOT EXISTS password_hash VARCHAR(255) NOT NULL DEFAULT ''",
        "ALTER TABLE users ADD COLUMN IF NOT EXISTS is_admin BOOLEAN NOT NULL DEFAULT FALSE",
        "ALTER TABLE submissions ADD COLUMN IF NOT EXISTS passed_testcases INTEGER NOT NULL DEFAULT 0",
        "ALTER TABLE submissions ADD COLUMN IF NOT EXISTS total_testcases INTEGER NOT NULL DEFAULT 0",
        "ALTER TABLE submissions ADD COLUMN IF NOT EXISTS score INTEGER NOT NULL DEFAULT 0",
    ]
    with engine.begin() as connection:
        for statement in statements:
            connection.execute(text(statement))


def seed_users() -> None:
    db: Session = SessionLocal()
    try:
        existing_user = db.query(User).filter(User.email == settings.default_user_email).first()
        if existing_user:
            if not existing_user.password_hash:
                existing_user.password_hash = hash_password(settings.default_admin_password)
            existing_user.is_admin = True
            db.add(existing_user)
        else:
            db.add(
                User(
                    username=settings.default_user_username,
                    email=settings.default_user_email,
                    password_hash=hash_password(settings.default_admin_password),
                    is_admin=True,
                )
            )

        guest_user = db.query(User).filter(User.email == "guest@example.com").first()
        if not guest_user:
            db.add(
                User(
                    username="guest",
                    email="guest@example.com",
                    password_hash="",
                    is_admin=False,
                )
            )
        db.commit()
    finally:
        db.close()


@asynccontextmanager
async def lifespan(_: FastAPI):
    Base.metadata.create_all(bind=engine)
    run_bootstrap_migrations()
    seed_users()
    yield


app = FastAPI(title=settings.app_name, debug=settings.debug, lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(problem_router, prefix=settings.api_prefix)
app.include_router(auth_router, prefix=settings.api_prefix)
app.include_router(testcase_router, prefix=settings.api_prefix)
app.include_router(testcase_template_router, prefix=settings.api_prefix)
app.include_router(submission_router, prefix=settings.api_prefix)


@app.get("/health")
def health_check() -> dict[str, str]:
    return {"status": "ok"}
