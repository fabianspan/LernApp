import {
  ArrowLeft,
  ChevronRight,
  FileText,
  ListChecks,
  NotebookPen,
  Pencil,
  ScrollText,
  Trash2,
} from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { api, messageOf } from '../api'
import { QuizDialog, SummaryDialog } from '../components/GenerateDialogs'
import { Uploader } from '../components/Uploader'
import { ErrorBox, Spinner, StatusBadge, buttonClass } from '../components/ui'
import { useLoad, usePoll } from '../hooks'
import { STYLE_LABELS, formatDate, formatSize, percent } from '../labels'
import type { Material } from '../types'

export default function SetPage() {
  const id = Number(useParams().setId)
  const navigate = useNavigate()
  const set = useLoad(() => api.getSet(id), [id])
  const [dialog, setDialog] = useState<'summary' | 'quiz' | null>(null)

  const s = set.data
  const jobRunning = !!s && [...s.summaries, ...s.quizzes].some((j) => j.status === 'pending' || j.status === 'running')
  usePoll(set.reload, jobRunning, 2000)

  if (set.error) return <ErrorBox>{set.error}</ErrorBox>
  if (!s) return <Spinner />

  async function rename() {
    const title = window.prompt('Neuer Titel', s!.title)?.trim()
    if (!title || title === s!.title) return
    try {
      set.setData(await api.updateSet(id, { title }))
    } catch (e) {
      alert(messageOf(e))
    }
  }

  async function remove() {
    if (!confirm(`Lernset „${s!.title}“ mit allen Dateien, Zusammenfassungen und Quizzen löschen?`)) return
    await api.deleteSet(id)
    navigate('/')
  }

  async function removeMaterial(m: Material) {
    if (!confirm(`„${m.filename}“ löschen?`)) return
    await api.deleteMaterial(m.id)
    void set.reload()
  }

  const noMaterials = s.materials.length === 0

  return (
    <div className="space-y-8">
      <div>
        <Link to="/" className={`${buttonClass.ghost} -ml-2.5`}>
          <ArrowLeft className="size-4" /> Lernsets
        </Link>
        <div className="mt-2 flex items-start justify-between gap-3">
          <div className="min-w-0">
            {s.subject && <p className="text-sm font-medium text-indigo-700">{s.subject}</p>}
            <h1 className="text-2xl font-bold break-words">{s.title}</h1>
          </div>
          <div className="flex shrink-0">
            <button className={buttonClass.ghost} onClick={rename} aria-label="Umbenennen">
              <Pencil className="size-4" />
            </button>
            <button className={buttonClass.ghost} onClick={remove} aria-label="Lernset löschen">
              <Trash2 className="size-4" />
            </button>
          </div>
        </div>
      </div>

      <Section title="1. Unterlagen hochladen">
        <Uploader setId={id} onUploaded={set.reload} />
        {s.materials.length > 0 && (
          <ul className="mt-3 divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white">
            {s.materials.map((m) => (
              <li key={m.id} className="flex items-center gap-3 px-4 py-3">
                {m.mime_type.startsWith('image/') ? (
                  <img src={api.materialUrl(m.id)} alt="" className="size-10 shrink-0 rounded-lg object-cover" loading="lazy" />
                ) : (
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500">
                    {m.mime_type === 'application/pdf' ? <FileText className="size-5" /> : <ScrollText className="size-5" />}
                  </span>
                )}
                <a href={api.materialUrl(m.id)} target="_blank" rel="noreferrer" className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium hover:text-indigo-700">{m.filename}</span>
                  <span className="block text-xs text-slate-500">{materialInfo(m)}</span>
                </a>
                <button className={buttonClass.ghost} onClick={() => removeMaterial(m)} aria-label={`${m.filename} löschen`}>
                  <Trash2 className="size-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title="2. Lernen">
        <div className="grid gap-3 sm:grid-cols-2">
          <ActionCard
            icon={<NotebookPen className="size-6" />}
            title="Zusammenfassung"
            text="Kurzfassung, ausführlich oder als Lernzettel"
            disabled={noMaterials}
            onClick={() => setDialog('summary')}
          />
          <ActionCard
            icon={<ListChecks className="size-6" />}
            title="Quiz"
            text="Übungsfragen mit Erklärungen"
            disabled={noMaterials}
            onClick={() => setDialog('quiz')}
          />
        </div>
        {noMaterials && <p className="mt-2 text-sm text-slate-500">Lade zuerst Unterlagen hoch.</p>}
      </Section>

      {s.summaries.length > 0 && (
        <Section title="Zusammenfassungen">
          <ul className="space-y-2">
            {s.summaries.map((su) => (
              <ListLink key={su.id} to={`/summaries/${su.id}`}>
                <span className="block text-sm font-semibold">
                  {STYLE_LABELS[su.style].title} <StatusBadge status={su.status} />
                </span>
                <span className="block truncate text-xs text-slate-500">
                  {su.focus ? `${su.focus} · ` : ''}
                  {formatDate(su.created_at)}
                </span>
              </ListLink>
            ))}
          </ul>
        </Section>
      )}

      {s.quizzes.length > 0 && (
        <Section title="Quizze">
          <ul className="space-y-2">
            {s.quizzes.map((q) => (
              <ListLink key={q.id} to={`/quizzes/${q.id}`}>
                <span className="block text-sm font-semibold">
                  {q.title || 'Neues Quiz'} <StatusBadge status={q.status} />
                </span>
                <span className="block text-xs text-slate-500">
                  {q.status === 'done' && `${q.question_count} Fragen · `}
                  {q.best_score !== null && `Bestes Ergebnis ${percent(q.best_score)} · `}
                  {formatDate(q.created_at)}
                </span>
              </ListLink>
            ))}
          </ul>
        </Section>
      )}

      {dialog === 'summary' && <SummaryDialog studySet={s} onClose={() => setDialog(null)} />}
      {dialog === 'quiz' && <QuizDialog studySet={s} onClose={() => setDialog(null)} />}
    </div>
  )
}

function materialInfo(m: Material): string {
  const parts = []
  if (m.mime_type === 'application/pdf') {
    parts.push('PDF')
    if (m.page_count) parts.push(m.page_count === 1 ? '1 Seite' : `${m.page_count} Seiten`)
  } else if (m.mime_type.startsWith('image/')) parts.push('Foto')
  else parts.push('Text')
  parts.push(formatSize(m.size_bytes))
  return parts.join(' · ')
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="mb-3 text-sm font-semibold tracking-wide text-slate-500 uppercase">{title}</h2>
      {children}
    </section>
  )
}

function ActionCard(props: { icon: ReactNode; title: string; text: string; disabled: boolean; onClick: () => void }) {
  return (
    <button
      onClick={props.onClick}
      disabled={props.disabled}
      className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:border-indigo-300 hover:shadow disabled:cursor-not-allowed disabled:opacity-50"
    >
      <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-indigo-100 text-indigo-700">
        {props.icon}
      </span>
      <span>
        <span className="block font-semibold">{props.title}</span>
        <span className="block text-sm text-slate-500">{props.text}</span>
      </span>
    </button>
  )
}

function ListLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <li>
      <Link
        to={to}
        className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 transition hover:border-indigo-300"
      >
        <span className="min-w-0 flex-1">{children}</span>
        <ChevronRight className="size-4 shrink-0 text-slate-400" />
      </Link>
    </li>
  )
}
