from datetime import datetime

from pydantic import BaseModel, ConfigDict


class TestCaseBase(BaseModel):
    input_data: str
    output_data: str
    is_public: bool = False


class TestCaseCreate(TestCaseBase):
    pass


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
