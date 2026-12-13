import { useCallback, useEffect, useRef, useState } from 'react'
import { messageOf } from './api'

/** Load data once (and again when deps change); `reload` refetches without clearing. */
export function useLoad<T>(load: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<string | null>(null)
  const loadRef = useRef(load)
  useEffect(() => {
    loadRef.current = load
  })

  const reload = useCallback(async () => {
    try {
      const result = await loadRef.current()
      setData(result)
      setError(null)
    } catch (e) {
      setError(messageOf(e))
    }
  }, [])

  useEffect(() => {
    setData(null)
    setError(null)
    void reload()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)

  return { data, error, reload, setData }
}

/** Call `callback` every `ms` while `active` is true (used to watch running AI jobs). */
export function usePoll(callback: () => void, active: boolean, ms = 1500) {
  const saved = useRef(callback)
  useEffect(() => {
    saved.current = callback
  })
  useEffect(() => {
    if (!active) return
    const id = window.setInterval(() => saved.current(), ms)
    return () => window.clearInterval(id)
  }, [active, ms])
}
