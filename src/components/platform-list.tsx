import type { CSSProperties } from 'react'
import { PLATFORMS } from '#/lib/platforms'
import { ArrowOut } from './icons'
import { PlatformLogo } from './platform-logo'

export function PlatformList() {
  return (
    <div className="platforms">
      <h2>One handle, {PLATFORMS.length} doors.</h2>
      <ul className="platform-list">
        {PLATFORMS.map((platform) => (
          <li key={platform.id}>
            <a
              className="platform"
              href={platform.homeUrl}
              target="_blank"
              rel="noreferrer noopener"
              title={`Open ${platform.name}`}
              style={{ '--brand': platform.accent } as CSSProperties}
            >
              <PlatformLogo id={platform.id} />
              {platform.name}
              <ArrowOut />
            </a>
          </li>
        ))}
      </ul>
    </div>
  )
}
