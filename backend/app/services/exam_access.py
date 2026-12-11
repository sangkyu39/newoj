from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.models.exam import Exam
from app.models.user import User


def user_can_access_exam(db: Session, user: User | None, exam_id: int) -> bool:
    if user is None:
        return False
    if user.is_admin:
        return True
    return (
        db.query(Exam.id)
        .filter(Exam.id == exam_id, Exam.is_public.is_(True))
        .first()
        is not None
    )


def require_exam_access(db: Session, user: User | None, exam_id: int) -> None:
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Login required to access this exam")
    if not user_can_access_exam(db, user, exam_id):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You do not have access to this exam")
