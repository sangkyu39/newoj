from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import and_, func
from sqlalchemy.orm import Session, selectinload

from app.api.deps import get_current_admin_user, get_optional_current_user
from app.core.database import get_db
from app.models.problem import Problem
from app.models.submission import Submission
from app.models.user import User
from app.schemas.problem import ProblemCreate, ProblemListItem, ProblemListResponse, ProblemRead, ProblemUpdate
from app.services.exam_access import require_exam_access

router = APIRouter(prefix="/problems", tags=["problems"])


@router.post("", response_model=ProblemRead, status_code=status.HTTP_201_CREATED)
def create_problem(
    payload: ProblemCreate,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_admin_user),
) -> Problem:
    problem = Problem(**payload.model_dump())
    db.add(problem)
    db.commit()
    db.refresh(problem)
    return problem


@router.get("", response_model=ProblemListResponse)
def list_problems(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    exam_id: int | None = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_optional_current_user),
) -> ProblemListResponse:
    query = db.query(Problem)
    score_user_id = current_user.id if current_user else -1

    if exam_id is not None:
        require_exam_access(db, current_user, exam_id)
        query = query.filter(Problem.exam_id == exam_id)
    elif not current_user or not current_user.is_admin:
        query = query.filter(False)

    total = query.count()
    rows = (
        query.outerjoin(
            Submission,
            and_(
                Submission.problem_id == Problem.id,
                Submission.user_id == score_user_id,
            ),
        )
        .with_entities(Problem, func.coalesce(func.max(Submission.score), 0).label("current_score"))
        .group_by(Problem.id)
        .order_by(Problem.display_order.asc(), Problem.id.asc())
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )

    items = [
        ProblemListItem(
            id=problem.id,
            exam_id=problem.exam_id,
            display_order=problem.display_order,
            title=problem.title,
            time_limit_ms=problem.time_limit_ms,
            memory_limit_mb=problem.memory_limit_mb,
            current_score=current_score,
            created_at=problem.created_at,
        )
        for problem, current_score in rows
    ]
    return ProblemListResponse(items=items, total=total, page=page, page_size=page_size)


@router.get("/{problem_id}", response_model=ProblemRead)
def get_problem(
    problem_id: int,
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_optional_current_user),
) -> Problem:
    problem = (
        db.query(Problem)
        .options(selectinload(Problem.testcases))
        .filter(Problem.id == problem_id)
        .first()
    )
    if not problem:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Problem not found")
    if problem.exam_id is None and (not current_user or not current_user.is_admin):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You do not have access to this problem")
    if problem.exam_id is not None:
        require_exam_access(db, current_user, problem.exam_id)
    problem.testcases = [testcase for testcase in problem.testcases if testcase.is_public]
    return problem


@router.put("/{problem_id}", response_model=ProblemRead)
def update_problem(
    problem_id: int,
    payload: ProblemUpdate,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_admin_user),
) -> Problem:
    problem = db.query(Problem).filter(Problem.id == problem_id).first()
    if not problem:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Problem not found")

    for field, value in payload.model_dump(exclude_none=True).items():
        setattr(problem, field, value)

    db.add(problem)
    db.commit()
    db.refresh(problem)
    problem.testcases = [testcase for testcase in problem.testcases if testcase.is_public]
    return problem


@router.delete("/{problem_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_problem(
    problem_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_admin_user),
) -> None:
    problem = db.query(Problem).filter(Problem.id == problem_id).first()
    if not problem:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Problem not found")

    db.delete(problem)
    db.commit()
