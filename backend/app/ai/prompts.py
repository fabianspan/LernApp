"""Prompts and the quiz JSON schema. Tune the wording here to change output quality."""

# Kept identical for summaries and quizzes so the cached prefix (system + materials)
# can be reused between requests on the same Lernset.
SYSTEM_PROMPT = """Du bist ein erfahrener Lehrer und Lerncoach. Schülerinnen und Schüler laden ihre Unterlagen hoch \
(Skripten, Arbeitsblätter, Buchseiten, Fotos von Mitschriften und Tafelbildern), und du erstellst daraus \
Lernmaterial für die Vorbereitung auf Tests und Schularbeiten.

Grundsätze:
- Verwende nur Inhalte aus den bereitgestellten Materialien. Erfinde keine Fakten. Ist etwas unleserlich \
oder unklar, lass es weg, statt zu raten.
- Schreib in der Sprache der Materialien (meistens Deutsch), klar und altersgerecht. Fachbegriffe, die für \
die Prüfung wichtig sind, behältst du bei und erklärst sie.
- Formeln schreibst du in LaTeX: im Text mit $...$, als eigene Zeile mit $$...$$.
- Jedes Material ist mit [Material N: Dateiname] gekennzeichnet. Bei PDFs kennst du die Seitenzahlen."""


SUMMARY_STYLES = {
    "kurz": (
        "Erstelle eine kompakte Zusammenfassung (etwa eine Seite): die wichtigsten Kernaussagen als "
        "gegliederte Stichpunkte unter passenden Zwischenüberschriften."
    ),
    "ausfuehrlich": (
        "Erstelle eine ausführliche, gut gegliederte Zusammenfassung aller prüfungsrelevanten Inhalte. "
        "Gliedere nach Themen mit Überschriften (##, ###), erkläre Zusammenhänge in kurzen Absätzen, nutze "
        "Stichpunkte und, wo sinnvoll, Tabellen. Schließe mit einem Abschnitt „Das Wichtigste in Kürze“."
    ),
    "lernzettel": (
        "Erstelle einen Lernzettel: Fachbegriffe fett mit kurzer Definition, wichtige Formeln, Regeln, "
        "Daten und Abläufe – kompakt als Stichpunkte und Tabellen. Füge am Ende zwei bis drei Merkhilfen "
        "(Eselsbrücken) hinzu, wenn sie passen."
    ),
}


def summary_instruction(style: str, focus: str) -> str:
    parts = [
        SUMMARY_STYLES[style],
        "Formatiere in Markdown. Beginne direkt mit einer Überschrift (#) zum Thema, ohne Einleitungssatz "
        "wie „Hier ist …“. Setze ans Ende jedes Hauptabschnitts eine kurze kursive Quellenzeile, z. B. "
        "*Quelle: Zellbiologie.pdf, S. 3–5* (bei Fotos nur den Dateinamen).",
    ]
    if focus.strip():
        parts.append(f"Schwerpunkt, den die Schülerin/der Schüler gewählt hat: {focus.strip()}")
    return "\n\n".join(parts)


QUESTION_TYPES = {
    "single_choice": "single_choice (eine richtige Antwort)",
    "multiple_choice": "multiple_choice (mehrere richtige Antworten)",
    "true_false": "true_false (Richtig/Falsch-Aussage)",
}

DIFFICULTIES = {
    "leicht": "leicht – grundlegende Begriffe und Fakten",
    "mittel": "mittel – Niveau eines typischen Tests oder einer Schularbeit",
    "schwer": "schwer – Anwendung, Transfer und knifflige Unterscheidungen",
    "gemischt": "gemischt – etwa je ein Drittel leicht, mittel und schwer",
}


def quiz_instruction(count: int, types: list[str], difficulty: str, focus: str) -> str:
    type_list = ", ".join(QUESTION_TYPES[t] for t in types)
    text = f"""Erstelle ein Übungsquiz mit genau {count} Fragen zur Prüfungsvorbereitung.

Erlaubte Fragetypen: {type_list}. Mische die erlaubten Typen sinnvoll.
Schwierigkeit: {DIFFICULTIES[difficulty]}.

Regeln:
- Jede Frage prüft einen prüfungsrelevanten Inhalt aus den Materialien. Decke die Materialien möglichst breit ab; keine doppelten Fragen.
- Mische Wissensfragen mit Verständnis- und Anwendungsfragen (Beispiele einordnen, Zusammenhänge erkennen, kleine Rechenaufgaben, wenn das Thema es hergibt).
- single_choice: genau 4 Antwortmöglichkeiten, genau eine richtig.
- multiple_choice: 4 oder 5 Antwortmöglichkeiten, mindestens zwei richtig. Schreib „(mehrere Antworten richtig)“ ans Ende der Frage.
- true_false: die Frage ist eine Aussage; options ist genau ["Richtig", "Falsch"].
- Falsche Antworten sind plausibel (typische Fehlvorstellungen), aber eindeutig falsch. Keine Optionen wie „Alle genannten“ oder „Keine der genannten“.
- correct_indices: nullbasierte Positionen der richtigen Antworten in options.
- explanation: ein bis drei Sätze, warum die richtige Antwort stimmt und warum die naheliegendste falsche Antwort nicht stimmt.
- source_file: Dateiname des Materials, aus dem die Frage stammt. source_page: Seitenzahl im PDF, 0 bei Fotos oder wenn unbekannt.
- difficulty: leicht, mittel oder schwer.
- title: kurzer Titel des Quiz (das Thema)."""
    if focus.strip():
        text += f"\n\nSchwerpunkt, den die Schülerin/der Schüler gewählt hat: {focus.strip()}"
    return text


QUIZ_SCHEMA = {
    "type": "object",
    "properties": {
        "title": {"type": "string"},
        "questions": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "type": {"type": "string", "enum": list(QUESTION_TYPES)},
                    "question": {"type": "string"},
                    "options": {"type": "array", "items": {"type": "string"}},
                    "correct_indices": {"type": "array", "items": {"type": "integer"}},
                    "explanation": {"type": "string"},
                    "source_file": {"type": "string"},
                    "source_page": {"type": "integer"},
                    "difficulty": {"type": "string", "enum": ["leicht", "mittel", "schwer"]},
                },
                "required": [
                    "type",
                    "question",
                    "options",
                    "correct_indices",
                    "explanation",
                    "source_file",
                    "source_page",
                    "difficulty",
                ],
                "additionalProperties": False,
            },
        },
    },
    "required": ["title", "questions"],
    "additionalProperties": False,
}
