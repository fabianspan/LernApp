import type {
  Attempt,
  Difficulty,
  Health,
  QuestionType,
  Quiz,
  SetDetail,
  SetListItem,
  Summary,
  SummaryStyle,
  UploadResult,
} from './types'

export class ApiError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

function errorMessage(status: number, body: unknown): string {
  const detail = (body as { detail?: unknown } | null)?.detail
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail)) return detail.map((d: { msg?: string }) => d.msg ?? '').join(', ')
  return `Fehler ${status}`
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response
  try {
    res = await fetch(`/api${path}`, init)
  } catch {
    throw new ApiError('Server nicht erreichbar. Läuft das Backend?', 0)
  }
  if (!res.ok) {
    const body = await res.json().catch(() => null)
    throw new ApiError(errorMessage(res.status, body), res.status)
  }
  if (res.status === 204) return undefined as T
  return (await res.json()) as T
}

function json(method: string, body: unknown): RequestInit {
  return { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
}

/** Upload with progress events (fetch can't report upload progress). */
function uploadFiles(setId: number, files: File[], onProgress?: (fraction: number) => void) {
  return new Promise<UploadResult>((resolve, reject) => {
    const form = new FormData()
    files.forEach((f) => form.append('files', f, f.name))
    const xhr = new XMLHttpRequest()
    xhr.open('POST', `/api/sets/${setId}/materials`)
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress?.(e.loaded / e.total)
    }
    xhr.onload = () => {
      let body: unknown = null
      try {
        body = JSON.parse(xhr.responseText)
      } catch {
        /* not JSON */
      }
      if (xhr.status >= 200 && xhr.status < 300) resolve(body as UploadResult)
      else reject(new ApiError(errorMessage(xhr.status, body), xhr.status))
    }
    xhr.onerror = () => reject(new ApiError('Upload fehlgeschlagen. Verbindung prüfen.', 0))
    xhr.send(form)
  })
}

export interface SummaryRequest {
  style: SummaryStyle
  focus: string
  material_ids: number[]
}

export interface QuizRequest {
  count: number
  types: QuestionType[]
  difficulty: Difficulty
  focus: string
  material_ids: number[]
}

export const api = {
  health: () => request<Health>('/health'),

  listSets: () => request<SetListItem[]>('/sets'),
  createSet: (title: string, subject: string) => request<SetDetail>('/sets', json('POST', { title, subject })),
  getSet: (id: number) => request<SetDetail>(`/sets/${id}`),
  updateSet: (id: number, changes: { title?: string; subject?: string }) =>
    request<SetDetail>(`/sets/${id}`, json('PATCH', changes)),
  deleteSet: (id: number) => request<void>(`/sets/${id}`, { method: 'DELETE' }),

  uploadFiles,
  deleteMaterial: (id: number) => request<void>(`/materials/${id}`, { method: 'DELETE' }),
  materialUrl: (id: number) => `/api/materials/${id}/file`,

  createSummary: (setId: number, body: SummaryRequest) =>
    request<Summary>(`/sets/${setId}/summaries`, json('POST', body)),
  getSummary: (id: number) => request<Summary>(`/summaries/${id}`),
  deleteSummary: (id: number) => request<void>(`/summaries/${id}`, { method: 'DELETE' }),

  createQuiz: (setId: number, body: QuizRequest) => request<Quiz>(`/sets/${setId}/quizzes`, json('POST', body)),
  getQuiz: (id: number) => request<Quiz>(`/quizzes/${id}`),
  deleteQuiz: (id: number) => request<void>(`/quizzes/${id}`, { method: 'DELETE' }),
  recordAttempt: (quizId: number, score: number, total: number, wrongIds: number[]) =>
    request<Attempt>(`/quizzes/${quizId}/attempts`, json('POST', { score, total, wrong_question_ids: wrongIds })),
}

export function messageOf(e: unknown): string {
  return e instanceof Error ? e.message : String(e)
}
