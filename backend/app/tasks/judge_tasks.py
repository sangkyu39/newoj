from celery import Celery

from app.core.config import get_settings
from app.core.database import SessionLocal
from app.services.judge_service import judge_submission

settings = get_settings()

celery_app = Celery("judge_worker", broker=settings.redis_url, backend=settings.redis_url)
celery_app.conf.task_routes = {"app.tasks.judge_tasks.judge_submission_task": {"queue": "judge"}}


@celery_app.task(name="app.tasks.judge_tasks.judge_submission_task")
def judge_submission_task(submission_id: int) -> None:
    db = SessionLocal()
    try:
        judge_submission(db, submission_id)
    finally:
        db.close()
