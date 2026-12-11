from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "OJ Backend"
    api_prefix: str = "/api"
    debug: bool = False

    database_url: str = "postgresql+psycopg2://oj:ojpassword@postgres:5432/oj"
    redis_url: str = "redis://redis:6379/0"
    cors_origins: str = ""
    allowed_hosts: str = ""
    default_user_email: str | None = None
    default_user_username: str | None = None
    default_admin_password: str | None = None
    secret_key: str = "change-this-in-production"
    access_token_expire_minutes: int = 60 * 24

    judge_base_dir: str = "/tmp/oj_judge"
    judge_python_image: str = "oj-judge-python:latest"
    judge_c_image: str = "oj-judge-c:latest"
    judge_broker_url: str = "http://judge-broker:9000"
    judge_broker_token: str = ""
    judge_cpu_limit: str = "1.0"
    judge_pids_limit: int = 64
    judge_tmpfs_size: str = "64m"
    max_submission_source_length: int = 100_000
    max_bulk_upload_bytes: int = 2 * 1024 * 1024

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")


@lru_cache
def get_settings() -> Settings:
    return Settings()
