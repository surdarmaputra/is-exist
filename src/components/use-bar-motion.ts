import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { EASE_OUT, prefersReducedMotion } from './motion'

const DOCK_MS = 620
const SHAKE_MS = 320

/**
 * Owns where the search bar sits (`docked` = top of the page) and the two
 * movements it makes: sliding between positions, and shaking on a bad name.
 */
export function useBarMotion(initiallyDocked: () => boolean) {
  const barRef = useRef<HTMLDivElement>(null)
  const topBeforeRef = useRef<number | null>(null)
  const [docked, updateDocked] = useState(initiallyDocked)

  const setDocked = useCallback((next: boolean) => {
    topBeforeRef.current = barRef.current?.getBoundingClientRect().top ?? null
    updateDocked(next)
  }, [])

  useLayoutEffect(() => {
    const bar = barRef.current
    const topBefore = topBeforeRef.current
    topBeforeRef.current = null
    if (!bar || topBefore === null || prefersReducedMotion()) return

    const offset = topBefore - bar.getBoundingClientRect().top
    if (Math.abs(offset) < 1) return

    bar.animate(
      [{ transform: `translateY(${offset}px)` }, { transform: 'none' }],
      { duration: DOCK_MS, easing: EASE_OUT },
    )
  }, [docked])

  const shake = useCallback(() => {
    if (prefersReducedMotion()) return

    barRef.current?.animate(
      [0, -7, 5, -2, 0].map((x) => ({ transform: `translateX(${x}px)` })),
      { duration: SHAKE_MS, easing: 'ease-out' },
    )
  }, [])

  return { barRef, docked, setDocked, shake }
}
