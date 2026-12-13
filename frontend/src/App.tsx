import { BookOpenText } from 'lucide-react'
import { Link, Route, Routes } from 'react-router'
import { api } from './api'
import { useLoad } from './hooks'
import HomePage from './pages/HomePage'
import QuizPage from './pages/QuizPage'
import SetPage from './pages/SetPage'
import SummaryPage from './pages/SummaryPage'

export default function App() {
  const health = useLoad(api.health, [])

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/90 backdrop-blur print:hidden">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3">
          <Link to="/" className="flex items-center gap-2 text-lg font-bold text-indigo-700">
            <BookOpenText className="size-6" /> LernApp
          </Link>
          {health.data?.ai_mode === 'claude' && (
            <span className="hidden text-xs text-slate-400 sm:inline">KI: {health.data.model}</span>
          )}
        </div>
        {health.data?.ai_mode === 'demo' && (
          <div className="bg-amber-100 px-4 py-1.5 text-center text-xs text-amber-900">
            Demo-Modus: Zusammenfassungen und Quizze sind feste Beispiele, nicht aus deinen Dateien.
          </div>
        )}
        {health.error && (
          <div className="bg-red-100 px-4 py-1.5 text-center text-xs text-red-800">
            Backend nicht erreichbar. Läuft der Server auf Port 8000?
          </div>
        )}
      </header>

      <main className="mx-auto max-w-3xl px-4 py-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/sets/:setId" element={<SetPage />} />
          <Route path="/summaries/:summaryId" element={<SummaryPage />} />
          <Route path="/quizzes/:quizId" element={<QuizPage />} />
          <Route path="*" element={<p className="text-slate-500">Seite nicht gefunden.</p>} />
        </Routes>
      </main>
    </div>
  )
}
