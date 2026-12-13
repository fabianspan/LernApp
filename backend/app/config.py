"""App settings, read from environment variables (and backend/.env if present)."""

import os
from pathlib import Path

from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parent.parent
PROJECT_DIR = BACKEND_DIR.parent

load_dotenv(BACKEND_DIR / ".env")

# "claude" calls the Claude API. "demo" returns canned example content so the
# app can be tried without an API account (nothing is read from the uploads).
AI_MODE = os.getenv("AI_MODE", "claude").strip().lower()

CLAUDE_MODEL = os.getenv("CLAUDE_MODEL", "claude-opus-5-5")
# low | medium | high | xhigh | max. Higher = more thorough, slower, more tokens.
CLAUDE_EFFORT = os.getenv("CLAUDE_EFFORT", "medium")

DATA_DIR = Path(os.getenv("DATA_DIR", PROJECT_DIR / "data")).resolve()
UPLOAD_DIR = DATA_DIR / "uploads"
DB_PATH = DATA_DIR / "lernapp.db"

MAX_UPLOAD_MB = int(os.getenv("MAX_UPLOAD_MB", "30"))
# Uploaded files are kept at Anthropic (Files API) for this many days, then expire.
CLAUDE_FILE_TTL_DAYS = int(os.getenv("CLAUDE_FILE_TTL_DAYS", "30"))

FRONTEND_DIST = PROJECT_DIR / "frontend" / "dist"
