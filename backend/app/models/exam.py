from datetime import datetime

from sqlalchemy import Boolean, DateTime, Integer, String, Text, func, false
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.exam_access import exam_user_access


class Exam(Base):
    __tablename__ = "exams"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String(255), nullable=False, index=True)
    description: Mapped[str] = mapped_column(Text, nullable=True)
    is_public: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default=false())
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    problems = relationship("Problem", back_populates="exam", cascade="all, delete-orphan")
    visible_users = relationship("User", secondary=exam_user_access, back_populates="visible_exams")
