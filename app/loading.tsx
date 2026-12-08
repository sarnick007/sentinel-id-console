export default function Loading() {
  // Deliberately quiet: a full-screen spinner flashes on a fast dynamic route and
  // looks like a bug in a demo recording. A thin indeterminate bar reads as
  // "working" without moving the layout.
  return (
    <div aria-busy="true" aria-live="polite" style={{ padding: '2px 0' }}>
      <span className="sr-only">Loading</span>
      <div className="top-progress" />
    </div>
  )
}
