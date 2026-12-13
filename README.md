# LernApp – Phase 0 prototype

Students upload their material (PDFs, photos of notes or the board, text files) into a
**Lernset** and let an AI create **summaries** (short, detailed, or as a cheat sheet) and
**practice quizzes** (single choice, multiple choice, true/false) with explanations and
source references. Works in the browser on PC, tablet and phone. The UI is in German.

| Part | Tech |
|---|---|
| Frontend | React 19 + Vite + TypeScript + Tailwind 4, one responsive web app |
| Backend | FastAPI (Python 3.12), SQLite, files on disk |
| AI | Claude API (`claude-opus-5-5`): reads PDFs and photos directly, no OCR step |

## Start

Easiest: run [start.ps1](start.ps1). It opens two windows (backend and frontend) and the browser.

```powershell
powershell -ExecutionPolicy Bypass -File .\start.ps1
```

Or by hand, in two terminals:

```powershell
cd backend; .\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```

```powershell
cd frontend; npm run dev
```

Then open http://localhost:5173. The API docs are at http://localhost:8000/api/docs.

### First-time setup (only on a fresh copy without `.venv` / `node_modules`)

```powershell
cd backend; python -m venv .venv; .\.venv\Scripts\python.exe -m pip install -r requirements.txt; Copy-Item .env.example .env
```

```powershell
cd frontend; npm install
```

## Demo mode vs. real AI

[backend/.env](backend/.env) currently has `AI_MODE=demo`: summaries and quizzes are fixed
examples (about photosynthesis), so you can click through everything without an account.
A yellow banner shows when demo mode is on.

To use real AI:

1. **Get credentials** (one of these):
   - **Browser sign-in:** `ant auth login` with Anthropic's `ant` CLI. It needs no API key.
     On Windows there is no installer yet: use the zip from
     https://github.com/anthropics/anthropic-cli/releases, or WSL. Check with `ant auth status`.
   - **API key:** create one at https://platform.claude.com/keys/api-keys and put
     `ANTHROPIC_API_KEY=sk-ant-...` into `backend/.env`. On Windows this is the quickest
     route, and a server always needs a key.

   Either way, usage is billed to your Claude Console organization (separate from a claude.ai plan).
   Add credits under Billing there.
   One caution with the browser sign-in: if Claude Code warns that its own `/login` is
   expiring or has ended, run `/login` before going on. Otherwise Claude Code can switch to
   this sign-in without asking and bill the conversation to that Console organization.
2. Set `AI_MODE=claude` in `backend/.env`.
3. Restart the backend.

Without valid credentials, generating shows the error *„Keine gültigen Claude-Zugangsdaten …“*.

### Cost (rough)

A quiz from a 30-page PDF costs about $0.30–0.40 with Opus 5.5. Further summaries or
quizzes on the same Lernset within a few minutes are cheaper, because the materials are
cached (prompt caching). In `backend/.env`:

- `CLAUDE_MODEL`: e.g. `claude-sonnet-5-5` (about half the price) or `claude-haiku-5-5`
  (about 1/30). Try them with your own material and compare the quality.
- `CLAUDE_EFFORT`: `low` | `medium` (default) | `high`. Higher = more thorough, slower, more tokens.

## Testing on a phone or tablet

Phone and PC must be on the same Wi-Fi.

```powershell
cd frontend; npm run dev:lan
```

Vite prints a "Network" address such as `http://192.168.1.23:5173`; open it on the phone.
Allow access if the Windows firewall asks (private network only). On phones there is a
**Foto aufnehmen** button that opens the camera directly. Big photos are shrunk in the
browser before uploading.

## How it works

1. **Upload** → `backend/app/storage.py` checks the type. Photos are rotated
   upright (EXIF), shrunk to 2000 px and saved as JPEG. Everything goes to `data/uploads/<lernset-id>/`.
2. **Generate** → the API creates a summary/quiz row with status `pending` and starts a
   background job (`backend/app/jobs.py`). The browser polls until it is `done`, so it keeps
   running if the phone locks or the user leaves the page.
3. **Claude** (`backend/app/ai/claude.py`):
   - Each PDF/photo is uploaded once to the Files API and the `file_id` reused (it expires after 30 days).
   - Summaries are streamed and saved piece by piece, so the text appears as it is written.
   - Quizzes use **structured outputs**: the reply must match a JSON schema, so it always parses.
   - Answer options are shuffled in code afterwards, because models tend to put the right answer in the same place.
   - **Server-side fallback** is on: if the model declines a request for policy reasons,
     the API retries it on a fallback model instead of returning nothing.
4. **Prompts** are in [backend/app/ai/prompts.py](backend/app/ai/prompts.py). That's the place to tune quality.

```
backend/app/
  main.py          FastAPI app, serves frontend/dist if built
  config.py        settings from backend/.env
  models.py        Lernset, Material, Summary, Quiz, Question, Attempt
  routers/         HTTP endpoints (sets + uploads, summaries + quizzes)
  jobs.py          background generation
  storage.py       file checks and image processing
  ai/              claude.py, demo.py, prompts.py
frontend/src/
  pages/           Home, Lernset, Summary, Quiz
  components/      Uploader, dialogs, Markdown (with LaTeX formulas)
data/              uploads + lernapp.db (not in git)
```

## Privacy (read before real students use it)

In `claude` mode, uploaded files are sent to Anthropic. They stay in the Files API until
they expire (30 days) or the material/Lernset is deleted. Until the Phase 3 steps are done
(data processing agreement, EU hosting, privacy notice, consent for minors), only test
with material that contains no personal data.

## Known limits / next steps

- No user accounts: everyone who can open the app sees all Lernsets.
- No Word/PowerPoint yet (convert to PDF first). No HEIC (iPhone: Settings → Camera →
  Formats → "Most Compatible").
- Phase 1 ideas: accounts, fill-in-the-blank and open questions with AI feedback,
  flashcards, page citations in summaries, installable app (PWA), deployment on an EU server.

## Troubleshooting

- **Changes in the code don't show up in the browser:** OneDrive sometimes swallows
  file-change events. Save the file again or restart `npm run dev`.
- **"Backend nicht erreichbar"**: the backend window isn't running or crashed; check its output.
- **A generation is stuck:** jobs that were running when the backend restarted are marked as
  failed on the next start. Use „Nochmal versuchen“.
