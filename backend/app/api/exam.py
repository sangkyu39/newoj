from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_admin_user, get_optional_current_user
from app.core.database import get_db
from app.models.exam import Exam
from app.models.user import User
from app.schemas.exam import ExamCreate, ExamListResponse, ExamRead, ExamUpdate, ExamVisibilityBatchUpdate
from app.services.exam_access import user_can_access_exam

router = APIRouter(prefix="/exams", tags=["exams"])


@router.post("", response_model=ExamRead, status_code=status.HTTP_201_CREATED)
def create_exam(
    payload: ExamCreate,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_admin_user),
) -> Exam:
    exam = Exam(**payload.model_dump())
    db.add(exam)
    db.commit()
    db.refresh(exam)
    return exam


@router.get("", response_model=ExamListResponse)
def list_exams(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_optional_current_user),
) -> ExamListResponse:
    query = db.query(Exam)
    if not current_user:
        query = query.filter(False)
    elif not current_user.is_admin:
        query = query.filter(Exam.is_public.is_(True))
    total = query.count()
    items = (
        query.order_by(Exam.created_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )
    return ExamListResponse(items=items, total=total, page=page, page_size=page_size)


@router.put("/visibility", response_model=list[ExamRead])
def update_exam_visibility(
    payload: ExamVisibilityBatchUpdate,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_admin_user),
) -> list[Exam]:
    changes = {item.exam_id: item.is_public for item in payload.items}
    if len(changes) != len(payload.items):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Duplicate exam IDs")

    exams = db.query(Exam).filter(Exam.id.in_(changes)).order_by(Exam.id.asc()).all()
    if len(exams) != len(changes):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="One or more exams were not found")

    for exam in exams:
        exam.is_public = changes[exam.id]
    db.commit()
    return exams


@router.get("/{exam_id}", response_model=ExamRead)
def get_exam(
    exam_id: int,
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_optional_current_user),
) -> Exam:
    exam = db.query(Exam).filter(Exam.id == exam_id).first()
    if not exam:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Exam not found")
    if not user_can_access_exam(db, current_user, exam_id):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You do not have access to this exam")
    return exam


@router.put("/{exam_id}", response_model=ExamRead)
def update_exam(
    exam_id: int,
    payload: ExamUpdate,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_admin_user),
) -> Exam:
    exam = db.query(Exam).filter(Exam.id == exam_id).first()
    if not exam:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Exam not found")

    for field, value in payload.model_dump().items():
        setattr(exam, field, value)

    db.add(exam)
    db.commit()
    db.refresh(exam)
    return exam


@router.delete("/{exam_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_exam(
    exam_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_admin_user),
):
    exam = db.query(Exam).filter(Exam.id == exam_id).first()
    if not exam:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Exam not found")
    db.delete(exam)
    db.commit()
