from sqlalchemy import Column, ForeignKey, Table

from app.core.database import Base


exam_user_access = Table(
    "exam_user_access",
    Base.metadata,
    Column("exam_id", ForeignKey("exams.id", ondelete="CASCADE"), primary_key=True),
    Column("user_id", ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
)
