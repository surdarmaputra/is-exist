import { useRef } from 'react'
import { useRowMotion } from '#/hooks/use-row-motion'
import type { ScanPhase, ScanRow, ScanSource } from '#/hooks/use-scan'
import { groupRows, type RowGroup } from '#/lib/group-rows'
import type { CheckStatus } from '#/lib/platforms'
import { ResultRow } from './result-row'
import { Tally } from './tally'

const TALLY_ORDER: CheckStatus[] = ['taken', 'available', 'unknown']

interface ResultPanelProps {
  rows: ScanRow[]
  username: string | null
  phase: ScanPhase
  error: string | null
  source: ScanSource | null
  cachedAt: string | null
  onRevalidate: () => void
}

function formatCacheAge(cachedAt: string | null): string {
  if (!cachedAt) return 'just now'

  const timestamp = Date.parse(cachedAt)
  if (Number.isNaN(timestamp)) return 'just now'

  const minutes = Math.max(0, Math.floor((Date.now() - timestamp) / 60_000))
  if (minutes < 1) return 'just now'
  if (minutes === 1) return '1 min ago'
  return `${minutes} min ago`
}

export function ResultPanel({
  rows,
  username,
  phase,
  error,
  source,
  cachedAt,
  onRevalidate,
}: ResultPanelProps) {
  const panelRef = useRef<HTMLDivElement>(null)
  const handleRef = useRef<HTMLHeadingElement>(null)
  useRowMotion(panelRef, rows)

  const handleRefetch = () => {
    // The button goes away with the cached results; keep focus in the panel.
    handleRef.current?.focus()
    onRevalidate()
  }

  const total = rows.length
  const resolved = rows.filter((row) => row.status !== 'checking').length
  const failed = phase === 'error'

  return (
    <div className={`results${failed ? ' is-stopped' : ''}`} ref={panelRef}>
      <header className="summary">
        <div className="summary-main">
          <h2 className="handle" ref={handleRef} tabIndex={-1}>
            @{username}
          </h2>
          {/* Always rendered: its height keeps the rows still when it fills. */}
          <div className="cache-note">
            {source === 'cache' ? (
              <>
                from cache, {formatCacheAge(cachedAt)}{' '}
                <button
                  type="button"
                  className="cache-refresh"
                  onClick={handleRefetch}
                >
                  refetch
                </button>
              </>
            ) : null}
          </div>
        </div>
        <div className="tallies" aria-live="polite">
          {TALLY_ORDER.map((status) => (
            <Tally
              key={status}
              status={status}
              count={rows.filter((row) => row.status === status).length}
            />
          ))}
        </div>
      </header>

      {groupRows(rows).map((group) => (
        <ResultGroup key={group.status} group={group} username={username} />
      ))}

      <p
        className={`results-foot${failed ? ' is-error' : ''}`}
        role={failed ? 'alert' : 'status'}
        data-motion
      >
        {failed
          ? (error ?? 'The scan stopped unexpectedly.')
          : phase === 'done'
            ? `All ${total} checks answered. Go claim your name.`
            : `Checked ${resolved} of ${total} — results land as they arrive.`}
      </p>
    </div>
  )
}

interface ResultGroupProps {
  group: RowGroup<ScanRow>
  username: string | null
}

function ResultGroup({ group, username }: ResultGroupProps) {
  return (
    <section
      className={`group group--${group.status}`}
      aria-label={`${group.label} results`}
    >
      <h3 className="group-title" data-motion>
        {group.label} <span className="group-count">{group.rows.length}</span>
      </h3>
      <ol className="rows">
        {group.rows.map((row) => (
          <ResultRow key={row.platform.id} row={row} username={username} />
        ))}
      </ol>
    </section>
  )
}
