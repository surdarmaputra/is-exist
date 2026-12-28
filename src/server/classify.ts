import type { CheckStatus } from '#/lib/platforms'

export interface CheckOutcome {
  status: CheckStatus
  detail?: string
}

/**
 * A 404 (or 410) means the profile does not exist. Any other 2xx means the
 * profile was served, so the handle is taken. Everything else is inconclusive:
 * 403/429/5xx usually means the platform blocked the automated request.
 */
export async function byHttpStatus(response: Response): Promise<CheckOutcome> {
  void response.body?.cancel()

  if (response.status === 404 || response.status === 410) {
    return { status: 'available' }
  }

  if (response.ok) {
    return { status: 'taken' }
  }

  return { status: 'unknown', detail: `HTTP ${response.status}` }
}

async function bodyText(response: Response): Promise<string | null> {
  if (!response.ok) {
    void response.body?.cancel()
    return null
  }

  return response.text()
}

/**
 * Some platforms answer 200 for both cases and render the missing-profile
 * marker only when the handle is free.
 */
export function byMissingMarker(marker: string) {
  return async (response: Response): Promise<CheckOutcome> => {
    const body = await bodyText(response)

    if (body === null) {
      return { status: 'unknown', detail: `HTTP ${response.status}` }
    }

    return body.includes(marker)
      ? { status: 'available' }
      : { status: 'taken' }
  }
}

/**
 * The inverse: the page only carries the profile markup when the handle
 * exists (Telegram renders a contact prompt otherwise).
 */
export function byPresenceMarker(marker: string) {
  return async (response: Response): Promise<CheckOutcome> => {
    const body = await bodyText(response)

    if (body === null) {
      return { status: 'unknown', detail: `HTTP ${response.status}` }
    }

    return body.includes(marker)
      ? { status: 'taken' }
      : { status: 'available' }
  }
}

/**
 * Sometimes one marker proves the profile exists and a different one only
 * appears when it is missing. Anything carrying neither is inconclusive.
 */
export function byProfileMarkers(present: string, missing: string) {
  return async (response: Response): Promise<CheckOutcome> => {
    const body = await bodyText(response)

    if (body === null) {
      return { status: 'unknown', detail: `HTTP ${response.status}` }
    }

    if (body.includes(present)) {
      return { status: 'taken' }
    }

    if (body.includes(missing)) {
      return { status: 'available' }
    }

    return { status: 'unknown', detail: 'no profile data' }
  }
}

/** Facebook serves public profiles directly and redirects missing names away. */
export async function byFacebookPage(
  response: Response,
): Promise<CheckOutcome> {
  void response.body?.cancel()

  if (response.status === 200) {
    return { status: 'taken' }
  }

  if (response.status === 404) {
    return { status: 'available' }
  }

  if (response.status === 302) {
    const location = response.headers.get('location')

    if (location === null) {
      return { status: 'unknown', detail: 'unexpected redirect' }
    }

    try {
      const url = new URL(location, 'https://www.facebook.com')
      const segments = url.pathname.split('/').filter(Boolean)

      if (url.hostname === 'www.facebook.com' && url.pathname.startsWith('/@')) {
        return { status: 'taken' }
      }

      if (
        url.hostname === 'm.facebook.com' &&
        segments.length === 1 &&
        segments[0] !== 'login'
      ) {
        return { status: 'available' }
      }
    } catch {
      // Fall through to the unknown outcome for an unparseable redirect.
    }

    return { status: 'unknown', detail: 'unexpected redirect' }
  }

  return { status: 'unknown', detail: `HTTP ${response.status}` }
}

/** TikTok's public oEmbed endpoint knows existing creators and returns 400 otherwise. */
export async function byTiktokOembed(
  response: Response,
): Promise<CheckOutcome> {
  void response.body?.cancel()

  if (response.ok) {
    return { status: 'taken' }
  }

  if (response.status === 400 || response.status === 404) {
    return { status: 'available' }
  }

  return { status: 'unknown', detail: `HTTP ${response.status}` }
}

/** Discord's unauthenticated registration check returns `{ taken: boolean }`. */
export async function byDiscordAvailability(
  response: Response,
): Promise<CheckOutcome> {
  if (!response.ok) {
    void response.body?.cancel()
    return {
      status: 'unknown',
      detail:
        response.status === 429 ? 'rate limited — retry later' : `HTTP ${response.status}`,
    }
  }

  const data = (await response.json().catch(() => null)) as {
    taken?: unknown
  } | null

  if (typeof data?.taken !== 'boolean') {
    return { status: 'unknown', detail: 'unexpected response' }
  }

  return { status: data.taken ? 'taken' : 'available' }
}

/**
 * X's sign-up check. Only `available` and `taken` are answers; other reasons
 * (reserved, too short, malformed) say X refuses the name, not who has it.
 */
export async function byXAvailability(
  response: Response,
): Promise<CheckOutcome> {
  if (!response.ok) {
    void response.body?.cancel()
    return { status: 'unknown', detail: `HTTP ${response.status}` }
  }

  const data = (await response.json().catch(() => null)) as {
    reason?: unknown
  } | null

  if (typeof data?.reason !== 'string') {
    return { status: 'unknown', detail: 'unexpected response' }
  }

  if (data.reason === 'available' || data.reason === 'taken') {
    return { status: data.reason }
  }

  return { status: 'unknown', detail: 'not allowed on X' }
}

/**
 * X's embed service answers 200 for existing accounts. Its 404 does not prove
 * a name is free, so the sign-up check's own outcome stands.
 */
export function byXOembed(signupOutcome: CheckOutcome) {
  return async (response: Response): Promise<CheckOutcome> => {
    void response.body?.cancel()

    if (response.ok) {
      return { status: 'taken' }
    }

    return response.status === 404
      ? signupOutcome
      : { status: 'unknown', detail: `HTTP ${response.status}` }
  }
}

/** Reddit's feed answers 404 for real users too, so only a 200 is proof. */
export async function byRedditFeed(response: Response): Promise<CheckOutcome> {
  void response.body?.cancel()

  return response.status === 200
    ? { status: 'taken' }
    : { status: 'unknown', detail: 'Reddit hides this' }
}
