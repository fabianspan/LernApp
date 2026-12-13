"""Background jobs that generate summaries and quizzes.

They run after the HTTP request returns; the frontend polls the summary/quiz until
its status is "done" or "error". That way generation keeps going if a phone locks its
screen or the user switches pages.
"""

import logging
import random
import time

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from .ai import claude, demo
from .ai.prompts import quiz_instruction, summary_instruction
from .config import AI_MODE
from .db import SessionLocal, utcnow
from .models import DONE, ERROR, PENDING, RUNNING, Material, Question, Quiz, Summary

log = logging.getLogger("lernapp.jobs")


def _load_materials(db: Session, set_id: int, ids: list[int]) -> list[Material]:
    rows = db.scalars(select(Material).where(Material.set_id == set_id, Material.id.in_(ids))).all()
    by_id = {m.id: m for m in rows}
    return [by_id[i] for i in ids if i in by_id]


def run_summary(summary_id: int) -> None:
    db = SessionLocal()
    try:
        summary = db.get(Summary, summary_id)
        if summary is None:
            return
        materials = _load_materials(db, summary.set_id, summary.material_ids)
        if not materials:
            raise claude.GenerationError("Die ausgewählten Materialien gibt es nicht mehr.")
        summary.status = RUNNING
        db.commit()

        parts: list[str] = []
        last_flush = time.monotonic()

        def on_text(chunk: str) -> None:
            nonlocal last_flush
            parts.append(chunk)
            if time.monotonic() - last_flush > 0.4:
                summary.content = "".join(parts)
                db.commit()
                last_flush = time.monotonic()

        if AI_MODE == "demo":
            truncated = demo.stream_summary(materials, on_text)
        else:
            blocks = claude.material_blocks(db, materials)
            truncated = claude.stream_summary(blocks, summary_instruction(summary.style, summary.focus), on_text)

        content = "".join(parts)
        if truncated:
            content += "\n\n*(Die Zusammenfassung wurde wegen ihrer Länge abgeschnitten.)*"
        summary.content = content
        summary.status = DONE
        summary.finished_at = utcnow()
        db.commit()
    except Exception as e:  # noqa: BLE001
        log.exception("summary %s failed", summary_id)
        _mark_failed(db, Summary, summary_id, claude.friendly_error(e))
    finally:
        db.close()


def _shuffle_options(q: dict) -> dict:
    """Shuffle answer options in code: models tend to put the right answer in the same spot."""
    if q["type"] == "true_false":
        return q
    order = list(range(len(q["options"])))
    random.shuffle(order)
    q["options"] = [q["options"][i] for i in order]
    q["correct"] = sorted(order.index(i) for i in q["correct"])
    return q


def _clean_questions(raw: list[dict], allowed_types: list[str]) -> list[dict]:
    """Drop malformed questions instead of failing the whole quiz."""
    clean = []
    for q in raw:
        text = str(q.get("question", "")).strip()
        options = [str(o).strip() for o in q.get("options", []) if str(o).strip()]
        qtype = q.get("type")
        correct = sorted(
            {i for i in q.get("correct_indices", []) if isinstance(i, int) and 0 <= i < len(options)}
        )
        if not text or len(options) < 2 or not correct or qtype not in allowed_types:
            continue
        if qtype == "true_false" and len(options) != 2:
            continue
        if qtype in ("single_choice", "true_false") and len(correct) != 1:
            continue
        if qtype == "multiple_choice" and len(correct) == 1:
            qtype = "single_choice"
        clean.append(
            _shuffle_options(
                {
                    "type": qtype,
                    "text": text,
                    "options": options,
                    "correct": correct,
                    "explanation": str(q.get("explanation", "")).strip(),
                    "source_file": str(q.get("source_file", "")).strip(),
                    "source_page": max(0, int(q.get("source_page", 0) or 0)),
                    "difficulty": q.get("difficulty", "mittel"),
                }
            )
        )
    return clean


def run_quiz(quiz_id: int) -> None:
    db = SessionLocal()
    try:
        quiz = db.get(Quiz, quiz_id)
        if quiz is None:
            return
        materials = _load_materials(db, quiz.set_id, quiz.material_ids)
        if not materials:
            raise claude.GenerationError("Die ausgewählten Materialien gibt es nicht mehr.")
        quiz.status = RUNNING
        db.commit()

        s = quiz.settings
        if AI_MODE == "demo":
            result = demo.generate_quiz(materials, s["count"], s["types"])
        else:
            blocks = claude.material_blocks(db, materials)
            result = claude.generate_quiz(
                blocks, quiz_instruction(s["count"], s["types"], s["difficulty"], s.get("focus", ""))
            )

        questions = _clean_questions(result.get("questions", []), s["types"])
        if not questions:
            raise claude.GenerationError("Die KI hat keine brauchbaren Fragen geliefert. Bitte nochmal versuchen.")
        for pos, q in enumerate(questions):
            db.add(Question(quiz_id=quiz.id, position=pos, **q))
        quiz.title = quiz.title or str(result.get("title", "")).strip()[:200] or "Quiz"
        quiz.status = DONE
        quiz.finished_at = utcnow()
        db.commit()
    except Exception as e:  # noqa: BLE001
        log.exception("quiz %s failed", quiz_id)
        _mark_failed(db, Quiz, quiz_id, claude.friendly_error(e))
    finally:
        db.close()


def _mark_failed(db: Session, model, row_id: int, message: str) -> None:
    try:
        db.rollback()
        db.execute(update(model).where(model.id == row_id).values(status=ERROR, error=message, finished_at=utcnow()))
        db.commit()
    except Exception:  # noqa: BLE001 - row may have been deleted meanwhile
        log.exception("could not mark %s %s as failed", model.__name__, row_id)


def fail_interrupted_jobs() -> None:
    """On startup: jobs that were running when the server stopped will never finish."""
    with SessionLocal() as db:
        for model in (Summary, Quiz):
            db.execute(
                update(model)
                .where(model.status.in_([PENDING, RUNNING]))
                .values(status=ERROR, error="Abgebrochen, weil der Server neu gestartet wurde.")
            )
        db.commit()
