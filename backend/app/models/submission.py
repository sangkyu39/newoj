from datetime import datetime
from enum import Enum

from sqlalchemy import DateTime, Enum as SqlEnum, ForeignKey, Integer, Text, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


class SubmissionLanguage(str, Enum):
    python = "python"
    c = "c"


class SubmissionStatus(str, Enum):
    pending = "pending"
    judging = "judging"
    accepted = "accepted"
    wrong_answer = "wrong_answer"
    compile_error = "compile_error"
    runtime_error = "runtime_error"
    time_limit_exceeded = "time_limit_exceeded"
    memory_limit_exceeded = "memory_limit_exceeded"
    system_error = "system_error"


class Submission(Base):
    __tablename__ = "submissions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    problem_id: Mapped[int] = mapped_column(ForeignKey("problems.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    language: Mapped[SubmissionLanguage] = mapped_column(SqlEnum(SubmissionLanguage, name="submission_language"), nullable=False)
    source_code: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[SubmissionStatus] = mapped_column(
        SqlEnum(SubmissionStatus, name="submission_status"),
        nullable=False,
        default=SubmissionStatus.pending,
    )
    result_detail: Mapped[str | None] = mapped_column(Text, nullable=True)
    execution_time_ms: Mapped[int | None] = mapped_column(Integer, nullable=True)
    memory_used_kb: Mapped[int | None] = mapped_column(Integer, nullable=True)
    passed_testcases: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    total_testcases: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    score: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )

    problem = relationship("Problem", back_populates="submissions")
    user = relationship("User", back_populates="submissions")

    @property
    def problem_title(self) -> str | None:
        return self.problem.title if self.problem else None

    @property
    def exam_id(self) -> int | None:
        return self.problem.exam_id if self.problem else None

    @property
    def username(self) -> str | None:
        return self.user.username if self.user else None

    @property
    def user_nickname(self) -> str | None:
        return self.user.nickname if self.user else None
