"""Request and response shapes of the HTTP API."""

from datetime import datetime
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, PlainSerializer

SummaryStyle = Literal["kurz", "ausfuehrlich", "lernzettel"]
QuestionType = Literal["single_choice", "multiple_choice", "true_false"]
Difficulty = Literal["leicht", "mittel", "schwer", "gemischt"]


# Timestamps are stored as naive UTC; mark them as UTC for the browser.
UTCDateTime = Annotated[datetime, PlainSerializer(lambda v: v.isoformat() + "Z", when_used="json")]


class Out(BaseModel):
    model_config = ConfigDict(from_attributes=True)


# --- Lernsets -------------------------------------------------------------------


class SetCreate(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    subject: str = Field(default="", max_length=100)


class SetUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    subject: str | None = Field(default=None, max_length=100)


class SetListItem(Out):
    id: int
    title: str
    subject: str
    created_at: UTCDateTime
    material_count: int
    summary_count: int
    quiz_count: int


class MaterialOut(Out):
    id: int
    filename: str
    mime_type: str
    size_bytes: int
    page_count: int | None
    created_at: UTCDateTime


class SummaryListItem(Out):
    id: int
    style: str
    focus: str
    status: str
    error: str | None
    created_at: UTCDateTime


class QuizListItem(Out):
    id: int
    title: str
    status: str
    error: str | None
    created_at: UTCDateTime
    question_count: int
    attempt_count: int
    best_score: float | None  # 0..1


class SetDetail(Out):
    id: int
    title: str
    subject: str
    created_at: UTCDateTime
    materials: list[MaterialOut]
    summaries: list[SummaryListItem]
    quizzes: list[QuizListItem]


class UploadResult(BaseModel):
    added: list[MaterialOut]
    rejected: list[str]


# --- Summaries ------------------------------------------------------------------


class SummaryCreate(BaseModel):
    style: SummaryStyle = "ausfuehrlich"
    focus: str = Field(default="", max_length=500)
    material_ids: list[int] | None = None  # None = all materials of the Lernset


class SummaryOut(Out):
    id: int
    set_id: int
    style: str
    focus: str
    material_ids: list[int]
    status: str
    content: str
    error: str | None
    created_at: UTCDateTime
    finished_at: UTCDateTime | None


# --- Quizzes --------------------------------------------------------------------


class QuizCreate(BaseModel):
    count: int = Field(default=10, ge=3, le=30)
    types: list[QuestionType] = Field(default_factory=lambda: ["single_choice", "multiple_choice", "true_false"])
    difficulty: Difficulty = "gemischt"
    focus: str = Field(default="", max_length=500)
    material_ids: list[int] | None = None


class QuestionOut(Out):
    id: int
    position: int
    type: str
    text: str
    options: list[str]
    correct: list[int]
    explanation: str
    source_file: str
    source_page: int
    difficulty: str


class AttemptOut(Out):
    id: int
    score: int
    total: int
    wrong_question_ids: list[int]
    created_at: UTCDateTime


class QuizOut(Out):
    id: int
    set_id: int
    title: str
    settings: dict
    material_ids: list[int]
    status: str
    error: str | None
    created_at: UTCDateTime
    finished_at: UTCDateTime | None
    questions: list[QuestionOut]
    attempts: list[AttemptOut]


class AttemptCreate(BaseModel):
    score: int = Field(ge=0)
    total: int = Field(ge=1)
    wrong_question_ids: list[int] = Field(default_factory=list)
