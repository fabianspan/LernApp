import { Check, Sparkles } from 'lucide-react'
import { useState, type FormEvent, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { api, messageOf } from '../api'
import { DIFFICULTY_LABELS, STYLE_LABELS, TYPE_LABELS } from '../labels'
import type { Difficulty, Material, QuestionType, SetDetail, SummaryStyle } from '../types'
import { ErrorBox, Modal, Spinner, buttonClass, inputClass } from './ui'

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-medium">{label}</legend>
      {children}
    </fieldset>
  )
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`rounded-xl border px-3 py-2 text-sm font-medium transition ${
        active ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
      }`}
    >
      {children}
    </button>
  )
}

function CheckRow({ checked, onChange, children }: { checked: boolean; onChange: () => void; children: ReactNode }) {
  return (
    <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-slate-200 px-3 py-2.5 text-sm hover:bg-slate-50">
      <input type="checkbox" checked={checked} onChange={onChange} className="size-4 accent-indigo-600" />
      <span className="min-w-0 flex-1 truncate">{children}</span>
    </label>
  )
}

function toggle<T>(set: Set<T>, value: T): Set<T> {
  const next = new Set(set)
  if (next.has(value)) next.delete(value)
  else next.add(value)
  return next
}

/** Which uploads to use. Hidden when there is only one. */
function MaterialPicker({
  materials,
  selected,
  onChange,
}: {
  materials: Material[]
  selected: Set<number>
  onChange: (s: Set<number>) => void
}) {
  if (materials.length < 2) return null
  const all = selected.size === materials.length
  return (
    <Field label="Welche Unterlagen?">
      <div className="space-y-1.5">
        <button
          type="button"
          className="text-sm font-medium text-indigo-600"
          onClick={() => onChange(all ? new Set() : new Set(materials.map((m) => m.id)))}
        >
          {all ? 'Keine auswählen' : 'Alle auswählen'}
        </button>
        {materials.map((m) => (
          <CheckRow key={m.id} checked={selected.has(m.id)} onChange={() => onChange(toggle(selected, m.id))}>
            {m.filename}
          </CheckRow>
        ))}
      </div>
    </Field>
  )
}

function FocusInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <Field label="Schwerpunkt (optional)">
      <input
        className={inputClass}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="z. B. nur Kapitel 3, Fokus auf Formeln"
        maxLength={500}
      />
    </Field>
  )
}

function useSubmit(start: () => Promise<string>) {
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      navigate(await start())
    } catch (err) {
      setError(messageOf(err))
      setBusy(false)
    }
  }
  return { busy, error, submit }
}

export function SummaryDialog({ studySet, onClose }: { studySet: SetDetail; onClose: () => void }) {
  const [style, setStyle] = useState<SummaryStyle>('ausfuehrlich')
  const [focus, setFocus] = useState('')
  const [selected, setSelected] = useState(() => new Set(studySet.materials.map((m) => m.id)))
  const { busy, error, submit } = useSubmit(async () => {
    const s = await api.createSummary(studySet.id, { style, focus, material_ids: [...selected] })
    return `/summaries/${s.id}`
  })

  return (
    <Modal title="Zusammenfassung erstellen" onClose={onClose}>
      <form onSubmit={submit} className="space-y-5">
        <Field label="Art">
          <div className="space-y-2">
            {(Object.keys(STYLE_LABELS) as SummaryStyle[]).map((key) => (
              <button
                type="button"
                key={key}
                onClick={() => setStyle(key)}
                className={`flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition ${
                  style === key ? 'border-indigo-600 bg-indigo-50 ring-1 ring-indigo-600' : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <span className="flex-1">
                  <span className="block text-sm font-semibold">{STYLE_LABELS[key].title}</span>
                  <span className="block text-xs text-slate-500">{STYLE_LABELS[key].description}</span>
                </span>
                {style === key && <Check className="size-4 text-indigo-600" />}
              </button>
            ))}
          </div>
        </Field>
        <FocusInput value={focus} onChange={setFocus} />
        <MaterialPicker materials={studySet.materials} selected={selected} onChange={setSelected} />
        {error && <ErrorBox>{error}</ErrorBox>}
        <button type="submit" className={`${buttonClass.primary} w-full`} disabled={busy || selected.size === 0}>
          {busy ? <Spinner className="size-4" /> : <Sparkles className="size-4" />} Zusammenfassung erstellen
        </button>
      </form>
    </Modal>
  )
}

const COUNTS = [5, 10, 15, 20]

export function QuizDialog({ studySet, onClose }: { studySet: SetDetail; onClose: () => void }) {
  const [count, setCount] = useState(10)
  const [difficulty, setDifficulty] = useState<Difficulty>('gemischt')
  const [types, setTypes] = useState<Set<QuestionType>>(
    () => new Set<QuestionType>(['single_choice', 'multiple_choice', 'true_false']),
  )
  const [focus, setFocus] = useState('')
  const [selected, setSelected] = useState(() => new Set(studySet.materials.map((m) => m.id)))
  const { busy, error, submit } = useSubmit(async () => {
    const q = await api.createQuiz(studySet.id, {
      count,
      difficulty,
      types: [...types],
      focus,
      material_ids: [...selected],
    })
    return `/quizzes/${q.id}`
  })

  return (
    <Modal title="Quiz erstellen" onClose={onClose}>
      <form onSubmit={submit} className="space-y-5">
        <Field label="Anzahl Fragen">
          <div className="flex flex-wrap gap-2">
            {COUNTS.map((n) => (
              <Chip key={n} active={count === n} onClick={() => setCount(n)}>
                {n}
              </Chip>
            ))}
          </div>
        </Field>
        <Field label="Schwierigkeit">
          <div className="flex flex-wrap gap-2">
            {(Object.keys(DIFFICULTY_LABELS) as Difficulty[]).map((d) => (
              <Chip key={d} active={difficulty === d} onClick={() => setDifficulty(d)}>
                {DIFFICULTY_LABELS[d]}
              </Chip>
            ))}
          </div>
        </Field>
        <Field label="Fragetypen">
          <div className="space-y-1.5">
            {(Object.keys(TYPE_LABELS) as QuestionType[]).map((t) => (
              <CheckRow key={t} checked={types.has(t)} onChange={() => setTypes(toggle(types, t))}>
                {TYPE_LABELS[t]}
              </CheckRow>
            ))}
          </div>
        </Field>
        <FocusInput value={focus} onChange={setFocus} />
        <MaterialPicker materials={studySet.materials} selected={selected} onChange={setSelected} />
        {error && <ErrorBox>{error}</ErrorBox>}
        <button
          type="submit"
          className={`${buttonClass.primary} w-full`}
          disabled={busy || selected.size === 0 || types.size === 0}
        >
          {busy ? <Spinner className="size-4" /> : <Sparkles className="size-4" />} Quiz erstellen
        </button>
      </form>
    </Modal>
  )
}
