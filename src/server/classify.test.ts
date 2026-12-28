import { describe, expect, it } from 'vitest'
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
} from './classify'

describe('byHttpStatus', () => {
  it('treats 404 and 410 as available', async () => {
    expect(await byHttpStatus(new Response(null, { status: 404 }))).toEqual({
      status: 'available',
    })
    expect(await byHttpStatus(new Response(null, { status: 410 }))).toEqual({
      status: 'available',
    })
  })

  it('treats any other success as taken', async () => {
    expect(await byHttpStatus(new Response('profile', { status: 200 }))).toEqual(
      { status: 'taken' },
    )
  })

  it('reports blocks and server errors as unknown with the status', async () => {
    expect(await byHttpStatus(new Response(null, { status: 403 }))).toEqual({
      status: 'unknown',
      detail: 'HTTP 403',
    })
    expect(await byHttpStatus(new Response(null, { status: 503 }))).toEqual({
      status: 'unknown',
      detail: 'HTTP 503',
    })
  })
})

describe('byMissingMarker', () => {
  const resolve = byMissingMarker('No such user.')

  it('detects the missing-profile marker', async () => {
    const response = new Response('<p>No such user.</p>', { status: 200 })
    expect(await resolve(response)).toEqual({ status: 'available' })
  })

  it('assumes a profile page without the marker is taken', async () => {
    const response = new Response('<p>karma: 42</p>', { status: 200 })
    expect(await resolve(response)).toEqual({ status: 'taken' })
  })

  it('never guesses when the response is not a success', async () => {
    const response = new Response('rate limited', { status: 429 })
    expect(await resolve(response)).toEqual({
      status: 'unknown',
      detail: 'HTTP 429',
    })
  })
})

describe('byPresenceMarker', () => {
  const resolve = byPresenceMarker('tgme_page_title')

  it('marks a page carrying the profile marker as taken', async () => {
    const response = new Response('<div class="tgme_page_title">', {
      status: 200,
    })
    expect(await resolve(response)).toEqual({ status: 'taken' })
  })

  it('marks a page without the profile marker as available', async () => {
    const response = new Response('<div class="tgme_page_action">', {
      status: 200,
    })
    expect(await resolve(response)).toEqual({ status: 'available' })
  })

  it('never guesses when the response is not a success', async () => {
    const response = new Response('blocked', { status: 403 })
    expect(await resolve(response)).toEqual({
      status: 'unknown',
      detail: 'HTTP 403',
    })
  })
})

describe('byProfileMarkers', () => {
  const resolve = byProfileMarkers('profile_pic_url', 'PolarisErrorRoot')

  it('marks a page carrying the profile marker as taken', async () => {
    const response = new Response('<img src="profile_pic_url">', {
      status: 200,
    })
    expect(await resolve(response)).toEqual({ status: 'taken' })
  })

  it('marks a page with only the missing marker as available', async () => {
    const response = new Response('<div id="PolarisErrorRoot">', {
      status: 200,
    })
    expect(await resolve(response)).toEqual({ status: 'available' })
  })

  it('leaves a page with neither marker unknown', async () => {
    const response = new Response('<form>Log in</form>', { status: 200 })
    expect(await resolve(response)).toEqual({
      status: 'unknown',
      detail: 'no profile data',
    })
  })

  it('lets the present marker win when both appear', async () => {
    const response = new Response(
      '<img src="profile_pic_url"><div id="PolarisErrorRoot">',
      { status: 200 },
    )
    expect(await resolve(response)).toEqual({ status: 'taken' })
  })

  it('never guesses when the response is not a success', async () => {
    const response = new Response('rate limited', { status: 429 })
    expect(await resolve(response)).toEqual({
      status: 'unknown',
      detail: 'HTTP 429',
    })
  })
})

describe('byFacebookPage', () => {
  it('treats a rendered profile as taken', async () => {
    expect(await byFacebookPage(new Response('<html>', { status: 200 }))).toEqual(
      { status: 'taken' },
    )
  })

  it('treats a 404 as available', async () => {
    expect(
      await byFacebookPage(new Response(null, { status: 404 })),
    ).toEqual({ status: 'available' })
  })

  it('treats a redirect to the @ profile as taken', async () => {
    const response = new Response(null, {
      status: 302,
      headers: {
        location: 'https://www.facebook.com/@NASA/?hr=1&eav=abc',
      },
    })
    expect(await byFacebookPage(response)).toEqual({ status: 'taken' })
  })

  it('treats a redirect to the mobile missing-name page as available', async () => {
    const response = new Response(null, {
      status: 302,
      headers: {
        location: 'https://m.facebook.com/nasa?wtsid=abc',
      },
    })
    expect(await byFacebookPage(response)).toEqual({ status: 'available' })
  })

  it('does not guess on a login redirect', async () => {
    for (const location of [
      'https://m.facebook.com/login/?next=%2Fnasa',
      'https://www.facebook.com/login/',
    ]) {
      const response = new Response(null, {
        status: 302,
        headers: { location },
      })
      expect(await byFacebookPage(response)).toEqual({
        status: 'unknown',
        detail: 'unexpected redirect',
      })
    }
  })

  it('does not guess when a redirect has no location', async () => {
    expect(
      await byFacebookPage(new Response(null, { status: 302 })),
    ).toEqual({
      status: 'unknown',
      detail: 'unexpected redirect',
    })
  })

  it('does not guess when Facebook refuses the request', async () => {
    expect(await byFacebookPage(new Response(null, { status: 429 }))).toEqual({
      status: 'unknown',
      detail: 'HTTP 429',
    })
  })
})

describe('byTiktokOembed', () => {
  it('treats a creator oEmbed response as taken', async () => {
    expect(
      await byTiktokOembed(new Response('{"title":"x"}', { status: 200 })),
    ).toEqual({ status: 'taken' })
  })

  it('treats the missing-creator 400 as available', async () => {
    expect(
      await byTiktokOembed(new Response('{"code":400}', { status: 400 })),
    ).toEqual({ status: 'available' })
  })

  it('does not guess on rate limits', async () => {
    expect(await byTiktokOembed(new Response(null, { status: 429 }))).toEqual({
      status: 'unknown',
      detail: 'HTTP 429',
    })
  })
})

describe('byDiscordAvailability', () => {
  it('reads the availability flag both ways', async () => {
    expect(
      await byDiscordAvailability(Response.json({ taken: true })),
    ).toEqual({ status: 'taken' })
    expect(
      await byDiscordAvailability(Response.json({ taken: false })),
    ).toEqual({ status: 'available' })
  })

  it('does not guess on an unexpected payload', async () => {
    expect(await byDiscordAvailability(Response.json({ ok: true }))).toEqual({
      status: 'unknown',
      detail: 'unexpected response',
    })
  })

  it('does not guess when the endpoint is throttled', async () => {
    expect(
      await byDiscordAvailability(new Response(null, { status: 429 })),
    ).toEqual({ status: 'unknown', detail: 'rate limited — retry later' })
  })
})

describe('byXAvailability', () => {
  it('reads available and taken', async () => {
    for (const reason of ['available', 'taken']) {
      expect(await byXAvailability(Response.json({ reason }))).toEqual({
        status: reason,
      })
    }
  })

  it('does not read a refused name as an answer', async () => {
    for (const reason of [
      'is_banned_word',
      'invalid_username',
      'improper_format',
    ]) {
      expect(await byXAvailability(Response.json({ reason }))).toEqual({
        status: 'unknown',
        detail: 'not allowed on X',
      })
    }
  })

  it('does not guess on an unexpected payload or a failed request', async () => {
    expect(await byXAvailability(new Response('<html>'))).toEqual({
      status: 'unknown',
      detail: 'unexpected response',
    })
    expect(await byXAvailability(new Response(null, { status: 429 }))).toEqual({
      status: 'unknown',
      detail: 'HTTP 429',
    })
  })
})

describe('byXOembed', () => {
  const signup = { status: 'unknown', detail: 'not allowed on X' } as const
  const resolve = byXOembed(signup)

  it('treats an embeddable account as taken', async () => {
    expect(await resolve(Response.json({}))).toEqual({ status: 'taken' })
  })

  it('keeps the sign-up outcome on a 404', async () => {
    expect(await resolve(new Response(null, { status: 404 }))).toEqual(signup)
  })

  it('reports its own failure otherwise', async () => {
    expect(await resolve(new Response(null, { status: 403 }))).toEqual({
      status: 'unknown',
      detail: 'HTTP 403',
    })
  })
})

describe('byRedditFeed', () => {
  it('treats a served feed as taken', async () => {
    expect(await byRedditFeed(new Response('<feed>'))).toEqual({
      status: 'taken',
    })
  })

  it('never reads a 404 or 429 as free', async () => {
    for (const status of [404, 429]) {
      expect(await byRedditFeed(new Response(null, { status }))).toEqual({
        status: 'unknown',
        detail: 'Reddit hides this',
      })
    }
  })
})
