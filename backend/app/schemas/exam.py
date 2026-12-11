from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class ExamBase(BaseModel):
    name: str = Field(..., max_length=255)
    description: str | None = Field(default=None, max_length=10_000)


class ExamCreate(ExamBase):
    pass


class ExamUpdate(ExamBase):
    pass


class ExamRead(ExamBase):
    model_config = ConfigDict(from_attributes=True)

    is_public: bool
    id: int
    created_at: datetime


class ExamListItem(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    is_public: bool
    id: int
    name: str
    created_at: datetime


class ExamListResponse(BaseModel):
    items: list[ExamListItem]
    total: int
    page: int
    page_size: int


class ExamVisibilityUpdate(BaseModel):
    exam_id: int = Field(gt=0)
    is_public: bool


class ExamVisibilityBatchUpdate(BaseModel):
    items: list[ExamVisibilityUpdate] = Field(min_length=1, max_length=10_000)
