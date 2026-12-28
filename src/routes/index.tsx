import { createFileRoute } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { PlatformList } from '#/components/platform-list'
import { ResultPanel } from '#/components/result-panel'
import { SearchBar } from '#/components/search-bar'
import { useBarMotion } from '#/components/use-bar-motion'
import { PLATFORMS } from '#/lib/platforms'
import { SITE_DESCRIPTION, SITE_NAME, SITE_URL } from '#/lib/site'
import { validateUsername } from '#/lib/username'
import { useScan } from '#/hooks/use-scan'

export const Route = createFileRoute('/')({
  validateSearch: ({ u }: Record<string, unknown>): { u?: string } => {
    // The router reads `?u=123` and `?u=true` as JSON, but both are handles.
    const isHandle = ['string', 'number', 'boolean'].includes(typeof u)
    // Always return the key: a missing one lets the raw value through.
    return { u: isHandle && u !== '' ? String(u) : undefined }
  },
  head: ({ match }) => {
    const check = validateUsername(match.search.u ?? '')
    const username = check.ok ? check.username : null
    const title = username
      ? `Is @${username} taken? · ${SITE_NAME}`
      : `${SITE_NAME} — is your username taken?`
    const description = username
      ? `Check @${username} across 22 social platforms and the .com domain. See what is taken, free, or unverified in one scan.`
      : SITE_DESCRIPTION
    const path = username ? `/?u=${encodeURIComponent(username)}` : '/'
    const url = `${SITE_URL}${path}`

    return {
      meta: [
        { title },
        { name: 'description', content: description },
        { name: 'robots', content: 'index, follow, max-image-preview:large' },
        { property: 'og:title', content: title },
        { property: 'og:description', content: description },
        { property: 'og:url', content: url },
        { name: 'twitter:title', content: title },
        { name: 'twitter:description', content: description },
      ],
      links: [{ rel: 'canonical', href: url }],
    }
  },
  component: Home,
})

function Home() {
  const { u: queryUsername } = Route.useSearch()
  const navigate = Route.useNavigate()
  const autoRanFor = useRef<string | null>(null)
  const [input, setInput] = useState(() => queryUsername ?? '')
  const [formError, setFormError] = useState<string | null>(null)
  const [scannedUsername, setScannedUsername] = useState<string | null>(null)
  const { rows, phase, error, source, cachedAt, start, cancel } = useScan()
  // A shared link opens straight in the results layout.
  const { barRef, docked, setDocked, shake } = useBarMotion(
    () => validateUsername(queryUsername ?? '').ok,
  )

  const isScanning = phase === 'scanning'

  useEffect(() => {
    // The message was about what was typed, not the handle now in the URL.
    setFormError(null)

    if (!queryUsername) {
      if (autoRanFor.current !== null) {
        autoRanFor.current = null
        cancel()
        setScannedUsername(null)
        setInput('')
        setDocked(false)
      }
      return
    }

    if (autoRanFor.current === queryUsername) return

    const check = validateUsername(queryUsername)
    if (!check.ok) return

    autoRanFor.current = queryUsername
    setInput(check.username)
    setScannedUsername(check.username)
    setDocked(true)
    start(check.username)
  }, [queryUsername, start, cancel, setDocked])

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (isScanning) return

    const check = validateUsername(input)
    if (!check.ok) {
      setFormError(check.reason)
      shake()
      return
    }

    setFormError(null)
    setInput(check.username)
    setScannedUsername(check.username)
    setDocked(true)
    autoRanFor.current = check.username
    start(check.username)
    void navigate({ search: { u: check.username } })
  }

  const handleRevalidate = () => {
    if (!scannedUsername) return
    start(scannedUsername, { fresh: true })
  }

  const handleInput = (value: string) => {
    setInput(value)
    setFormError(null)

    // A new handle invalidates the run in flight: abort it immediately.
    if (rows) cancel()
    setScannedUsername(null)
  }

  const answered =
    rows?.filter((row) => row.status !== 'checking').length ?? 0

  return (
    <main className={`page${docked ? ' is-docked' : ''}`}>
      <header className="topbar">
        <span className="brand">
          <span className="brand-dot" aria-hidden="true" />
          {SITE_NAME}
        </span>
        <span className="topbar-note">{PLATFORMS.length} checks, one scan</span>
      </header>

      <h1>Is it taken?</h1>
      <p className="lede">
        Check one handle everywhere before you claim it. No accounts, no
        sign-ups.
      </p>

      <SearchBar
        barRef={barRef}
        value={input}
        error={formError}
        isScanning={isScanning}
        progress={answered / PLATFORMS.length}
        showHelp={rows === null}
        onChange={handleInput}
        onSubmit={handleSubmit}
      />

      <section className="stage" aria-label="Username check results">
        {rows ? (
          <ResultPanel
            rows={rows}
            username={scannedUsername}
            phase={phase}
            error={error}
            source={source}
            cachedAt={cachedAt}
            onRevalidate={handleRevalidate}
          />
        ) : (
          <PlatformList />
        )}
      </section>

      <footer className="footer">
        <span>
          Results come from public profile responses. Private, suspended or
          rate-limited profiles may show as unverified.
        </span>
        <span>made for the handle-hoarders</span>
      </footer>
    </main>
  )
}
