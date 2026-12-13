import type { Difficulty, QuestionType, SummaryStyle } from './types'

export const STYLE_LABELS: Record<SummaryStyle, { title: string; description: string }> = {
  kurz: { title: 'Kurzfassung', description: 'Die wichtigsten Punkte auf etwa einer Seite' },
  ausfuehrlich: { title: 'Ausführlich', description: 'Alle prüfungsrelevanten Inhalte, gut gegliedert' },
  lernzettel: { title: 'Lernzettel', description: 'Begriffe, Formeln und Merkhilfen kompakt' },
}

export const TYPE_LABELS: Record<QuestionType, string> = {
  single_choice: 'Eine richtige Antwort',
  multiple_choice: 'Mehrere richtige Antworten',
  true_false: 'Richtig / Falsch',
}

export const DIFFICULTY_LABELS: Record<Difficulty, string> = {
  leicht: 'Leicht',
  mittel: 'Mittel',
  schwer: 'Schwer',
  gemischt: 'Gemischt',
}

export const SUBJECTS = [
  'Mathematik',
  'Deutsch',
  'Englisch',
  'Französisch',
  'Spanisch',
  'Latein',
  'Biologie',
  'Chemie',
  'Physik',
  'Geschichte',
  'Geografie',
  'Informatik',
  'Wirtschaft',
  'Religion / Ethik',
  'Musik',
]

const dateFormat = new Intl.DateTimeFormat('de', { dateStyle: 'medium', timeStyle: 'short' })
export const formatDate = (iso: string) => dateFormat.format(new Date(iso))

export function formatSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} MB`
}

export const percent = (fraction: number) => `${Math.round(fraction * 100)} %`
