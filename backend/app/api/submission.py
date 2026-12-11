import json

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session, joinedload

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models.problem import Problem
from app.models.submission import Submission, SubmissionStatus
from app.models.testcase import TestCase
from app.models.user import User
from app.schemas.submission import SubmissionCreate, SubmissionListResponse, SubmissionRead
from app.services.exam_access import require_exam_access
from app.tasks.judge_tasks import judge_submission_task

router = APIRouter(prefix="/submissions", tags=["submissions"])


def sanitize_submission_result_detail(db: Session, submission: Submission, current_user: User) -> None:
    if current_user.is_admin or submission.user_id != current_user.id or not submission.result_detail:
        return

    try:
        items = json.loads(submission.result_detail)
    except json.JSONDecodeError:
        return

    if not isinstance(items, list):
        return

    public_ids = {
        testcase.id
        for testcase in db.query(TestCase)
        .filter(TestCase.problem_id == submission.problem_id, TestCase.is_public.is_(True))
        .all()
    }

    visible_items = [
        item
        for item in items
        if isinstance(item, dict) and item.get("testcase_id") in public_ids
    ]
    submission.result_detail = json.dumps(visible_items, ensure_ascii=False)


@router.post("", response_model=SubmissionRead, status_code=status.HTTP_201_CREATED)
def create_submission(
    payload: SubmissionCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Submission:
    problem = db.query(Problem).filter(Problem.id == payload.problem_id).first()
    if not problem:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Problem not found")
    if problem.exam_id is None and not current_user.is_admin:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You do not have access to this problem")
    if problem.exam_id is not None:
        require_exam_access(db, current_user, problem.exam_id)

    submission = Submission(
        problem_id=payload.problem_id,
        user_id=current_user.id,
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


@router.get("/problem/{problem_id}/mine", response_model=SubmissionListResponse)
def list_my_submissions_by_problem(
    problem_id: int,
    page: int = 1,
    page_size: int = 20,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> SubmissionListResponse:
    if page < 1:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="page must be >= 1")
    if page_size < 1 or page_size > 100:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="page_size must be between 1 and 100")

    problem = db.query(Problem).filter(Problem.id == problem_id).first()
    if not problem:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Problem not found")
    if problem.exam_id is None and not current_user.is_admin:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You do not have access to this problem")
    if problem.exam_id is not None:
        require_exam_access(db, current_user, problem.exam_id)

    query = db.query(Submission).filter(
        Submission.problem_id == problem_id,
        Submission.user_id == current_user.id,
    )

    total = query.count()
    items = (
        query.options(joinedload(Submission.problem), joinedload(Submission.user))
        .order_by(Submission.id.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )

    for submission in items:
        sanitize_submission_result_detail(db, submission, current_user)

    return SubmissionListResponse(items=items, total=total, page=page, page_size=page_size)


@router.get("/{submission_id}", response_model=SubmissionRead)
def get_submission(
    submission_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Submission:
    submission = (
        db.query(Submission)
        .options(joinedload(Submission.problem), joinedload(Submission.user))
        .filter(Submission.id == submission_id)
        .first()
    )
    if not submission:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Submission not found")
    if submission.user_id != current_user.id and not current_user.is_admin:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied")
    if submission.problem.exam_id is None and not current_user.is_admin:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You do not have access to this problem")
    if submission.problem.exam_id is not None:
        require_exam_access(db, current_user, submission.problem.exam_id)
    sanitize_submission_result_detail(db, submission, current_user)
    return submission
