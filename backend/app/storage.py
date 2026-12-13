"""Saving uploaded files to disk: type detection, photo normalisation, PDF page counts."""

import io
import logging
import shutil
import uuid
from pathlib import Path

from PIL import Image, ImageOps, UnidentifiedImageError
from pypdf import PdfReader

from .config import UPLOAD_DIR
from .models import Material

log = logging.getLogger("lernapp.storage")

MAX_IMAGE_SIDE = 2000  # px; Claude downsizes bigger images anyway
MAX_PDF_PAGES = 600  # Claude API limit per request


class UploadRejected(ValueError):
    """The file cannot be used; the message is shown to the user."""


def _sniff(data: bytes, filename: str) -> str:
    head = data[:16]
    if head.startswith(b"%PDF"):
        return "application/pdf"
    if head.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if head.startswith(b"\x89PNG"):
        return "image/png"
    if head.startswith(b"GIF8"):
        return "image/gif"
    if head[:4] == b"RIFF" and head[8:12] == b"WEBP":
        return "image/webp"
    if head[4:8] == b"ftyp" and head[8:12] in (b"heic", b"heix", b"mif1", b"msf1", b"hevc"):
        raise UploadRejected(
            f"„{filename}“ ist ein HEIC-Foto. Bitte als JPG hochladen "
            "(auf dem iPhone: Einstellungen → Kamera → Formate → „Maximale Kompatibilität“)."
        )
    if Path(filename).suffix.lower() in (".txt", ".md"):
        return "text/plain"
    raise UploadRejected(
        f"„{filename}“: Dateityp wird nicht unterstützt. Erlaubt sind PDF, Fotos (JPG, PNG, WEBP) und Text (.txt, .md)."
    )


def _normalise_image(data: bytes, filename: str) -> bytes:
    """Rotate per EXIF, shrink to MAX_IMAGE_SIDE, flatten transparency, save as JPEG."""
    try:
        img = Image.open(io.BytesIO(data))
        img = ImageOps.exif_transpose(img)
    except (UnidentifiedImageError, OSError) as e:
        raise UploadRejected(f"„{filename}“ konnte nicht als Bild gelesen werden.") from e
    if img.mode in ("RGBA", "LA", "P"):
        img = img.convert("RGBA")
        background = Image.new("RGB", img.size, "white")
        background.paste(img, mask=img.getchannel("A"))
        img = background
    elif img.mode != "RGB":
        img = img.convert("RGB")
    img.thumbnail((MAX_IMAGE_SIDE, MAX_IMAGE_SIDE))
    out = io.BytesIO()
    img.save(out, "JPEG", quality=88, optimize=True)
    return out.getvalue()


def _pdf_pages(data: bytes, filename: str) -> int | None:
    """Page count, or None if pypdf can't parse the file (Claude is often more forgiving)."""
    try:
        reader = PdfReader(io.BytesIO(data))
        if reader.is_encrypted:
            raise UploadRejected(f"„{filename}“ ist passwortgeschützt. Bitte eine ungeschützte Version hochladen.")
        pages = len(reader.pages)
    except UploadRejected:
        raise
    except Exception:  # noqa: BLE001 - pypdf raises many types for unusual files
        log.warning("could not read page count of %s", filename)
        return None
    if pages > MAX_PDF_PAGES:
        raise UploadRejected(f"„{filename}“ hat {pages} Seiten; erlaubt sind höchstens {MAX_PDF_PAGES}.")
    return pages


def save_upload(set_id: int, filename: str, data: bytes) -> dict:
    """Validate and store one upload. Returns the fields for a new Material row."""
    if not data:
        raise UploadRejected(f"„{filename}“ ist leer.")
    mime = _sniff(data, filename)
    page_count = None
    if mime.startswith("image/"):
        data = _normalise_image(data, filename)
        mime = "image/jpeg"
        ext = ".jpg"
        if not filename.lower().endswith((".jpg", ".jpeg")):
            filename = f"{Path(filename).stem}.jpg"
    elif mime == "application/pdf":
        page_count = _pdf_pages(data, filename)
        ext = ".pdf"
    else:
        data = data.decode("utf-8", errors="replace").encode("utf-8")
        ext = ".txt"

    folder = UPLOAD_DIR / str(set_id)
    folder.mkdir(parents=True, exist_ok=True)
    stored_name = f"{uuid.uuid4().hex}{ext}"
    (folder / stored_name).write_bytes(data)
    return {
        "filename": filename,
        "stored_name": stored_name,
        "mime_type": mime,
        "size_bytes": len(data),
        "page_count": page_count,
    }


def material_path(material: Material) -> Path:
    return UPLOAD_DIR / str(material.set_id) / material.stored_name


def delete_material_file(material: Material) -> None:
    material_path(material).unlink(missing_ok=True)


def delete_set_folder(set_id: int) -> None:
    shutil.rmtree(UPLOAD_DIR / str(set_id), ignore_errors=True)
