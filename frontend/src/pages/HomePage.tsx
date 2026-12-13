import { FileUp, ListChecks, Plus, Sparkles } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { api, messageOf } from '../api'
import { ErrorBox, Modal, Spinner, buttonClass, inputClass } from '../components/ui'
import { useLoad } from '../hooks'
import { SUBJECTS } from '../labels'

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

export default function HomePage() {
  const sets = useLoad(api.listSets, [])
  const [creating, setCreating] = useState(false)

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Meine Lernsets</h1>
        <button className={buttonClass.primary} onClick={() => setCreating(true)}>
          <Plus className="size-4" /> Neues Lernset
        </button>
      </div>

      {sets.error && <ErrorBox>{sets.error}</ErrorBox>}
      {!sets.data && !sets.error && <Spinner />}

      {sets.data?.length === 0 && <EmptyState onCreate={() => setCreating(true)} />}

      {sets.data && sets.data.length > 0 && (
        <ul className="grid gap-3 sm:grid-cols-2">
          {sets.data.map((s) => (
            <li key={s.id}>
              <Link
                to={`/sets/${s.id}`}
                className="block h-full rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-indigo-300 hover:shadow"
              >
                {s.subject && (
                  <span className="mb-2 inline-block rounded-full bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700">
                    {s.subject}
                  </span>
                )}
                <h2 className="font-semibold">{s.title}</h2>
                <p className="mt-1 text-sm text-slate-500">
                  {plural(s.material_count, 'Datei', 'Dateien')} · {plural(s.summary_count, 'Zusammenfassung', 'Zusammenfassungen')} ·{' '}
                  {plural(s.quiz_count, 'Quiz', 'Quizze')}
                </p>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {creating && <CreateSetDialog onClose={() => setCreating(false)} />}
    </div>
  )
}

function EmptyState({ onCreate }: { onCreate: () => void }) {
  const steps = [
    { icon: Plus, text: 'Lege ein Lernset an, zum Beispiel für deinen nächsten Test.' },
    { icon: FileUp, text: 'Lade deine Unterlagen hoch: PDFs, Fotos von Heft oder Tafel, Arbeitsblätter.' },
    { icon: Sparkles, text: 'Lass die KI Zusammenfassungen und Lernzettel schreiben.' },
    { icon: ListChecks, text: 'Übe mit Quizfragen, bis alles sitzt.' },
  ]
  return (
    <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center">
      <h2 className="text-lg font-semibold">So funktioniert's</h2>
      <ol className="mx-auto mt-4 max-w-md space-y-3 text-left">
        {steps.map(({ icon: Icon, text }, i) => (
          <li key={i} className="flex items-start gap-3">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-indigo-700">
              <Icon className="size-4" />
            </span>
            <span className="pt-1 text-sm text-slate-600">{text}</span>
          </li>
        ))}
      </ol>
      <button className={`${buttonClass.primary} mt-6`} onClick={onCreate}>
        <Plus className="size-4" /> Erstes Lernset anlegen
      </button>
    </div>
  )
}

function CreateSetDialog({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate()
  const [title, setTitle] = useState('')
  const [subject, setSubject] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!title.trim()) return
    setBusy(true)
    try {
      const created = await api.createSet(title.trim(), subject.trim())
      navigate(`/sets/${created.id}`)
    } catch (err) {
      setError(messageOf(err))
      setBusy(false)
    }
  }

  return (
    <Modal title="Neues Lernset" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <label className="block">
          <span className="mb-1 block text-sm font-medium">Titel</span>
          <input
            className={inputClass}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="z. B. Zellbiologie – Test am 12. März"
            autoFocus
            maxLength={200}
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium">Fach (optional)</span>
          <input
            className={inputClass}
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            list="subjects"
            placeholder="z. B. Biologie"
            maxLength={100}
          />
          <datalist id="subjects">
            {SUBJECTS.map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
        </label>
        {error && <ErrorBox>{error}</ErrorBox>}
        <button type="submit" className={`${buttonClass.primary} w-full`} disabled={!title.trim() || busy}>
          {busy ? <Spinner className="size-4" /> : <Plus className="size-4" />} Anlegen
        </button>
      </form>
    </Modal>
  )
}
