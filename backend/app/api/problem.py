from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session, selectinload

from app.api.deps import get_current_admin_user
from app.core.database import get_db
from app.models.problem import Problem
from app.models.user import User
from app.schemas.problem import ProblemCreate, ProblemListItem, ProblemRead, ProblemUpdate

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


@router.get("", response_model=list[ProblemListItem])
def list_problems(db: Session = Depends(get_db)) -> list[Problem]:
    return db.query(Problem).order_by(Problem.id.desc()).all()


@router.get("/{problem_id}", response_model=ProblemRead)
def get_problem(problem_id: int, db: Session = Depends(get_db)) -> Problem:
    problem = (
        db.query(Problem)
        .options(selectinload(Problem.testcases))
        .filter(Problem.id == problem_id)
        .first()
    )
    if not problem:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Problem not found")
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

    for field, value in payload.model_dump().items():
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
