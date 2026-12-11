from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

from app.models.submission import SubmissionLanguage, SubmissionStatus


class SubmissionCreate(BaseModel):
    problem_id: int
    language: SubmissionLanguage
    source_code: str = Field(..., min_length=1, max_length=100_000)


class SubmissionRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    problem_id: int
    exam_id: int | None = None
    problem_title: str | None = None
    user_id: int
    username: str | None = None
    user_nickname: str | None = None
    language: SubmissionLanguage
    source_code: str
    status: SubmissionStatus
    result_detail: str | None
    execution_time_ms: int | None
    memory_used_kb: int | None
    passed_testcases: int
    total_testcases: int
    score: int
    created_at: datetime
    updated_at: datetime


class SubmissionListResponse(BaseModel):
    items: list[SubmissionRead]
    total: int
    page: int
    page_size: int
