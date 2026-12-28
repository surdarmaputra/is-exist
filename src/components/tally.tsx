import { useLayoutEffect, useRef } from 'react'
import type { CheckStatus } from '#/lib/platforms'
import { EASE_OUT, prefersReducedMotion } from './motion'
import { STATUS_COPY } from './status-copy'

const TICK_MS = 260

interface TallyProps {
  status: CheckStatus
  count: number
}

export function Tally({ status, count }: TallyProps) {
  const countRef = useRef<HTMLElement>(null)
  const paintedCount = useRef(count)

  useLayoutEffect(() => {
    if (paintedCount.current === count) return
    paintedCount.current = count
    if (prefersReducedMotion()) return

    countRef.current?.animate(
      [
        { transform: 'translateY(0.35em)', opacity: 0.2 },
        { transform: 'none', opacity: 1 },
      ],
      { duration: TICK_MS, easing: EASE_OUT },
    )
  }, [count])

  return (
    <span className={`tally tally--${status}`}>
      <b ref={countRef}>{count}</b> {STATUS_COPY[status]}
    </span>
  )
}
