"""Calls to the Claude API: upload materials, stream summaries, generate quizzes."""

import json
from collections.abc import Callable
from datetime import timedelta

import anthropic
from sqlalchemy.orm import Session

from .. import storage
from ..config import CLAUDE_EFFORT, CLAUDE_FILE_TTL_DAYS, CLAUDE_MODEL
from ..db import utcnow
from ..models import Material
from .prompts import QUIZ_SCHEMA, SYSTEM_PROMPT

# Server-side fallback: if the model declines a request for policy reasons, the API
# retries it on a fallback model inside the same call instead of just stopping.
BETAS = ["server-side-fallback-2026-07-01"]
MAX_TOKENS = 64000  # streaming, so a high ceiling is safe; billed only for what is used

_client: anthropic.Anthropic | None = None


class GenerationError(RuntimeError):
    """A generation failed; the message is shown to the user."""


def client() -> anthropic.Anthropic:
    # Credentials come from ANTHROPIC_API_KEY or an `ant auth login` profile.
    global _client
    if _client is None:
        _client = anthropic.Anthropic(max_retries=3)
    return _client


def _ensure_uploaded(db: Session, material: Material) -> str:
    """Upload a PDF/photo to the Files API once and reuse the file_id until it expires."""
    now = utcnow()
    if (
        material.claude_file_id
        and material.claude_file_expires_at
        and material.claude_file_expires_at > now + timedelta(hours=2)
    ):
        return material.claude_file_id
    ttl = CLAUDE_FILE_TTL_DAYS * 86400
    data = storage.material_path(material).read_bytes()
    uploaded = client().files.upload(
        file=(material.filename, data, material.mime_type),
        expires_in_seconds=ttl,
    )
    material.claude_file_id = uploaded.id
    material.claude_file_expires_at = now + timedelta(seconds=ttl)
    db.commit()
    return uploaded.id


def forget_uploads(materials: list[Material]) -> None:
    """Delete our copies at Anthropic. Best effort: they expire on their own anyway."""
    for m in materials:
        if not m.claude_file_id:
            continue
        try:
            client().files.delete(m.claude_file_id)
        except Exception:  # noqa: BLE001
            pass


def material_blocks(db: Session, materials: list[Material]) -> list[dict]:
    """Content blocks for the materials, each labelled so Claude can cite file names."""
    blocks: list[dict] = []
    for i, m in enumerate(materials, start=1):
        label = f"[Material {i}: {m.filename}]"
        if m.page_count:
            label += f" ({m.page_count} Seiten)"
        blocks.append({"type": "text", "text": label})
        if m.mime_type == "application/pdf":
            blocks.append(
                {
                    "type": "document",
                    "source": {"type": "file", "file_id": _ensure_uploaded(db, m)},
                    "title": m.filename,
                }
            )
        elif m.mime_type.startswith("image/"):
            blocks.append({"type": "image", "source": {"type": "file", "file_id": _ensure_uploaded(db, m)}})
        else:
            text = storage.material_path(m).read_text(encoding="utf-8", errors="replace")
            blocks.append(
                {
                    "type": "document",
                    "source": {"type": "text", "media_type": "text/plain", "data": text},
                    "title": m.filename,
                }
            )
    # Cache everything up to here (system prompt + materials): further summaries or
    # quizzes on the same Lernset within a few minutes read it at a fraction of the price.
    blocks[-1]["cache_control"] = {"type": "ephemeral"}
    return blocks


def _check_stop(message) -> None:
    if message.stop_reason == "refusal":
        raise GenerationError("Die KI hat diese Anfrage abgelehnt. Bitte andere Materialien versuchen.")


def stream_summary(blocks: list[dict], instruction: str, on_text: Callable[[str], None]) -> bool:
    """Stream a Markdown summary. Returns True if it was cut off at the length limit."""
    with client().beta.messages.stream(
        model=CLAUDE_MODEL,
        max_tokens=MAX_TOKENS,
        betas=BETAS,
        fallbacks="default",
        system=SYSTEM_PROMPT,
        output_config={"effort": CLAUDE_EFFORT},
        messages=[{"role": "user", "content": [*blocks, {"type": "text", "text": instruction}]}],
    ) as stream:
        for text in stream.text_stream:
            on_text(text)
        final = stream.get_final_message()
    _check_stop(final)
    return final.stop_reason == "max_tokens"


def generate_quiz(blocks: list[dict], instruction: str) -> dict:
    """Generate a quiz as JSON that matches QUIZ_SCHEMA (enforced by structured outputs)."""
    with client().beta.messages.stream(
        model=CLAUDE_MODEL,
        max_tokens=MAX_TOKENS,
        betas=BETAS,
        fallbacks="default",
        system=SYSTEM_PROMPT,
        output_config={
            "effort": CLAUDE_EFFORT,
            "format": {"type": "json_schema", "schema": QUIZ_SCHEMA},
        },
        messages=[{"role": "user", "content": [*blocks, {"type": "text", "text": instruction}]}],
    ) as stream:
        final = stream.get_final_message()
    _check_stop(final)
    if final.stop_reason == "max_tokens":
        raise GenerationError("Das Quiz wurde zu lang. Bitte weniger Fragen wählen.")
    text = "".join(b.text for b in final.content if b.type == "text")
    try:
        return json.loads(text)
    except json.JSONDecodeError as e:
        raise GenerationError("Die Antwort der KI war unvollständig. Bitte nochmal versuchen.") from e


def friendly_error(e: Exception) -> str:
    """Turn an exception into a short German message for the UI."""
    if isinstance(e, GenerationError):
        return str(e)
    if isinstance(e, anthropic.AuthenticationError) or "authentication" in str(e).lower() or (
        isinstance(e, anthropic.CredentialsError)
    ):
        return (
            "Keine gültigen Claude-Zugangsdaten. Im Terminal `ant auth login` ausführen oder "
            "ANTHROPIC_API_KEY in backend/.env eintragen (siehe README), dann das Backend neu starten."
        )
    if isinstance(e, anthropic.PermissionDeniedError):
        return "Kein Zugriff auf die Claude API (Berechtigungen oder Guthaben prüfen)."
    if isinstance(e, anthropic.RateLimitError):
        return "Gerade zu viele Anfragen an die KI. Bitte in einer Minute nochmal versuchen."
    if isinstance(e, anthropic.BadRequestError):
        return f"Die KI konnte die Anfrage nicht verarbeiten: {e.message}"
    if isinstance(e, anthropic.APIConnectionError):
        return "Keine Verbindung zur KI. Internetverbindung prüfen."
    if isinstance(e, anthropic.APIStatusError):
        return f"Fehler bei der KI ({e.status_code}). Bitte später nochmal versuchen."
    return f"Unerwarteter Fehler: {e}"
