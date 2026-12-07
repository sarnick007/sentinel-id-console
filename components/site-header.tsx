import Link from 'next/link'
import { ShieldCheck } from 'lucide-react'
import { ThemeToggle } from '@/components/theme-toggle'

export function SiteHeader({ signedIn = false }: { signedIn?: boolean }) {
  return (
    <header className="site-header">
      <div className="site-header-inner">
        <Link href="/" className="brand" aria-label="SENTINEL-ID home">
          <span className="brand-mark" aria-hidden="true">
            <ShieldCheck size={17} />
          </span>
          <span>
            SENTINEL-ID
            <small>HUMAN INTENT → VERIFIED ACTION</small>
          </span>
        </Link>
        <nav className="site-nav" aria-label="Primary">
          <Link href="/#bridge">The bridge</Link>
          <Link href="/#pipeline">How it works</Link>
          <Link href="/#trust">Trust model</Link>
          <ThemeToggle />
          <Link href={signedIn ? '/console' : '/sign-in'} className="btn primary sm">
            {signedIn ? 'Open console' : 'Enter console'}
          </Link>
        </nav>
      </div>
    </header>
  )
}
