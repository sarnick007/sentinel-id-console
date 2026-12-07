export default function Loading() {
  return (
    <div style={{ minHeight: '60vh', display: 'grid', placeItems: 'center', gap: 10 }}>
      <span className="dot live" />
      <span className="section-label">Preparing the console…</span>
    </div>
  )
}
