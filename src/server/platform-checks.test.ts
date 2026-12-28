import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { PlatformId } from '#/lib/platforms'
import { PLATFORM_CHECKS } from './platform-checks'

type Reply = () => Response | Promise<Response>

const fetchMock = vi.fn<(url: string, init: RequestInit) => Promise<Response>>()

const status =
  (code: number, headers?: Record<string, string>): Reply =>
  () =>
    new Response(null, { status: code, headers })
const page =
  (body: string): Reply =>
  () =>
    new Response(body)
const json =
  (body: unknown, init?: ResponseInit): Reply =>
  () =>
    Response.json(body, init)
const networkError: Reply = () => Promise.reject(new TypeError('fetch failed'))

/** Replies in order; a request beyond the list fails the test. */
function replyInOrder(...replies: Reply[]) {
  fetchMock.mockImplementation(async (url) => {
    const reply = replies.shift()
    if (!reply) throw new Error(`unexpected request to ${url}`)
    return reply()
  })
}

/** Replies by the first URL fragment that matches. */
function replyByUrl(routes: Record<string, Reply>) {
  fetchMock.mockImplementation(async (url) => {
    const match = Object.keys(routes).find((part) => url.includes(part))
    if (!match) throw new Error(`unexpected request to ${url}`)
    return routes[match]()
  })
}

const check = (id: PlatformId, signal = new AbortController().signal) =>
  PLATFORM_CHECKS[id]('someone', signal)

async function settle<T>(outcome: Promise<T>, ms = 2_000): Promise<T> {
  await vi.advanceTimersByTimeAsync(ms)
  return outcome
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  fetchMock.mockReset()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('retry', () => {
  it.each([429, 502, 503, 504])('tries once more after HTTP %i', async (code) => {
    replyInOrder(status(code), status(200))
    expect(await settle(check('github'))).toEqual({ status: 'taken' })
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('tries once more after a network error', async () => {
    replyInOrder(networkError, status(404))
    expect(await settle(check('github'))).toEqual({ status: 'available' })
  })

  it('gives up after the second failure', async () => {
    replyInOrder(status(503), status(503))
    expect(await settle(check('github'))).toEqual({
      status: 'unknown',
      detail: 'HTTP 503',
    })
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('waits one second by default', async () => {
    replyInOrder(status(503), status(200))
    const outcome = check('github')
    await vi.advanceTimersByTimeAsync(999)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(1)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    await outcome
  })

  it('waits as long as a short Retry-After asks', async () => {
    replyInOrder(status(429, { 'retry-after': '2' }), status(200))
    const outcome = check('github')
    await vi.advanceTimersByTimeAsync(1_999)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(1)
    expect(await outcome).toEqual({ status: 'taken' })
  })

  it('does not retry when Retry-After is longer than two seconds', async () => {
    const inOneMinute = new Date(Date.now() + 60_000).toUTCString()

    for (const retryAfter of ['3', inOneMinute]) {
      fetchMock.mockClear()
      replyInOrder(status(429, { 'retry-after': retryAfter }))
      expect(await settle(check('github'))).toEqual({
        status: 'unknown',
        detail: 'HTTP 429',
      })
      expect(fetchMock).toHaveBeenCalledTimes(1)
    }
  })

  it("follows Discord's retry_after", async () => {
    replyInOrder(
      json({ retry_after: 1.5 }, { status: 429 }),
      json({ taken: false }),
    )
    expect(await settle(check('discord'))).toEqual({ status: 'available' })

    fetchMock.mockClear()
    replyInOrder(json({ retry_after: 30 }, { status: 429 }))
    expect(await settle(check('discord'))).toEqual({
      status: 'unknown',
      detail: 'rate limited — retry later',
    })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it.each([403, 404, 500])('does not retry HTTP %i', async (code) => {
    replyInOrder(status(code))
    await settle(check('github'))
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('never retries Reddit', async () => {
    for (const reply of [status(429), status(503), networkError]) {
      fetchMock.mockClear()
      replyInOrder(reply)
      expect((await settle(check('reddit'))).status).toBe('unknown')
      expect(fetchMock).toHaveBeenCalledTimes(1)
    }
  })

  it('stops when the visitor cancels during the pause', async () => {
    const abort = new AbortController()
    replyInOrder(status(503))
    const outcome = check('github', abort.signal)
    await vi.advanceTimersByTimeAsync(500)
    abort.abort()
    expect(await outcome).toEqual({ status: 'unknown', detail: 'cancelled' })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('keeps both tries under one time limit', async () => {
    replyInOrder(status(503), status(200))
    await settle(check('github'))
    const [first, second] = fetchMock.mock.calls
    expect(first[1].signal).toBe(second[1].signal)
  })
})

describe('x', () => {
  const SIGN_UP = 'api.x.com'
  const OEMBED = 'publish.x.com'

  it.each(['available', 'taken'])(
    'trusts the sign-up check when it says %s',
    async (reason) => {
      replyByUrl({ [SIGN_UP]: json({ reason }) })
      expect(await settle(check('x'))).toEqual({ status: reason })
      expect(fetchMock).toHaveBeenCalledTimes(1)
    },
  )

  it.each(['is_banned_word', 'invalid_username', 'improper_format'])(
    'asks the embed service about %s names',
    async (reason) => {
      replyByUrl({ [SIGN_UP]: json({ reason }), [OEMBED]: json({}) })
      expect(await settle(check('x'))).toEqual({ status: 'taken' })

      replyByUrl({ [SIGN_UP]: json({ reason }), [OEMBED]: status(404) })
      expect(await settle(check('x'))).toEqual({
        status: 'unknown',
        detail: 'not allowed on X',
      })
    },
  )

  it('asks the embed service when the sign-up check fails', async () => {
    replyByUrl({ [SIGN_UP]: status(403), [OEMBED]: json({}) })
    expect(await settle(check('x'))).toEqual({ status: 'taken' })
  })

  it("keeps the sign-up check's failure when the account is not found", async () => {
    replyByUrl({ [SIGN_UP]: status(403), [OEMBED]: status(404) })
    expect(await settle(check('x'))).toEqual({
      status: 'unknown',
      detail: 'HTTP 403',
    })

    replyByUrl({ [SIGN_UP]: networkError, [OEMBED]: status(404) })
    expect(await settle(check('x'))).toEqual({
      status: 'unknown',
      detail: 'network error',
    })
  })
})

describe('instagram', () => {
  const EMBED = '/someone/embed/'
  const PROFILE = 'instagram.com/someone/'
  const THREADS = 'threads.com'
  const found = page('"profile_pic_url":"x"')
  const nothing = page('<html>')

  it('does not ask further when the profile page answers', async () => {
    replyByUrl({ [PROFILE]: page('PolarisErrorRoot') })
    expect(await settle(check('instagram'))).toEqual({ status: 'available' })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('accepts the embed page or a Threads account as proof after a 429', async () => {
    replyByUrl({ [EMBED]: found, [PROFILE]: status(429), [THREADS]: nothing })
    expect(await settle(check('instagram'))).toEqual({ status: 'taken' })

    replyByUrl({ [EMBED]: nothing, [PROFILE]: status(429), [THREADS]: found })
    expect(await settle(check('instagram'))).toEqual({ status: 'taken' })
  })

  it('looks for proof behind a login wall too', async () => {
    replyByUrl({ [EMBED]: found, [PROFILE]: nothing, [THREADS]: nothing })
    expect(await settle(check('instagram'))).toEqual({ status: 'taken' })
  })

  it('stays unverified when the fallbacks find nothing', async () => {
    replyByUrl({ [EMBED]: nothing, [PROFILE]: status(429), [THREADS]: nothing })
    expect(await settle(check('instagram'))).toEqual({
      status: 'unknown',
      detail: 'HTTP 429',
    })
  })
})
