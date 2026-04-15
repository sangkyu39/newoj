from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "OJ Backend"
    api_prefix: str = "/api"
    debug: bool = True

    database_url: str = "postgresql+psycopg2://oj:ojpassword@postgres:5432/oj"
    redis_url: str = "redis://redis:6379/0"
    default_user_email: str = "demo@example.com"
    default_user_username: str = "demo"
    default_admin_password: str = "admin1234"
    secret_key: str = "change-this-in-production"
    access_token_expire_minutes: int = 60 * 24

    judge_base_dir: str = "/tmp/oj_judge"
    judge_python_image: str = "oj-judge-python:latest"
    judge_c_image: str = "oj-judge-c:latest"
    docker_binary: str = "docker"
    judge_cpu_limit: str = "1.0"
    judge_pids_limit: int = 64
    judge_tmpfs_size: str = "64m"

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")


@lru_cache
def get_settings() -> Settings:
    return Settings()
