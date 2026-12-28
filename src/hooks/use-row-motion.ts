import { useLayoutEffect, useRef, type RefObject } from 'react'
import { EASE_OUT, prefersReducedMotion } from '#/components/motion'

const MOVE_MS = 380
/** Newcomers wait until the rows making room for them are in place. */
const ENTER_DELAY_MS = 200

interface Placement {
  left: number
  top: number
  slide?: Animation
}

interface Layout {
  width: number
  placements: Map<HTMLElement, Placement>
}

/** Vertical distance a still-running slide currently adds to its element. */
function slideOffset({ slide }: Placement, element: HTMLElement): number {
  return slide?.playState === 'running'
    ? new DOMMatrixReadOnly(getComputedStyle(element).transform).m42
    : 0
}

/**
 * Animates every `[data-motion]` element in the container after `trigger`
 * changes. An element that kept its column slides vertically from where it
 * was; one that is new, or changed column, fades in at its new place. Nothing
 * travels sideways, and the slides share one clock, so rows keep their order.
 *
 * The container must be the elements' offset parent.
 */
export function useRowMotion(
  containerRef: RefObject<HTMLElement | null>,
  trigger: unknown,
) {
  const layoutRef = useRef<Layout | null>(null)

  useLayoutEffect(() => {
    const container = containerRef.current
    if (!container) return

    const previous = layoutRef.current
    const width = container.offsetWidth
    // Positions from before a resize say nothing about this update.
    const animates = previous?.width === width && !prefersReducedMotion()

    // Read everything first: offsets ignore transforms, so these are the
    // resting positions even while a slide is running.
    const measured = Array.from(
      container.querySelectorAll<HTMLElement>('[data-motion]'),
      (element) => {
        const before = previous?.placements.get(element)
        const placement: Placement = {
          left: element.offsetLeft,
          top: element.offsetTop,
        }
        const visibleTop = before
          ? before.top + slideOffset(before, element)
          : null
        return { element, before, placement, visibleTop }
      },
    )

    for (const { element, before, placement, visibleTop } of measured) {
      before?.slide?.cancel()
      if (!animates) continue

      if (visibleTop === null || before?.left !== placement.left) {
        element.animate([{ opacity: 0 }, { opacity: 1 }], {
          duration: MOVE_MS,
          delay: ENTER_DELAY_MS,
          easing: EASE_OUT,
          fill: 'backwards',
        })
      } else if (visibleTop !== placement.top) {
        placement.slide = element.animate(
          [
            { transform: `translateY(${visibleTop - placement.top}px)` },
            { transform: 'none' },
          ],
          { duration: MOVE_MS, easing: EASE_OUT },
        )
      }
    }

    layoutRef.current = {
      width,
      placements: new Map(
        measured.map(({ element, placement }) => [element, placement]),
      ),
    }
  }, [containerRef, trigger])
}
