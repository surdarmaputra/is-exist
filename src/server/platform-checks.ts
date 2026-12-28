import { comDomainFor } from '#/lib/domain'
import { PLATFORM_IDS, type PlatformId } from '#/lib/platforms'
import {
  byDiscordAvailability,
  byFacebookPage,
  byHttpStatus,
  byMissingMarker,
  byPresenceMarker,
  byProfileMarkers,
  byRedditFeed,
  byTiktokOembed,
  byXAvailability,
  byXOembed,
  type CheckOutcome,
} from './classify'

const CHECK_TIMEOUT_MS = 8_000

const RETRY_STATUSES = new Set([429, 502, 503, 504])
const RETRY_DELAY_MS = 1_000
/** A platform asking for a longer pause than this is not asked again. */
const MAX_RETRY_DELAY_MS = 2_000

const DESKTOP_HEADERS: Record<string, string> = {
  // Public profile pages are happy to answer a plain browser-shaped request.
  'user-agent':
    'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  accept:
    'text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8',
  'accept-language': 'en-US,en;q=0.9',
}

// Instagram, Threads and Facebook only render public profile data for their
// mobile web clients; the desktop response is a login shell for every handle.
const MOBILE_HEADERS: Record<string, string> = {
  ...DESKTOP_HEADERS,
  'user-agent':
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
}

type Resolver = (response: Response) => Promise<CheckOutcome>

interface ProbeOptions {
  method?: 'GET' | 'POST'
  headers?: Record<string, string>
  body?: string
  redirect?: RequestRedirect
  /** Try once more after a passing failure. On unless set to false. */
  retry?: boolean
  timeoutMs?: number
}

/** `Retry-After` is either a number of seconds or an HTTP date. */
function retryAfterMs(header: string | null): number | null {
  if (!header) return null

  const seconds = Number(header)
  const delay = Number.isNaN(seconds)
    ? Date.parse(header) - Date.now()
    : seconds * 1_000

  return Number.isNaN(delay) ? null : Math.max(0, delay)
}

/** Discord puts the wait in the JSON body: `{ "retry_after": 1.5 }`. */
async function bodyRetryAfterMs(response: Response): Promise<number | null> {
  if (!response.headers.get('content-type')?.includes('application/json')) {
    return null
  }

  const data = (await response
    .clone()
    .json()
    .catch(() => null)) as { retry_after?: unknown } | null

  return typeof data?.retry_after === 'number' ? data.retry_after * 1_000 : null
}

/** How long to wait before a second try, or null when there should be none. */
async function retryDelay(response: Response): Promise<number | null> {
  if (!RETRY_STATUSES.has(response.status)) return null

  const requested = [
    retryAfterMs(response.headers.get('retry-after')),
    await bodyRetryAfterMs(response),
  ].filter((delay) => delay !== null)

  const delay = requested.length > 0 ? Math.max(...requested) : RETRY_DELAY_MS
  return delay <= MAX_RETRY_DELAY_MS ? delay : null
}

function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(signal.reason)

    const onAbort = () => {
      clearTimeout(timer)
      reject(signal.reason)
    }
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    signal.addEventListener('abort', onAbort, { once: true })
  })
}

async function sendWithRetry(
  send: () => Promise<Response>,
  signal: AbortSignal,
): Promise<Response> {
  let delay = RETRY_DELAY_MS

  try {
    const response = await send()
    const requested = await retryDelay(response)
    if (requested === null) return response

    void response.body?.cancel()
    delay = requested
  } catch (error) {
    if (signal.aborted) throw error
  }

  await sleep(delay, signal)
  return send()
}

async function probe(
  url: string,
  signal: AbortSignal,
  resolve: Resolver,
  options: ProbeOptions = {},
): Promise<CheckOutcome> {
  // One limit covers the first try, the pause and the second try.
  const limit = AbortSignal.any([
    signal,
    AbortSignal.timeout(options.timeoutMs ?? CHECK_TIMEOUT_MS),
  ])

  const send = () =>
    fetch(url, {
      method: options.method ?? 'GET',
      headers: { ...DESKTOP_HEADERS, ...options.headers },
      body: options.body,
      redirect: options.redirect ?? 'follow',
      signal: limit,
    })

  try {
    const response =
      options.retry === false ? await send() : await sendWithRetry(send, limit)

    return await resolve(response)
  } catch {
    if (!limit.aborted) return { status: 'unknown', detail: 'network error' }

    const timedOut =
      limit.reason instanceof DOMException &&
      limit.reason.name === 'TimeoutError'

    return { status: 'unknown', detail: timedOut ? 'timed out' : 'cancelled' }
  }
}

async function viaGitlabApi(response: Response): Promise<CheckOutcome> {
  if (!response.ok) {
    void response.body?.cancel()
    return { status: 'unknown', detail: `HTTP ${response.status}` }
  }

  const data: unknown = await response.json().catch(() => null)

  if (!Array.isArray(data)) {
    return { status: 'unknown', detail: 'unexpected response' }
  }

  return data.length > 0 ? { status: 'taken' } : { status: 'available' }
}

type Check = (username: string, signal: AbortSignal) => Promise<CheckOutcome>

function getCheck(
  buildUrl: (username: string) => string,
  resolve: Resolver,
  options: ProbeOptions = {},
): Check {
  return (username, signal) =>
    probe(buildUrl(username), signal, resolve, options)
}

/** Every request of a check that makes several shares one time limit. */
const withinCheckLimit = (signal: AbortSignal) =>
  AbortSignal.any([signal, AbortSignal.timeout(CHECK_TIMEOUT_MS)])

const threadsProfile = getCheck(
  (username) => `https://www.threads.com/@${encodeURIComponent(username)}`,
  byPresenceMarker('profile_pic_url'),
  { headers: MOBILE_HEADERS },
)

const instagramProfile = getCheck(
  (username) => `https://www.instagram.com/${encodeURIComponent(username)}/`,
  byProfileMarkers('profile_pic_url', 'PolarisErrorRoot'),
  { headers: MOBILE_HEADERS },
)

const instagramEmbed = getCheck(
  (username) =>
    `https://www.instagram.com/${encodeURIComponent(username)}/embed/`,
  byPresenceMarker('profile_pic_url'),
  { headers: MOBILE_HEADERS },
)

/**
 * When the profile page gives no answer, the embed page or a Threads account
 * under the same name can still prove the name is taken. Neither can prove it
 * is free: real accounts that turn embeds off look the same as missing ones.
 */
const checkInstagram: Check = async (username, signal) => {
  // BENCH ONLY, reverted before review: report every source's answer.
  const limit = withinCheckLimit(signal)
  const base = `https://www.instagram.com/${encodeURIComponent(username)}`
  const look = (label: string, url: string) =>
    probe(
      url,
      limit,
      async (response) => {
        const body = await response.text()
        const marks = [
          'profile_pic_url',
          'PolarisErrorRoot',
          'EmbedIsBroken',
        ].filter((mark) => body.includes(mark))
        return {
          status: 'unknown',
          detail: `${label}:${response.status},${new URL(response.url).pathname},${marks.join('+') || 'none'}`,
        }
      },
      { headers: MOBILE_HEADERS, retry: false },
    )
  const seen = await Promise.all([
    look('page', `${base}/`),
    look('embed', `${base}/embed/`),
    look('threads', `https://www.threads.com/@${encodeURIComponent(username)}`),
  ])
  return { status: 'unknown', detail: seen.map((o) => o.detail).join(' ; ') }
}

/**
 * X serves its app shell for every name, so ask the sign-up form's check. It
 * refuses short and reserved names without saying whether they are in use;
 * for those the post embed service knows existing accounts.
 */
const checkX: Check = async (username, signal) => {
  const limit = withinCheckLimit(signal)
  const outcome = await probe(
    `https://api.x.com/i/users/username_available.json?username=${encodeURIComponent(username)}`,
    limit,
    byXAvailability,
    // Leave time for the second question when this one hangs.
    { headers: { accept: 'application/json' }, timeoutMs: CHECK_TIMEOUT_MS / 2 },
  )
  if (outcome.status !== 'unknown' || limit.aborted) return outcome

  return probe(
    `https://publish.x.com/oembed?url=${encodeURIComponent(`https://x.com/${username}`)}`,
    limit,
    byXOembed(outcome),
    { headers: { accept: 'application/json' } },
  )
}

const profile = (buildUrl: (username: string) => string): Check =>
  getCheck(buildUrl, byHttpStatus)

export const PLATFORM_CHECKS: Record<PlatformId, Check> = {
  domain: async (username, signal) => {
    const domain = comDomainFor(username)

    if (!domain) {
      return { status: 'unknown', detail: 'not a valid .com label' }
    }

    return probe(
      `https://rdap.verisign.com/com/v1/domain/${domain}`,
      signal,
      byHttpStatus,
      { headers: { accept: 'application/rdap+json' } },
    )
  },
  threads: threadsProfile,
  instagram: checkInstagram,
  tiktok: (username, signal) =>
    probe(
      `https://www.tiktok.com/oembed?url=${encodeURIComponent(
        `https://www.tiktok.com/@${username}`,
      )}`,
      signal,
      byTiktokOembed,
      { headers: { accept: 'application/json' } },
    ),
  pinterest: getCheck(
    (username) => `https://www.pinterest.com/${encodeURIComponent(username)}/`,
    byMissingMarker('User not found.'),
  ),
  snapchat: getCheck(
    (username) =>
      `https://www.snapchat.com/add/${encodeURIComponent(username)}`,
    byHttpStatus,
    { headers: MOBILE_HEADERS },
  ),
  reddit: getCheck(
    (username) =>
      `https://www.reddit.com/user/${encodeURIComponent(username)}/.rss`,
    byRedditFeed,
    // Reddit allows about one request a minute, so a retry only burns quota.
    { headers: { accept: 'application/atom+xml' }, retry: false },
  ),
  discord: (username, signal) =>
    probe(
      'https://discord.com/api/v9/unique-username/username-attempt-unauthed',
      signal,
      byDiscordAvailability,
      {
        method: 'POST',
        headers: {
          accept: 'application/json',
          'content-type': 'application/json',
          origin: 'https://discord.com',
          referer: 'https://discord.com/',
        },
        body: JSON.stringify({ username }),
      },
    ),
  lemon8: getCheck(
    (username) => `https://www.lemon8-app.com/@${encodeURIComponent(username)}`,
    byHttpStatus,
    { headers: MOBILE_HEADERS },
  ),
  facebook: getCheck(
    (username) => `https://www.facebook.com/${encodeURIComponent(username)}`,
    byFacebookPage,
    { headers: MOBILE_HEADERS, redirect: 'manual' },
  ),
  github: profile(
    (username) => `https://github.com/${encodeURIComponent(username)}`,
  ),
  gitlab: getCheck(
    (username) =>
      `https://gitlab.com/api/v4/users?username=${encodeURIComponent(username)}`,
    viaGitlabApi,
  ),
  mastodon: profile(
    (username) =>
      `https://mastodon.social/@${encodeURIComponent(username)}`,
  ),
  youtube: profile(
    (username) => `https://www.youtube.com/@${encodeURIComponent(username)}`,
  ),
  x: checkX,
  telegram: getCheck(
    (username) => `https://t.me/${encodeURIComponent(username)}`,
    byPresenceMarker('tgme_page_title'),
  ),
  soundcloud: profile(
    (username) => `https://soundcloud.com/${encodeURIComponent(username)}`,
  ),
  dribbble: profile(
    (username) => `https://dribbble.com/${encodeURIComponent(username)}`,
  ),
  keybase: profile(
    (username) => `https://keybase.io/${encodeURIComponent(username)}`,
  ),
  devto: profile(
    (username) => `https://dev.to/${encodeURIComponent(username)}`,
  ),
  hackernews: getCheck(
    (username) =>
      `https://news.ycombinator.com/user?id=${encodeURIComponent(username)}`,
    byMissingMarker('No such user.'),
  ),
  steam: getCheck(
    (username) =>
      `https://steamcommunity.com/id/${encodeURIComponent(username)}`,
    byMissingMarker('The specified profile could not be found.'),
  ),
}

/** Keep the fan-out polite: six concurrent requests per scan. */
const CONCURRENCY = 6

export async function runScan(
  username: string,
  signal: AbortSignal,
  onResult: (id: PlatformId, outcome: CheckOutcome) => void,
): Promise<void> {
  const queue = [...PLATFORM_IDS]
  let cursor = 0

  const worker = async () => {
    while (!signal.aborted) {
      const id = queue[cursor++]
      if (!id) return

      let outcome: CheckOutcome
      try {
        outcome = await PLATFORM_CHECKS[id](username, signal)
      } catch {
        outcome = { status: 'unknown', detail: 'network error' }
      }

      if (signal.aborted) return
      onResult(id, outcome)
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(CONCURRENCY, queue.length) }, worker),
  )
}
