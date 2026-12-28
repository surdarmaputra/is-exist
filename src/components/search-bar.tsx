import {
  useRef,
  type CSSProperties,
  type FormEvent,
  type RefObject,
} from 'react'
import { ArrowRight } from './icons'
import { useFitText } from './use-fit-text'

interface SearchBarProps {
  barRef: RefObject<HTMLDivElement | null>
  value: string
  error: string | null
  isScanning: boolean
  /** Share of platforms that have answered, from 0 to 1. */
  progress: number
  showHelp: boolean
  onChange: (value: string) => void
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
}

export function SearchBar({
  barRef,
  value,
  error,
  isScanning,
  progress,
  showHelp,
  onChange,
  onSubmit,
}: SearchBarProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  useFitText(inputRef, value)

  const className = [
    'bar',
    isScanning && 'is-scanning',
    progress === 0 && 'is-empty',
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <form className="search" onSubmit={onSubmit} noValidate>
      <div
        ref={barRef}
        className={className}
        style={{ '--progress': progress } as CSSProperties}
      >
        <span className="at" aria-hidden="true">
          @
        </span>
        <label className="sr-only" htmlFor="username">
          Username to check
        </label>
        <input
          ref={inputRef}
          id="username"
          name="username"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder="yourname"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={42}
          aria-invalid={error !== null}
          aria-describedby="username-help"
        />
        <button
          className="submit"
          type="submit"
          // Not `disabled`: that would drop keyboard focus when a scan starts.
          aria-disabled={isScanning}
          aria-busy={isScanning}
        >
          <span className="submit-label">
            {isScanning ? 'checking' : 'check'}
          </span>
          {isScanning ? (
            <span className="spinner" aria-hidden="true" />
          ) : (
            <ArrowRight />
          )}
        </button>
      </div>

      <p
        id="username-help"
        className={`help${error ? ' is-error' : ''}`}
        role={error ? 'alert' : undefined}
        hidden={!showHelp && !error}
      >
        {error ??
          'Letters, numbers, dots, dashes or underscores, up to 39 characters'}
      </p>
    </form>
  )
}
