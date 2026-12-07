import Link from 'next/link'

export default function NotFound() {
  return (
    <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24 }}>
      <div className="card card-pad" style={{ maxWidth: 480, display: 'grid', gap: 12 }}>
        <span className="eyebrow">404 / route not found</span>
        <h1 style={{ fontSize: 22 }}>That page does not exist.</h1>
        <p className="muted" style={{ fontSize: 14 }}>
          The bridge is still up. Head back to the landing page or open the officer console.
        </p>
        <div className="row">
          <Link className="btn primary" href="/">
            Landing page
          </Link>
          <Link className="btn ghost" href="/console">
            Officer console
          </Link>
        </div>
      </div>
    </main>
  )
}
