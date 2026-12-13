import { ArrowLeft, Check, Play, RotateCcw, Trash2, Trophy, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { api, messageOf } from '../api'
import { JobWaiting } from '../components/JobWaiting'
import { Markdown } from '../components/Markdown'
import { ErrorBox, Spinner, buttonClass } from '../components/ui'
import { useLoad, usePoll } from '../hooks'
import { DIFFICULTY_LABELS, percent } from '../labels'
import type { Question, Quiz } from '../types'

function shuffle<T>(items: T[]): T[] {
  const a = [...items]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

const isCorrect = (q: Question, selected: number[]) =>
  selected.length === q.correct.length && q.correct.every((i) => selected.includes(i))

const LETTERS = 'ABCDEFGH'

interface Round {
  n: number // increases with every new round, so the practice state resets
  questions: Question[]
  full: boolean // all questions (counts as an attempt) or only the wrong ones
}

export default function QuizPage() {
  const id = Number(useParams().quizId)
  const navigate = useNavigate()
  const quiz = useLoad(() => api.getQuiz(id), [id])
  const [round, setRound] = useState<Round | null>(null)

  const q = quiz.data
  const generating = !!q && (q.status === 'pending' || q.status === 'running')
  usePoll(quiz.reload, generating, 1500)

  if (quiz.error) return <ErrorBox>{quiz.error}</ErrorBox>
  if (!q) return <Spinner />

  const startRound = (questions: Question[], full: boolean) =>
    setRound((r) => ({ n: (r?.n ?? 0) + 1, questions: shuffle(questions), full }))

  async function retry() {
    try {
      const next = await api.createQuiz(q!.set_id, { ...q!.settings, material_ids: q!.material_ids })
      navigate(`/quizzes/${next.id}`, { replace: true })
    } catch (e) {
      alert(messageOf(e))
    }
  }

  async function remove() {
    if (!confirm('Dieses Quiz löschen?')) return
    await api.deleteQuiz(id)
    navigate(`/sets/${q!.set_id}`)
  }

  const header = (
    <div className="flex items-center justify-between gap-2">
      <Link to={`/sets/${q.set_id}`} className={`${buttonClass.ghost} -ml-2.5`}>
        <ArrowLeft className="size-4" /> Lernset
      </Link>
      {!round && (
        <button className={buttonClass.ghost} onClick={remove} aria-label="Quiz löschen">
          <Trash2 className="size-4" />
        </button>
      )}
    </div>
  )

  if (q.status === 'error') {
    return (
      <div className="space-y-4">
        {header}
        <ErrorBox>{q.error}</ErrorBox>
        <button className={buttonClass.secondary} onClick={retry}>
          <RotateCcw className="size-4" /> Nochmal versuchen
        </button>
      </div>
    )
  }

  if (generating) {
    return (
      <div className="space-y-4">
        {header}
        <JobWaiting what={`${q.settings.count} Quizfragen`} />
      </div>
    )
  }

  return (
    <div className="space-y-5">
      {header}
      {round ? (
        <Practice
          key={round.n}
          quiz={q}
          round={round}
          onRestart={startRound}
          onExit={() => setRound(null)}
          onAttemptSaved={quiz.reload}
        />
      ) : (
        <StartScreen quiz={q} onStart={() => startRound(q.questions, true)} />
      )}
    </div>
  )
}

function StartScreen({ quiz, onStart }: { quiz: Quiz; onStart: () => void }) {
  const scores = quiz.attempts.map((a) => a.score / a.total)
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
      <h1 className="text-2xl font-bold">{quiz.title}</h1>
      <p className="mt-1 text-sm text-slate-500">
        {quiz.questions.length} Fragen · Schwierigkeit {DIFFICULTY_LABELS[quiz.settings.difficulty]}
        {quiz.settings.focus ? ` · ${quiz.settings.focus}` : ''}
      </p>
      {scores.length > 0 && (
        <p className="mt-4 inline-flex items-center gap-2 rounded-full bg-amber-50 px-3 py-1 text-sm text-amber-800">
          <Trophy className="size-4" /> {scores.length}× geübt · bestes Ergebnis {percent(Math.max(...scores))}
        </p>
      )}
      <div className="mt-6">
        <button className={`${buttonClass.primary} w-full sm:w-auto sm:px-8`} onClick={onStart}>
          <Play className="size-4" /> Quiz starten
        </button>
      </div>
      <p className="mt-3 hidden text-xs text-slate-400 pointer-fine:block">
        Tipp: Antworten mit den Tasten 1–5 wählen, mit Enter prüfen und weiter.
      </p>
    </div>
  )
}

function Practice({
  quiz,
  round,
  onRestart,
  onExit,
  onAttemptSaved,
}: {
  quiz: Quiz
  round: Round
  onRestart: (questions: Question[], full: boolean) => void
  onExit: () => void
  onAttemptSaved: () => void
}) {
  const [index, setIndex] = useState(0)
  const [selected, setSelected] = useState<number[]>([])
  const [checked, setChecked] = useState(false)
  const [results, setResults] = useState<Record<number, boolean>>({})
  const [finished, setFinished] = useState(false)

  const questions = round.questions
  const current = questions[index]
  const isLast = index === questions.length - 1

  function choose(i: number) {
    if (checked || i >= current.options.length) return
    if (current.type === 'multiple_choice') {
      setSelected((s) => (s.includes(i) ? s.filter((x) => x !== i) : [...s, i]))
    } else {
      setSelected([i])
    }
  }

  function check() {
    if (selected.length === 0) return
    setChecked(true)
    setResults((r) => ({ ...r, [current.id]: isCorrect(current, selected) }))
  }

  function next() {
    if (!isLast) {
      setIndex(index + 1)
      setSelected([])
      setChecked(false)
      return
    }
    setFinished(true)
    if (round.full) {
      const wrong = questions.filter((x) => !results[x.id]).map((x) => x.id)
      api
        .recordAttempt(quiz.id, questions.length - wrong.length, questions.length, wrong)
        .then(onAttemptSaved)
        .catch(() => {
          /* practising still works if saving fails */
        })
    }
  }

  // Keyboard shortcuts on PC: 1–5 choose, Enter checks / continues
  useEffect(() => {
    if (finished) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key >= '1' && e.key <= '9') choose(Number(e.key) - 1)
      else if (e.key === 'Enter') {
        e.preventDefault()
        if (checked) next()
        else check()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  if (finished) {
    const wrong = questions.filter((x) => !results[x.id])
    return (
      <Results
        questions={questions}
        wrong={wrong}
        full={round.full}
        onRepeatWrong={() => onRestart(wrong, false)}
        onRepeatAll={() => onRestart(quiz.questions, true)}
        onExit={onExit}
      />
    )
  }

  const correctNow = checked && isCorrect(current, selected)

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="flex items-center justify-between text-xs font-medium text-slate-500">
        <span>
          Frage {index + 1} von {questions.length}
          {!round.full && ' · Wiederholung'}
        </span>
        <span className="capitalize">{current.difficulty}</span>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100">
        <div
          className="h-full bg-indigo-600 transition-all"
          style={{ width: `${((index + (checked ? 1 : 0)) / questions.length) * 100}%` }}
        />
      </div>

      <Markdown className="mt-5 text-lg leading-snug font-semibold" inline>
        {current.text}
      </Markdown>
      {current.type === 'multiple_choice' && <p className="mt-1 text-sm text-slate-500">Mehrere Antworten möglich</p>}

      <div className="mt-5 space-y-2">
        {current.options.map((option, i) => {
          const picked = selected.includes(i)
          const right = current.correct.includes(i)
          let style = picked ? 'border-indigo-600 bg-indigo-50' : 'border-slate-200 hover:bg-slate-50'
          if (checked) {
            if (right) style = 'border-green-500 bg-green-50'
            else if (picked) style = 'border-red-500 bg-red-50'
            else style = 'border-slate-200 opacity-60'
          }
          return (
            <button
              key={i}
              onClick={() => choose(i)}
              disabled={checked}
              className={`flex w-full items-center gap-3 rounded-xl border-2 px-3 py-3 text-left transition ${style}`}
            >
              <span
                className={`flex size-7 shrink-0 items-center justify-center text-xs font-bold ${
                  current.type === 'multiple_choice' ? 'rounded-md' : 'rounded-full'
                } ${picked && !checked ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600'}`}
              >
                {checked && right ? (
                  <Check className="size-4 text-green-700" />
                ) : checked && picked ? (
                  <X className="size-4 text-red-700" />
                ) : (
                  LETTERS[i]
                )}
              </span>
              <Markdown className="min-w-0 flex-1 text-sm sm:text-base" inline>
                {option}
              </Markdown>
            </button>
          )
        })}
      </div>

      {checked && (
        <div className={`mt-4 rounded-xl p-4 ${correctNow ? 'bg-green-50 text-green-900' : 'bg-red-50 text-red-900'}`}>
          <p className="font-semibold">{correctNow ? 'Richtig!' : 'Leider falsch.'}</p>
          {current.explanation && (
            <Markdown className="mt-1 text-sm" inline>
              {current.explanation}
            </Markdown>
          )}
          {current.source_file && (
            <p className="mt-2 text-xs opacity-75">
              Quelle: {current.source_file}
              {current.source_page > 0 && `, S. ${current.source_page}`}
            </p>
          )}
        </div>
      )}

      <button
        className={`${buttonClass.primary} mt-5 w-full py-3`}
        onClick={checked ? next : check}
        disabled={!checked && selected.length === 0}
      >
        {!checked ? 'Antwort prüfen' : isLast ? 'Ergebnis anzeigen' : 'Weiter'}
      </button>
    </div>
  )
}

function Results(props: {
  questions: Question[]
  wrong: Question[]
  full: boolean
  onRepeatWrong: () => void
  onRepeatAll: () => void
  onExit: () => void
}) {
  const { questions, wrong } = props
  const correct = questions.length - wrong.length
  const share = correct / questions.length
  const message =
    share >= 0.9
      ? 'Ausgezeichnet!'
      : share >= 0.7
        ? 'Gut gemacht!'
        : share >= 0.5
          ? 'Schon ordentlich. Wiederhole die falschen Fragen.'
          : 'Da geht noch was. Lies die Zusammenfassung nochmal und versuch es wieder.'

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
        <Trophy className={`mx-auto size-10 ${share >= 0.7 ? 'text-amber-500' : 'text-slate-300'}`} />
        <p className="mt-3 text-3xl font-bold">
          {correct} von {questions.length}
        </p>
        <p className="text-sm text-slate-500">
          richtig ({percent(share)}){!props.full && ' in der Wiederholung'}
        </p>
        <p className="mt-3 font-medium">{message}</p>
        <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
          {wrong.length > 0 && (
            <button className={buttonClass.primary} onClick={props.onRepeatWrong}>
              <RotateCcw className="size-4" /> Falsche wiederholen ({wrong.length})
            </button>
          )}
          <button className={buttonClass.secondary} onClick={props.onRepeatAll}>
            Alle Fragen nochmal
          </button>
          <button className={buttonClass.secondary} onClick={props.onExit}>
            Fertig
          </button>
        </div>
      </div>

      {wrong.length > 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="font-semibold">Das solltest du wiederholen</h2>
          <ul className="mt-3 space-y-4">
            {wrong.map((w) => (
              <li key={w.id} className="text-sm">
                <Markdown className="font-medium" inline>
                  {w.text}
                </Markdown>
                <Markdown className="mt-1 text-green-800" inline>
                  {`Richtig: ${w.correct.map((i) => w.options[i]).join(' · ')}`}
                </Markdown>
                {w.explanation && (
                  <Markdown className="mt-1 text-slate-600" inline>
                    {w.explanation}
                  </Markdown>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
