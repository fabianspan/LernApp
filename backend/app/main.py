import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from . import models  # noqa: F401 - registers the tables
from .config import AI_MODE, CLAUDE_MODEL, FRONTEND_DIST, UPLOAD_DIR
from .db import Base, engine
from .jobs import fail_interrupted_jobs
from .routers import generate, sets

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    Base.metadata.create_all(engine)
    fail_interrupted_jobs()
    logging.getLogger("lernapp").info("AI mode: %s (model %s)", AI_MODE, CLAUDE_MODEL)
    yield


app = FastAPI(title="LernApp API", lifespan=lifespan, docs_url="/api/docs", openapi_url="/api/openapi.json")
app.include_router(sets.router)
app.include_router(generate.router)


@app.get("/api/health")
def health():
    return {"ok": True, "ai_mode": AI_MODE, "model": CLAUDE_MODEL if AI_MODE != "demo" else None}


# Serve the built frontend (npm run build) from the same server, so one process is
# enough for testing on other devices. During development Vite serves it instead.
if FRONTEND_DIST.is_dir():
    app.mount("/assets", StaticFiles(directory=FRONTEND_DIST / "assets"), name="assets")

    @app.get("/{path:path}", include_in_schema=False)
    def spa(path: str):
        if path.startswith("api/"):
            raise HTTPException(404)
        file = (FRONTEND_DIST / path).resolve()
        if path and file.is_file() and file.is_relative_to(FRONTEND_DIST.resolve()):
            return FileResponse(file)
        return FileResponse(FRONTEND_DIST / "index.html")
