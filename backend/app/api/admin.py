from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session, joinedload

from app.api.deps import get_current_admin_user
from app.core.database import get_db
from app.models.problem import Problem
from app.core.security import hash_password
from app.models.submission import Submission, SubmissionStatus
from app.models.user import User
from app.schemas.auth import UserAdminUpdate, UserRead
from app.schemas.submission import SubmissionListResponse, SubmissionRead
from app.tasks.judge_tasks import judge_submission_task

router = APIRouter(prefix="/admin", tags=["admin"])


@router.get("/users", response_model=list[UserRead])
def list_users(
    db: Session = Depends(get_db),
    _: User = Depends(get_current_admin_user),
) -> list[User]:
    return db.query(User).order_by(User.id.asc()).all()


@router.get("/users/{user_id}", response_model=UserRead)
def get_user(
    user_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_admin_user),
) -> User:
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    return user


@router.put("/users/{user_id}", response_model=UserRead)
def update_user(
    user_id: int,
    payload: UserAdminUpdate,
    db: Session = Depends(get_db),
    current_admin: User = Depends(get_current_admin_user),
) -> User:
    username = payload.username.strip()
    nickname = payload.nickname.strip()

    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")

    duplicate = db.query(User).filter(User.username == username, User.id != user_id).first()
    if duplicate:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Username already taken")

    user.username = username
    user.nickname = nickname
    user.email = f"{username}@oj.local"
    user.is_admin = payload.is_admin
    if payload.password:
        user.password_hash = hash_password(payload.password)

    if user.id == current_admin.id and not payload.is_admin:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="You cannot remove your own admin role")

    db.add(user)
    db.commit()
    db.refresh(user)
    return user


@router.delete("/users/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_user(
    user_id: int,
    db: Session = Depends(get_db),
    current_admin: User = Depends(get_current_admin_user),
) -> None:
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    if user.id == current_admin.id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="You cannot delete your own account")

    db.delete(user)
    db.commit()


@router.get("/submissions", response_model=SubmissionListResponse)
def list_all_submissions(
    problem_id: int | None = Query(default=None),
    user_id: int | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_admin_user),
) -> SubmissionListResponse:
    query = db.query(Submission)

    if problem_id is not None:
        query = query.filter(Submission.problem_id == problem_id)
    if user_id is not None:
        query = query.filter(Submission.user_id == user_id)

    total = query.count()
    items = (
        query.options(joinedload(Submission.problem), joinedload(Submission.user))
        .order_by(Submission.id.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )
    return SubmissionListResponse(items=items, total=total, page=page, page_size=page_size)


@router.get("/problems", response_model=list[dict[str, int | str]])
def list_problem_options(
    db: Session = Depends(get_db),
    _: User = Depends(get_current_admin_user),
) -> list[dict[str, int | str]]:
    problems = db.query(Problem).order_by(Problem.id.asc()).all()
    return [{"id": problem.id, "title": problem.title} for problem in problems]


@router.delete("/submissions/{submission_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_submission(
    submission_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_admin_user),
) -> None:
    submission = db.query(Submission).filter(Submission.id == submission_id).first()
    if not submission:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Submission not found")

    db.delete(submission)
    db.commit()


@router.post("/submissions/{submission_id}/rejudge", response_model=SubmissionRead)
def rejudge_submission(
    submission_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_admin_user),
) -> Submission:
    submission = (
        db.query(Submission)
        .options(joinedload(Submission.problem), joinedload(Submission.user))
        .filter(Submission.id == submission_id)
        .first()
    )
    if not submission:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Submission not found")

    submission.status = SubmissionStatus.pending
    submission.result_detail = "Requeued for judging"
    submission.execution_time_ms = None
    submission.memory_used_kb = None
    submission.passed_testcases = 0
    submission.total_testcases = 0
    submission.score = 0
    db.add(submission)
    db.commit()
    db.refresh(submission)

    judge_submission_task.delay(submission.id)
    return submission
