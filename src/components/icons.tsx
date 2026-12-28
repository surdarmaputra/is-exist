function Arrow({ path }: { path: string }) {
  return (
    <svg
      className="arrow"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={path} />
    </svg>
  )
}

export function ArrowRight() {
  return <Arrow path="M3 8h10M9 4l4 4-4 4" />
}

/** Marks a link that opens another site. */
export function ArrowOut() {
  return <Arrow path="M5 11 11 5M6 5h5v5" />
}
