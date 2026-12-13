import { ArrowLeft, Check, Copy, Printer, RotateCcw, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { api, messageOf } from '../api'
import { JobWaiting } from '../components/JobWaiting'
import { Markdown } from '../components/Markdown'
import { ErrorBox, Spinner, buttonClass } from '../components/ui'
import { useLoad, usePoll } from '../hooks'
import { STYLE_LABELS, formatDate } from '../labels'

export default function SummaryPage() {
  const id = Number(useParams().summaryId)
  const navigate = useNavigate()
  const summary = useLoad(() => api.getSummary(id), [id])
  const [copied, setCopied] = useState(false)

  const s = summary.data
  const running = !!s && (s.status === 'pending' || s.status === 'running')
  usePoll(summary.reload, running, 1000)

  if (summary.error) return <ErrorBox>{summary.error}</ErrorBox>
  if (!s) return <Spinner />

  async function retry() {
    try {
      const next = await api.createSummary(s!.set_id, { style: s!.style, focus: s!.focus, material_ids: s!.material_ids })
      navigate(`/summaries/${next.id}`, { replace: true })
    } catch (e) {
      alert(messageOf(e))
    }
  }

  async function remove() {
    if (!confirm('Diese Zusammenfassung löschen?')) return
    await api.deleteSummary(id)
    navigate(`/sets/${s!.set_id}`)
  }

  async function copy() {
    await navigator.clipboard.writeText(s!.content)
    setCopied(true)
    window.setTimeout(() => setCopied(false), 2000)
  }

  // The clipboard API only exists on https or localhost
  const canCopy = typeof navigator.clipboard?.writeText === 'function'

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-2 print:hidden">
        <Link to={`/sets/${s.set_id}`} className={`${buttonClass.ghost} -ml-2.5`}>
          <ArrowLeft className="size-4" /> Lernset
        </Link>
        <div className="flex">
          {s.status === 'done' && canCopy && (
            <button className={buttonClass.ghost} onClick={copy} aria-label="Kopieren">
              {copied ? <Check className="size-4 text-green-600" /> : <Copy className="size-4" />}
            </button>
          )}
          {s.status === 'done' && (
            <button className={buttonClass.ghost} onClick={() => window.print()} aria-label="Drucken">
              <Printer className="size-4" />
            </button>
          )}
          <button className={buttonClass.ghost} onClick={remove} aria-label="Löschen">
            <Trash2 className="size-4" />
          </button>
        </div>
      </div>

      <div className="print:hidden">
        <h1 className="text-2xl font-bold">{STYLE_LABELS[s.style].title}</h1>
        <p className="text-sm text-slate-500">
          {s.focus ? `${s.focus} · ` : ''}
          {formatDate(s.created_at)}
        </p>
      </div>

      {s.status === 'error' && (
        <div className="space-y-3">
          <ErrorBox>{s.error}</ErrorBox>
          <button className={buttonClass.secondary} onClick={retry}>
            <RotateCcw className="size-4" /> Nochmal versuchen
          </button>
        </div>
      )}

      {running && !s.content && <JobWaiting what="die Zusammenfassung" />}

      {s.content && (
        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8 print:border-0 print:p-0 print:shadow-none">
          <Markdown className="prose prose-slate max-w-none prose-headings:scroll-mt-20 prose-table:text-sm">
            {s.content}
          </Markdown>
          {running && (
            <p className="mt-4 flex items-center gap-2 text-sm text-indigo-600">
              <Spinner className="size-4" /> schreibt …
            </p>
          )}
        </article>
      )}

      {s.status === 'done' && (
        <p className="text-center text-xs text-slate-400 print:hidden">
          Von einer KI erstellt. Prüfe wichtige Inhalte mit deinen Unterlagen.
        </p>
      )}
    </div>
  )
}
