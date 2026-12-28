export const EASE_OUT = 'cubic-bezier(0.16, 1, 0.3, 1)'

/** Read per animation, so a changed system setting applies straight away. */
export function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}
