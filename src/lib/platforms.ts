import { comDomainFor } from './domain'

export const PLATFORM_IDS = [
  'domain',
  'threads',
  'instagram',
  'tiktok',
  'pinterest',
  'snapchat',
  'reddit',
  'discord',
  'lemon8',
  'facebook',
  'github',
  'gitlab',
  'mastodon',
  'youtube',
  'x',
  'telegram',
  'soundcloud',
  'dribbble',
  'keybase',
  'devto',
  'hackernews',
  'steam',
] as const

export type PlatformId = (typeof PLATFORM_IDS)[number]

export const CHECK_STATUSES = ['taken', 'available', 'unknown'] as const

/** Outcome of a single platform lookup. */
export type CheckStatus = (typeof CHECK_STATUSES)[number]

/** Client-side row state: resolved outcome, or still in flight. */
export type RowStatus = 'checking' | CheckStatus

export interface Platform {
  id: PlatformId
  name: string
  /** Brand-ish colour the logo takes on hover, dark enough to see on white. */
  accent: string
  /** The social network's main site, for people who want to explore it. */
  homeUrl: string
  /** Public profile URL, when the platform exposes one by username. */
  profileUrl?: (username: string) => string | null
}

export const PLATFORMS: readonly Platform[] = [
  {
    id: 'domain',
    name: '.com domain',
    accent: '#0f766e',
    homeUrl: 'https://www.verisign.com/domain-names/com-domain-names/',
    profileUrl: (username) => {
      const domain = comDomainFor(username)
      return domain ? `https://${domain}` : null
    },
  },
  {
    id: 'threads',
    name: 'Threads',
    accent: '#0f1419',
    homeUrl: 'https://www.threads.com',
    profileUrl: (username) => `https://www.threads.com/@${username}`,
  },
  {
    id: 'instagram',
    name: 'Instagram',
    accent: '#d62976',
    homeUrl: 'https://www.instagram.com',
    profileUrl: (username) => `https://www.instagram.com/${username}/`,
  },
  {
    id: 'tiktok',
    name: 'TikTok',
    accent: '#111111',
    homeUrl: 'https://www.tiktok.com',
    profileUrl: (username) => `https://www.tiktok.com/@${username}`,
  },
  {
    id: 'pinterest',
    name: 'Pinterest',
    accent: '#e60023',
    homeUrl: 'https://www.pinterest.com',
    profileUrl: (username) => `https://www.pinterest.com/${username}/`,
  },
  {
    id: 'snapchat',
    name: 'Snapchat',
    accent: '#968e00',
    homeUrl: 'https://www.snapchat.com',
    profileUrl: (username) => `https://www.snapchat.com/add/${username}`,
  },
  {
    id: 'reddit',
    name: 'Reddit',
    accent: '#ff4500',
    homeUrl: 'https://www.reddit.com',
    profileUrl: (username) => `https://www.reddit.com/user/${username}`,
  },
  {
    id: 'discord',
    name: 'Discord',
    accent: '#5865f2',
    homeUrl: 'https://discord.com',
  },
  {
    id: 'lemon8',
    name: 'Lemon8',
    accent: '#b38600',
    homeUrl: 'https://www.lemon8-app.com',
    profileUrl: (username) => `https://www.lemon8-app.com/@${username}`,
  },
  {
    id: 'facebook',
    name: 'Facebook',
    accent: '#1877f2',
    homeUrl: 'https://www.facebook.com',
    profileUrl: (username) => `https://www.facebook.com/${username}`,
  },
  {
    id: 'github',
    name: 'GitHub',
    accent: '#24292f',
    homeUrl: 'https://github.com',
    profileUrl: (username) => `https://github.com/${username}`,
  },
  {
    id: 'gitlab',
    name: 'GitLab',
    accent: '#e24329',
    homeUrl: 'https://gitlab.com',
    profileUrl: (username) => `https://gitlab.com/${username}`,
  },
  {
    id: 'mastodon',
    name: 'Mastodon',
    accent: '#6364ff',
    homeUrl: 'https://joinmastodon.org',
    profileUrl: (username) => `https://mastodon.social/@${username}`,
  },
  {
    id: 'youtube',
    name: 'YouTube',
    accent: '#ff0033',
    homeUrl: 'https://www.youtube.com',
    profileUrl: (username) => `https://www.youtube.com/@${username}`,
  },
  {
    id: 'x',
    name: 'X',
    accent: '#0f1419',
    homeUrl: 'https://x.com',
    profileUrl: (username) => `https://x.com/${username}`,
  },
  {
    id: 'telegram',
    name: 'Telegram',
    accent: '#229ed9',
    homeUrl: 'https://telegram.org',
    profileUrl: (username) => `https://t.me/${username}`,
  },
  {
    id: 'soundcloud',
    name: 'SoundCloud',
    accent: '#ff5500',
    homeUrl: 'https://soundcloud.com',
    profileUrl: (username) => `https://soundcloud.com/${username}`,
  },
  {
    id: 'dribbble',
    name: 'Dribbble',
    accent: '#ea4c89',
    homeUrl: 'https://dribbble.com',
    profileUrl: (username) => `https://dribbble.com/${username}`,
  },
  {
    id: 'keybase',
    name: 'Keybase',
    accent: '#ff6f21',
    homeUrl: 'https://keybase.io',
    profileUrl: (username) => `https://keybase.io/${username}`,
  },
  {
    id: 'devto',
    name: 'DEV',
    accent: '#0a0a0a',
    homeUrl: 'https://dev.to',
    profileUrl: (username) => `https://dev.to/${username}`,
  },
  {
    id: 'hackernews',
    name: 'Hacker News',
    accent: '#ff6600',
    homeUrl: 'https://news.ycombinator.com',
    profileUrl: (username) =>
      `https://news.ycombinator.com/user?id=${username}`,
  },
  {
    id: 'steam',
    name: 'Steam',
    accent: '#1b2838',
    homeUrl: 'https://steamcommunity.com',
    profileUrl: (username) =>
      `https://steamcommunity.com/id/${username}`,
  },
]

export interface PlatformResult {
  id: PlatformId
  status: CheckStatus
  /** Human-readable reason when the result is inconclusive. */
  detail?: string
}

export type ScanEvent =
  | { type: 'source'; source: 'live' | 'cache'; cachedAt?: string }
  | { type: 'result'; result: PlatformResult }
  | { type: 'done' }
  | { type: 'error'; message: string }
