import { useCallback, useEffect, useRef, useState } from 'react'
import {
  PLATFORMS,
  type Platform,
  type PlatformResult,
  type RowStatus,
  type ScanEvent,
} from '#/lib/platforms'

export interface ScanRow {
  platform: Platform
  status: RowStatus
  detail?: string
}

export type ScanPhase = 'idle' | 'scanning' | 'done' | 'error'
export type ScanSource = 'live' | 'cache'

/** Answers landing within this window are painted as one update. */
const ANSWER_BATCH_MS = 120
/**
 * Shortest time between two updates. It outlasts the row motion (see
 * useRowMotion), so an update never hides rows that are still fading in.
 */
const REPAINT_MS = 600

function initialRows(): ScanRow[] {
  return PLATFORMS.map((platform) => ({
    platform,
    status: 'checking' as const,
  }))
}

function isResultEvent(
  event: ScanEvent,
): event is Extract<ScanEvent, { type: 'result' }> {
  return event.type === 'result'
}

export function useScan() {
  const [rows, setRows] = useState<ScanRow[] | null>(null)
  const [phase, setPhase] = useState<ScanPhase>('idle')
  const [error, setError] = useState<string | null>(null)
  const [source, setSource] = useState<ScanSource | null>(null)
  const [cachedAt, setCachedAt] = useState<string | null>(null)
  const controllerRef = useRef<AbortController | null>(null)
  const batchTimerRef = useRef<number | undefined>(undefined)

  const stop = useCallback(() => {
    window.clearTimeout(batchTimerRef.current)
    batchTimerRef.current = undefined
    controllerRef.current?.abort()
    controllerRef.current = null
  }, [])

  const cancel = useCallback(() => {
    stop()
    setRows(null)
    setPhase('idle')
    setError(null)
    setSource(null)
    setCachedAt(null)
  }, [stop])

  const start = useCallback(
    (username: string, options?: { fresh?: boolean }) => {
      stop()

      const controller = new AbortController()
      controllerRef.current = controller

      setRows(initialRows())
      setPhase('scanning')
      setError(null)
      setSource(null)
      setCachedAt(null)

      const isCurrent = () => controllerRef.current === controller

      const pending = new Map<string, PlatformResult>()
      let nextPaintAt = 0

      const flushAnswers = () => {
        window.clearTimeout(batchTimerRef.current)
        batchTimerRef.current = undefined
        if (!isCurrent() || pending.size === 0) return

        const answers = new Map(pending)
        pending.clear()
        nextPaintAt = performance.now() + REPAINT_MS

        setRows((previous) =>
          previous
            ? previous.map((row) => {
                const answer = answers.get(row.platform.id)
                return answer
                  ? { ...row, status: answer.status, detail: answer.detail }
                  : row
              })
            : previous,
        )
      }

      const queueAnswer = (result: PlatformResult) => {
        pending.set(result.id, result)
        batchTimerRef.current ??= window.setTimeout(
          flushAnswers,
          Math.max(ANSWER_BATCH_MS, nextPaintAt - performance.now()),
        )
      }

      /** Ends the run, painting whatever is still queued first. */
      const settle = (next: 'done' | 'error', message?: string) => {
        flushAnswers()
        controllerRef.current = null
        setPhase(next)
        if (message !== undefined) setError(message)
      }

      const apply = (event: ScanEvent) => {
        if (!isCurrent()) return

        if (event.type === 'source') {
          setSource(event.source)
          setCachedAt(event.cachedAt ?? null)
          return
        }

        if (isResultEvent(event)) {
          queueAnswer(event.result)
          return
        }

        if (event.type === 'done') {
          settle('done')
          return
        }

        settle('error', event.message)
      }

      const readStream = async () => {
        try {
          const params = new URLSearchParams({ username })
          if (options?.fresh) params.set('fresh', '1')

          const response = await fetch(`/api/check?${params.toString()}`, {
            signal: controller.signal,
            headers: { accept: 'application/x-ndjson' },
          })

          if (!response.ok) {
            const payload = (await response.json().catch(() => null)) as {
              error?: string
            } | null
            throw new Error(payload?.error ?? 'The checker is unavailable.')
          }

          if (!response.body) {
            throw new Error('Your browser cannot stream the results.')
          }

          const reader = response.body.getReader()
          const decoder = new TextDecoder()
          let buffer = ''
          let sawDone = false

          const consume = (line: string) => {
            if (!line.trim()) return

            try {
              const event = JSON.parse(line) as ScanEvent
              if (event.type === 'done') sawDone = true
              apply(event)
            } catch {
              // Ignore a malformed frame; the rest of the stream is still good.
            }
          }

          while (true) {
            const { done, value } = await reader.read()
            if (done) break

            buffer += decoder.decode(value, { stream: true })

            let newline = buffer.indexOf('\n')
            while (newline !== -1) {
              consume(buffer.slice(0, newline))
              buffer = buffer.slice(newline + 1)
              newline = buffer.indexOf('\n')
            }
          }

          buffer += decoder.decode()
          consume(buffer)

          if (!sawDone && isCurrent()) {
            settle('error', 'The scan ended before every platform answered.')
          }
        } catch (caught) {
          if (!isCurrent() || controller.signal.aborted) return

          // Browsers report a lost connection as a TypeError with raw wording.
          const lostConnection = caught instanceof TypeError
          settle(
            'error',
            caught instanceof Error && caught.message && !lostConnection
              ? caught.message
              : 'Could not reach the checker. Check your connection and try again.',
          )
        }
      }

      void readStream()
    },
    [stop],
  )

  useEffect(() => stop, [stop])

  return { rows, phase, error, source, cachedAt, start, cancel }
}
