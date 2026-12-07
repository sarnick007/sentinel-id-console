import Link from 'next/link'

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="site-footer-inner">
        <span>© {new Date().getFullYear()} SENTINEL-ID · Built for PromptWars (Google) · Decision support only</span>
        <span className="row" style={{ gap: 16 }}>
          <Link href="/privacy">Privacy</Link>
          <Link href="/terms">Terms</Link>
          <Link href="/sign-in">Officer sign-in</Link>
        </span>
      </div>
    </footer>
  )
}
