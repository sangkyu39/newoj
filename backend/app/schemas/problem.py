from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.testcase import TestCaseRead


class ProblemBase(BaseModel):
    exam_id: int | None = Field(default=None, ge=1)
    display_order: int = Field(default=0, ge=0, le=1_000_000)
    title: str = Field(..., max_length=255)
    description: str = Field(..., max_length=100_000)
    input_description: str = Field(..., max_length=50_000)
    output_description: str = Field(..., max_length=50_000)
    time_limit_ms: int = Field(default=2000, ge=100, le=10000)
    memory_limit_mb: int = Field(default=256, ge=16, le=1024)
    sample_input: str = Field(..., max_length=20_000)
    sample_output: str = Field(..., max_length=20_000)


class ProblemCreate(ProblemBase):
    pass


class ProblemUpdate(BaseModel):
    exam_id: int | None = Field(default=None, ge=1)
    display_order: int | None = Field(default=None, ge=0, le=1_000_000)
    title: str | None = Field(default=None, max_length=255)
    description: str | None = Field(default=None, max_length=100_000)
    input_description: str | None = Field(default=None, max_length=50_000)
    output_description: str | None = Field(default=None, max_length=50_000)
    time_limit_ms: int | None = Field(default=None, ge=100, le=10000)
    memory_limit_mb: int | None = Field(default=None, ge=16, le=1024)
    sample_input: str | None = Field(default=None, max_length=20_000)
    sample_output: str | None = Field(default=None, max_length=20_000)


class ProblemListItem(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    exam_id: int | None
    display_order: int
    title: str
    time_limit_ms: int
    memory_limit_mb: int
    current_score: int = 0
    created_at: datetime


class ProblemRead(ProblemBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    created_at: datetime
    testcases: list[TestCaseRead] = []


class ProblemListResponse(BaseModel):
    items: list[ProblemListItem]
    total: int
    page: int
    page_size: int
