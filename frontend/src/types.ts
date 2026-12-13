export type JobStatus = 'pending' | 'running' | 'done' | 'error'
export type SummaryStyle = 'kurz' | 'ausfuehrlich' | 'lernzettel'
export type QuestionType = 'single_choice' | 'multiple_choice' | 'true_false'
export type Difficulty = 'leicht' | 'mittel' | 'schwer' | 'gemischt'

export interface Health {
  ok: boolean
  ai_mode: 'claude' | 'demo'
  model: string | null
}

export interface SetListItem {
  id: number
  title: string
  subject: string
  created_at: string
  material_count: number
  summary_count: number
  quiz_count: number
}

export interface Material {
  id: number
  filename: string
  mime_type: string
  size_bytes: number
  page_count: number | null
  created_at: string
}

export interface SummaryListItem {
  id: number
  style: SummaryStyle
  focus: string
  status: JobStatus
  error: string | null
  created_at: string
}

export interface QuizListItem {
  id: number
  title: string
  status: JobStatus
  error: string | null
  created_at: string
  question_count: number
  attempt_count: number
  best_score: number | null
}

export interface SetDetail {
  id: number
  title: string
  subject: string
  created_at: string
  materials: Material[]
  summaries: SummaryListItem[]
  quizzes: QuizListItem[]
}

export interface UploadResult {
  added: Material[]
  rejected: string[]
}

export interface Summary {
  id: number
  set_id: number
  style: SummaryStyle
  focus: string
  material_ids: number[]
  status: JobStatus
  content: string
  error: string | null
  created_at: string
  finished_at: string | null
}

export interface QuizSettings {
  count: number
  types: QuestionType[]
  difficulty: Difficulty
  focus: string
}

export interface Question {
  id: number
  position: number
  type: QuestionType
  text: string
  options: string[]
  correct: number[]
  explanation: string
  source_file: string
  source_page: number
  difficulty: string
}

export interface Attempt {
  id: number
  score: number
  total: number
  wrong_question_ids: number[]
  created_at: string
}

export interface Quiz {
  id: number
  set_id: number
  title: string
  settings: QuizSettings
  material_ids: number[]
  status: JobStatus
  error: string | null
  created_at: string
  finished_at: string | null
  questions: Question[]
  attempts: Attempt[]
}
