"""Demo mode (AI_MODE=demo): canned content so the app can be tried without an API account.

Nothing here reads the uploaded files; the text says so, so nobody mistakes it for real output.
"""

import time
from collections.abc import Callable

from ..models import Material

_SUMMARY = """# Demo-Zusammenfassung: Fotosynthese

> **Demo-Modus:** Dieser Text ist ein festes Beispiel und stammt nicht aus deinen Dateien \
({files}). Für echte Zusammenfassungen `AI_MODE=claude` setzen (siehe README).

## Was ist Fotosynthese?

Pflanzen wandeln mit Hilfe von **Lichtenergie** Kohlenstoffdioxid und Wasser in **Traubenzucker (Glucose)** \
und Sauerstoff um. Das passiert in den **Chloroplasten**, genauer im grünen Farbstoff **Chlorophyll**.

$$6\\,CO_2 + 6\\,H_2O \\xrightarrow{\\text{Licht}} C_6H_{12}O_6 + 6\\,O_2$$

*Quelle: Beispiel*

## Die zwei Teilreaktionen

| Teilreaktion | Ort | Was passiert |
|---|---|---|
| Lichtreaktion | Thylakoidmembran | Licht spaltet Wasser, es entstehen $O_2$, ATP und NADPH |
| Dunkelreaktion (Calvin-Zyklus) | Stroma | $CO_2$ wird mit ATP und NADPH zu Glucose aufgebaut |

*Quelle: Beispiel*

## Das Wichtigste in Kürze

- Fotosynthese speichert Lichtenergie als chemische Energie in Glucose.
- Ausgangsstoffe: $CO_2$ und $H_2O$ – Produkte: Glucose und $O_2$.
- Ohne Fotosynthese gäbe es keinen Sauerstoff in der Atmosphäre.
"""

_QUESTIONS = [
    {
        "type": "single_choice",
        "question": "Wo in der Pflanzenzelle findet die Fotosynthese statt?",
        "options": ["In den Chloroplasten", "In den Mitochondrien", "Im Zellkern", "In der Vakuole"],
        "correct_indices": [0],
        "explanation": "Chloroplasten enthalten Chlorophyll und sind der Ort der Fotosynthese. "
        "Mitochondrien sind für die Zellatmung zuständig.",
        "difficulty": "leicht",
    },
    {
        "type": "true_false",
        "question": "Bei der Fotosynthese wird Sauerstoff verbraucht.",
        "options": ["Richtig", "Falsch"],
        "correct_indices": [1],
        "explanation": "Sauerstoff ist ein Produkt der Fotosynthese, er wird freigesetzt, nicht verbraucht.",
        "difficulty": "leicht",
    },
    {
        "type": "multiple_choice",
        "question": "Welche Stoffe braucht die Pflanze als Ausgangsstoffe? (mehrere Antworten richtig)",
        "options": ["Kohlenstoffdioxid", "Wasser", "Glucose", "Sauerstoff"],
        "correct_indices": [0, 1],
        "explanation": "$CO_2$ und $H_2O$ sind die Ausgangsstoffe; Glucose und $O_2$ sind die Produkte.",
        "difficulty": "mittel",
    },
    {
        "type": "single_choice",
        "question": "Was entsteht in der Lichtreaktion?",
        "options": ["ATP, NADPH und Sauerstoff", "Glucose und Wasser", "Nur Kohlenstoffdioxid", "Stärke"],
        "correct_indices": [0],
        "explanation": "In der Lichtreaktion wird Wasser gespalten; dabei entstehen $O_2$, ATP und NADPH. "
        "Glucose wird erst im Calvin-Zyklus aufgebaut.",
        "difficulty": "mittel",
    },
    {
        "type": "single_choice",
        "question": "Eine Pflanze steht eine Woche im Dunkeln. Was passiert am ehesten?",
        "options": [
            "Sie kann kaum Glucose herstellen und zehrt von ihren Reserven",
            "Sie stellt mehr Sauerstoff her",
            "Sie betreibt stärkere Fotosynthese mit Wärme statt Licht",
            "Nichts, Licht ist nicht nötig",
        ],
        "correct_indices": [0],
        "explanation": "Ohne Licht läuft die Lichtreaktion nicht, also fehlen ATP und NADPH für den Calvin-Zyklus.",
        "difficulty": "schwer",
    },
    {
        "type": "true_false",
        "question": "Der Calvin-Zyklus findet im Stroma der Chloroplasten statt.",
        "options": ["Richtig", "Falsch"],
        "correct_indices": [0],
        "explanation": "Die Lichtreaktion läuft an der Thylakoidmembran ab, der Calvin-Zyklus im Stroma.",
        "difficulty": "mittel",
    },
]


def stream_summary(materials: list[Material], on_text: Callable[[str], None]) -> bool:
    files = ", ".join(m.filename for m in materials)
    text = _SUMMARY.replace("{files}", files)
    time.sleep(1.5)  # pretend to think
    for i in range(0, len(text), 40):
        on_text(text[i : i + 40])
        time.sleep(0.05)
    return False


def generate_quiz(materials: list[Material], count: int, types: list[str]) -> dict:
    time.sleep(2.5)
    pool = [q for q in _QUESTIONS if q["type"] in types] or _QUESTIONS
    source = materials[0].filename if materials else ""
    questions = []
    for i in range(count):
        q = dict(pool[i % len(pool)])
        q["source_file"] = source
        q["source_page"] = 1 if source.lower().endswith(".pdf") else 0
        questions.append(q)
    return {"title": "Demo-Quiz: Fotosynthese", "questions": questions}
