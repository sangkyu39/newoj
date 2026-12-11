from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class TestCaseBase(BaseModel):
    input_data: str = Field(..., max_length=20_000)
    output_data: str = Field(..., max_length=20_000)
    is_public: bool = False


class TestCaseCreate(TestCaseBase):
    pass


class TestCaseUpdate(BaseModel):
    input_data: str | None = Field(default=None, max_length=20_000)
    output_data: str | None = Field(default=None, max_length=20_000)
    is_public: bool | None = None


class TestCaseBulkCreateItem(TestCaseBase):
    case_name: str | None = None


class TestCaseRead(TestCaseBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    problem_id: int
    created_at: datetime


class TestCaseBulkCreateResult(BaseModel):
    created_count: int
    items: list[TestCaseRead]
