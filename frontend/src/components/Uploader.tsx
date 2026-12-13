import { Camera, FileUp } from 'lucide-react'
import { useRef, useState, type ChangeEvent, type DragEvent } from 'react'
import { api, messageOf } from '../api'
import { prepareFile } from '../lib/prepareFile'
import { buttonClass } from './ui'

// Phones and tablets: offer a button that opens the camera directly
const hasTouch = window.matchMedia('(pointer: coarse)').matches

export function Uploader({ setId, onUploaded }: { setId: number; onUploaded: () => void }) {
  const fileInput = useRef<HTMLInputElement>(null)
  const cameraInput = useRef<HTMLInputElement>(null)
  const [progress, setProgress] = useState<number | null>(null)
  const [messages, setMessages] = useState<string[]>([])
  const [dragging, setDragging] = useState(false)

  async function upload(files: File[]) {
    if (files.length === 0 || progress !== null) return
    setMessages([])
    setProgress(0)
    try {
      const prepared = await Promise.all(files.map(prepareFile))
      const result = await api.uploadFiles(setId, prepared, setProgress)
      setMessages(result.rejected)
      onUploaded()
    } catch (e) {
      setMessages([messageOf(e)])
    } finally {
      setProgress(null)
    }
  }

  function onPick(e: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? [])
    e.target.value = '' // allow picking the same file again
    void upload(files)
  }

  function onDrop(e: DragEvent) {
    e.preventDefault()
    setDragging(false)
    void upload(Array.from(e.dataTransfer.files))
  }

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault()
        setDragging(true)
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={onDrop}
      className={`rounded-2xl border-2 border-dashed p-5 text-center transition ${
        dragging ? 'border-indigo-500 bg-indigo-50' : 'border-slate-300 bg-white'
      }`}
    >
      {!hasTouch && <p className="text-sm text-slate-500">Dateien hierher ziehen oder</p>}
      <div className="mt-2 flex flex-wrap justify-center gap-2">
        <button className={buttonClass.primary} onClick={() => fileInput.current?.click()} disabled={progress !== null}>
          <FileUp className="size-4" /> Dateien wählen
        </button>
        {hasTouch && (
          <button
            className={buttonClass.secondary}
            onClick={() => cameraInput.current?.click()}
            disabled={progress !== null}
          >
            <Camera className="size-4" /> Foto aufnehmen
          </button>
        )}
      </div>
      <p className="mt-2 text-xs text-slate-400">PDF, Fotos (JPG, PNG) oder Text · bis 30 MB pro Datei</p>

      <input
        ref={fileInput}
        type="file"
        multiple
        accept="application/pdf,image/*,.txt,.md,text/plain"
        className="hidden"
        onChange={onPick}
      />
      <input ref={cameraInput} type="file" accept="image/*" capture="environment" className="hidden" onChange={onPick} />

      {progress !== null && (
        <div className="mt-4">
          <div className="h-2 overflow-hidden rounded-full bg-slate-200">
            <div className="h-full bg-indigo-600 transition-all" style={{ width: `${Math.round(progress * 100)}%` }} />
          </div>
          <p className="mt-1 text-xs text-slate-500">{progress < 1 ? 'Wird hochgeladen …' : 'Wird verarbeitet …'}</p>
        </div>
      )}
      {messages.length > 0 && (
        <ul className="mt-3 space-y-1 text-left text-sm text-red-700">
          {messages.map((m, i) => (
            <li key={i}>{m}</li>
          ))}
        </ul>
      )}
    </div>
  )
}
