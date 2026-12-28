import type { RowStatus } from '#/lib/platforms'

export const STATUS_COPY: Record<RowStatus, string> = {
  checking: 'checking',
  taken: 'taken',
  available: 'free',
  unknown: 'unverified',
}
