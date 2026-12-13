import { Sparkles } from 'lucide-react'
import { Spinner } from './ui'

/** Shown while the AI is still working on a summary or quiz. */
export function JobWaiting({ what }: { what: string }) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-slate-200 bg-white px-6 py-10 text-center">
      <span className="relative flex size-14 items-center justify-center rounded-full bg-indigo-100 text-indigo-700">
        <Sparkles className="size-6" />
        <Spinner className="absolute size-14 text-indigo-300" />
      </span>
      <p className="mt-4 font-semibold">Die KI liest deine Unterlagen und erstellt {what} …</p>
      <p className="mt-1 max-w-sm text-sm text-slate-500">
        Das dauert meist 20 Sekunden bis 2 Minuten. Du kannst die Seite verlassen, es wird trotzdem fertig.
      </p>
    </div>
  )
}
