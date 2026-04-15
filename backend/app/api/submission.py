from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.api.deps import get_optional_current_user
from app.core.database import get_db
from app.models.problem import Problem
from app.models.submission import Submission, SubmissionStatus
from app.models.user import User
from app.schemas.submission import SubmissionCreate, SubmissionRead
from app.tasks.judge_tasks import judge_submission_task

router = APIRouter(prefix="/submissions", tags=["submissions"])


@router.post("", response_model=SubmissionRead, status_code=status.HTTP_201_CREATED)
def create_submission(
    payload: SubmissionCreate,
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_optional_current_user),
) -> Submission:
    problem = db.query(Problem).filter(Problem.id == payload.problem_id).first()
    if not problem:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Problem not found")

    submitter = current_user or db.query(User).filter(User.email == "guest@example.com").first()
    if not submitter:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="Guest user not configured")

    submission = Submission(
        problem_id=payload.problem_id,
        user_id=submitter.id,
        language=payload.language,
        source_code=payload.source_code,
        status=SubmissionStatus.pending,
        result_detail="Queued for judging",
    )
    db.add(submission)
    db.commit()
    db.refresh(submission)

    judge_submission_task.delay(submission.id)
    return submission


@router.get("/{submission_id}", response_model=SubmissionRead)
def get_submission(
    submission_id: int,
    db: Session = Depends(get_db),
) -> Submission:
    submission = db.query(Submission).filter(Submission.id == submission_id).first()
    if not submission:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Submission not found")
    return submission
