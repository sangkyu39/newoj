from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.testcase import TestCaseRead


class ProblemBase(BaseModel):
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


class ProblemUpdate(ProblemBase):
    pass


class ProblemListItem(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    time_limit_ms: int
    memory_limit_mb: int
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
