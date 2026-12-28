import type { CSSProperties } from 'react'
import type { ScanRow } from '#/hooks/use-scan'
import { ArrowOut } from './icons'
import { PlatformLogo } from './platform-logo'
import { STATUS_COPY } from './status-copy'

interface ResultRowProps {
  row: ScanRow
  username: string | null
}

export function ResultRow({ row, username }: ResultRowProps) {
  const { platform, status, detail } = row
  const profileUrl = username ? (platform.profileUrl?.(username) ?? null) : null
  const actionLabel =
    status === 'taken' ? 'visit' : status === 'unknown' ? 'inspect' : null

  return (
    <li
      className="row"
      style={{ '--brand': platform.accent } as CSSProperties}
      data-motion
    >
      <PlatformLogo id={platform.id} />

      <span className="row-main">
        <a
          className="row-name"
          href={platform.homeUrl}
          target="_blank"
          rel="noreferrer noopener"
          title={`Open ${platform.name}`}
        >
          {platform.name}
        </a>
        {detail ? (
          <span className="row-detail" title={detail}>
            {detail}
          </span>
        ) : null}
      </span>

      <span className={`status status--${status}`}>
        {status === 'checking' ? (
          <>
            <span className="skeleton" aria-hidden="true" />
            <span className="sr-only">{STATUS_COPY.checking}</span>
          </>
        ) : (
          <>
            <span className="status-dot" aria-hidden="true" />
            {STATUS_COPY[status]}
          </>
        )}
      </span>

      {profileUrl && actionLabel ? (
        <a
          className="row-link"
          href={profileUrl}
          target="_blank"
          rel="noreferrer noopener"
        >
          {actionLabel}
          <span className="sr-only"> {platform.name} profile</span>
          <ArrowOut />
        </a>
      ) : null}
    </li>
  )
}
