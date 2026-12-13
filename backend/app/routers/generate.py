"""Summaries and quizzes: start a generation job, read its result, record practice rounds."""

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from sqlalchemy.orm import Session

from .. import jobs
from ..db import get_db
from ..models import Attempt, Quiz, StudySet, Summary
from ..schemas import AttemptCreate, AttemptOut, QuizCreate, QuizOut, SummaryCreate, SummaryOut
from .sets import get_set_or_404

router = APIRouter(prefix="/api", tags=["generate"])


def _pick_materials(study_set: StudySet, requested: list[int] | None) -> list[int]:
    available = [m.id for m in study_set.materials]
    ids = available if requested is None else [i for i in requested if i in available]
    if not ids:
        raise HTTPException(400, "Bitte zuerst Unterlagen hochladen oder auswählen.")
    return ids


# --- Summaries ------------------------------------------------------------------


@router.post("/sets/{set_id}/summaries", response_model=SummaryOut, status_code=202)
def create_summary(set_id: int, body: SummaryCreate, background: BackgroundTasks, db: Session = Depends(get_db)):
    study_set = get_set_or_404(db, set_id)
    summary = Summary(
        set_id=set_id,
        style=body.style,
        focus=body.focus.strip(),
        material_ids=_pick_materials(study_set, body.material_ids),
    )
    db.add(summary)
    db.commit()
    background.add_task(jobs.run_summary, summary.id)
    return summary


@router.get("/summaries/{summary_id}", response_model=SummaryOut)
def get_summary(summary_id: int, db: Session = Depends(get_db)):
    summary = db.get(Summary, summary_id)
    if summary is None:
        raise HTTPException(404, "Zusammenfassung nicht gefunden")
    return summary


@router.delete("/summaries/{summary_id}", status_code=204)
def delete_summary(summary_id: int, db: Session = Depends(get_db)):
    summary = db.get(Summary, summary_id)
    if summary is not None:
        db.delete(summary)
        db.commit()


# --- Quizzes --------------------------------------------------------------------


@router.post("/sets/{set_id}/quizzes", response_model=QuizOut, status_code=202)
def create_quiz(set_id: int, body: QuizCreate, background: BackgroundTasks, db: Session = Depends(get_db)):
    study_set = get_set_or_404(db, set_id)
    if not body.types:
        raise HTTPException(400, "Bitte mindestens einen Fragetyp wählen.")
    quiz = Quiz(
        set_id=set_id,
        settings={
            "count": body.count,
            "types": list(dict.fromkeys(body.types)),
            "difficulty": body.difficulty,
            "focus": body.focus.strip(),
        },
        material_ids=_pick_materials(study_set, body.material_ids),
    )
    db.add(quiz)
    db.commit()
    background.add_task(jobs.run_quiz, quiz.id)
    return quiz


def _get_quiz_or_404(db: Session, quiz_id: int) -> Quiz:
    quiz = db.get(Quiz, quiz_id)
    if quiz is None:
        raise HTTPException(404, "Quiz nicht gefunden")
    return quiz


@router.get("/quizzes/{quiz_id}", response_model=QuizOut)
def get_quiz(quiz_id: int, db: Session = Depends(get_db)):
    return _get_quiz_or_404(db, quiz_id)


@router.delete("/quizzes/{quiz_id}", status_code=204)
def delete_quiz(quiz_id: int, db: Session = Depends(get_db)):
    quiz = db.get(Quiz, quiz_id)
    if quiz is not None:
        db.delete(quiz)
        db.commit()


@router.post("/quizzes/{quiz_id}/attempts", response_model=AttemptOut, status_code=201)
def record_attempt(quiz_id: int, body: AttemptCreate, db: Session = Depends(get_db)):
    _get_quiz_or_404(db, quiz_id)
    attempt = Attempt(
        quiz_id=quiz_id,
        score=min(body.score, body.total),
        total=body.total,
        wrong_question_ids=body.wrong_question_ids,
    )
    db.add(attempt)
    db.commit()
    return attempt
