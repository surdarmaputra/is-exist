import { useLayoutEffect, type RefObject } from 'react'

const MIN_SIZE = 20
/** Room for the caret after the last character. */
const CARET_SPACE = 3

let context: CanvasRenderingContext2D | null = null

/** Width of the text at `size`, measured off-page so the input never flickers. */
function textWidth(text: string, size: number, style: CSSStyleDeclaration) {
  context ??= document.createElement('canvas').getContext('2d')
  if (!context) return 0

  context.font = `${style.fontWeight} ${size}px ${style.fontFamily}`
  const spacing = parseFloat(style.letterSpacing) / parseFloat(style.fontSize)
  return (
    context.measureText(text).width + text.length * size * (spacing || 0)
  )
}

function fitText(input: HTMLInputElement) {
  const style = getComputedStyle(input)
  const fullSize = parseFloat(style.getPropertyValue('--bar-text'))
  const available =
    input.clientWidth -
    parseFloat(style.paddingLeft) -
    parseFloat(style.paddingRight) -
    CARET_SPACE
  const needed = textWidth(input.value, fullSize, style)

  if (needed <= available) {
    input.style.fontSize = ''
    return
  }

  const size = Math.max(MIN_SIZE, (fullSize * available) / needed)
  input.style.fontSize = `${size.toFixed(2)}px`
}

/**
 * Shrinks an input's text from `--bar-text` until it fits, down to 20px. A
 * name that is still too long scrolls, as in any input.
 */
export function useFitText(
  inputRef: RefObject<HTMLInputElement | null>,
  value: string,
) {
  useLayoutEffect(() => {
    if (inputRef.current) fitText(inputRef.current)
  }, [inputRef, value])

  useLayoutEffect(() => {
    const input = inputRef.current
    if (!input) return

    const refit = () => fitText(input)
    // Covers window resizes and the button changing width during a scan.
    const observer = new ResizeObserver(refit)
    observer.observe(input)
    // The first fit may have measured the fallback font.
    document.fonts.addEventListener('loadingdone', refit)

    return () => {
      observer.disconnect()
      document.fonts.removeEventListener('loadingdone', refit)
    }
  }, [inputRef])
}
