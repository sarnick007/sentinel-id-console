import Link from 'next/link'
import { ShieldCheck } from 'lucide-react'
import { ThemeToggle } from '@/components/theme-toggle'

const LINKS = [
  { href: '/#product', label: 'Product' },
  { href: '/#workflow', label: 'How it works' },
  { href: '/#security', label: 'Security' },
  { href: '/#developers', label: 'API' },
  { href: '/pricing', label: 'Pricing' },
]

export function SiteHeader({ signedIn = false }: { signedIn?: boolean }) {
  return (
    <header className="nav-shell">
      <div className="wrap nav-inner">
        <Link href="/" className="brand" aria-label="SENTINEL-ID home">
          <span className="brand-mark" aria-hidden="true">
            <ShieldCheck size={17} />
          </span>
          <span>
            SENTINEL-ID
            <small>VERIFIED ACTION PLATFORM</small>
          </span>
        </Link>

        <nav className="nav-links" aria-label="Primary">
          {LINKS.map((link) => (
            <Link key={link.href} href={link.href}>
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="nav-cta">
          <ThemeToggle />
          {signedIn ? (
            <Link href="/console" className="btn primary sm">
              Open workspace
            </Link>
          ) : (
            <>
              <Link href="/sign-in" className="btn ghost sm">
                Sign in
              </Link>
              <Link href="/sign-up" className="btn primary sm">
                Start free
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  )
}
