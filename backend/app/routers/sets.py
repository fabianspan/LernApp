from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .. import storage
from ..ai import claude
from ..config import AI_MODE, MAX_UPLOAD_MB
from ..db import get_db
from ..models import Material, Quiz, StudySet, Summary
from ..schemas import (
    MaterialOut,
    QuizListItem,
    SetCreate,
    SetDetail,
    SetListItem,
    SetUpdate,
    SummaryListItem,
    UploadResult,
)

router = APIRouter(prefix="/api", tags=["sets"])


def get_set_or_404(db: Session, set_id: int) -> StudySet:
    study_set = db.get(StudySet, set_id)
    if study_set is None:
        raise HTTPException(404, "Lernset nicht gefunden")
    return study_set


def quiz_list_item(quiz: Quiz) -> QuizListItem:
    scores = [a.score / a.total for a in quiz.attempts if a.total]
    return QuizListItem(
        id=quiz.id,
        title=quiz.title,
        status=quiz.status,
        error=quiz.error,
        created_at=quiz.created_at,
        question_count=len(quiz.questions),
        attempt_count=len(quiz.attempts),
        best_score=max(scores) if scores else None,
    )


@router.get("/sets", response_model=list[SetListItem])
def list_sets(db: Session = Depends(get_db)):
    def count(model):
        return select(func.count()).where(model.set_id == StudySet.id).scalar_subquery()

    rows = db.execute(
        select(StudySet, count(Material), count(Summary), count(Quiz)).order_by(StudySet.id.desc())
    ).all()
    return [
        SetListItem(
            id=s.id,
            title=s.title,
            subject=s.subject,
            created_at=s.created_at,
            material_count=m,
            summary_count=su,
            quiz_count=q,
        )
        for s, m, su, q in rows
    ]


@router.post("/sets", response_model=SetDetail, status_code=201)
def create_set(body: SetCreate, db: Session = Depends(get_db)):
    study_set = StudySet(title=body.title.strip(), subject=body.subject.strip())
    db.add(study_set)
    db.commit()
    return get_set(study_set.id, db)


@router.get("/sets/{set_id}", response_model=SetDetail)
def get_set(set_id: int, db: Session = Depends(get_db)):
    s = get_set_or_404(db, set_id)
    return SetDetail(
        id=s.id,
        title=s.title,
        subject=s.subject,
        created_at=s.created_at,
        materials=[MaterialOut.model_validate(m) for m in s.materials],
        summaries=[SummaryListItem.model_validate(su) for su in s.summaries],
        quizzes=[quiz_list_item(q) for q in s.quizzes],
    )


@router.patch("/sets/{set_id}", response_model=SetDetail)
def update_set(set_id: int, body: SetUpdate, db: Session = Depends(get_db)):
    s = get_set_or_404(db, set_id)
    if body.title is not None:
        s.title = body.title.strip()
    if body.subject is not None:
        s.subject = body.subject.strip()
    db.commit()
    return get_set(set_id, db)


@router.delete("/sets/{set_id}", status_code=204)
def delete_set(set_id: int, db: Session = Depends(get_db)):
    s = get_set_or_404(db, set_id)
    if AI_MODE != "demo":
        claude.forget_uploads(s.materials)
    db.delete(s)
    db.commit()
    storage.delete_set_folder(set_id)


# --- Materials ------------------------------------------------------------------


@router.post("/sets/{set_id}/materials", response_model=UploadResult, status_code=201)
def upload_materials(set_id: int, files: list[UploadFile] = File(...), db: Session = Depends(get_db)):
    # Sync on purpose: FastAPI runs it in a worker thread, so resizing photos
    # doesn't block other requests.
    get_set_or_404(db, set_id)
    added, rejected = [], []
    limit = MAX_UPLOAD_MB * 1024 * 1024
    for upload in files:
        name = (upload.filename or "Datei").rsplit("/", 1)[-1].rsplit("\\", 1)[-1][:200]
        data = upload.file.read(limit + 1)
        if len(data) > limit:
            rejected.append(f"„{name}“ ist größer als {MAX_UPLOAD_MB} MB.")
            continue
        try:
            fields = storage.save_upload(set_id, name, data)
        except storage.UploadRejected as e:
            rejected.append(str(e))
            continue
        material = Material(set_id=set_id, **fields)
        db.add(material)
        db.commit()
        added.append(MaterialOut.model_validate(material))
    return UploadResult(added=added, rejected=rejected)


def get_material_or_404(db: Session, material_id: int) -> Material:
    material = db.get(Material, material_id)
    if material is None:
        raise HTTPException(404, "Datei nicht gefunden")
    return material


@router.get("/materials/{material_id}/file")
def material_file(material_id: int, db: Session = Depends(get_db)):
    m = get_material_or_404(db, material_id)
    return FileResponse(storage.material_path(m), media_type=m.mime_type, filename=m.filename,
                        content_disposition_type="inline")


@router.delete("/materials/{material_id}", status_code=204)
def delete_material(material_id: int, db: Session = Depends(get_db)):
    m = get_material_or_404(db, material_id)
    if AI_MODE != "demo":
        claude.forget_uploads([m])
    storage.delete_material_file(m)
    db.delete(m)
    db.commit()
