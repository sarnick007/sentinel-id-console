'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Menu, ShieldCheck, X } from 'lucide-react'
import { ThemeToggle } from '@/components/theme-toggle'

const LINKS = [
  { href: '/#product', label: 'Product', section: 'product' },
  { href: '/#workflow', label: 'How it works', section: 'workflow' },
  { href: '/#security', label: 'Security', section: 'security' },
  { href: '/#developers', label: 'API', section: 'developers' },
  { href: '/pricing', label: 'Pricing', section: null },
  { href: '/check', label: 'Check a document', section: null },
]

export function SiteHeader({ signedIn = false }: { signedIn?: boolean }) {
  const pathname = usePathname()
  const [scrolled, setScrolled] = useState(false)
  const [active, setActive] = useState<string | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement | null>(null)
  const burgerRef = useRef<HTMLButtonElement | null>(null)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  // Highlight the section currently in view. IntersectionObserver rather than
  // scroll maths so it stays correct on short viewports and inside the preview frame.
  useEffect(() => {
    if (pathname !== '/') {
      setActive(null)
      return
    }
    const ids = LINKS.map((link) => link.section).filter((id): id is string => Boolean(id))
    const elements = ids.map((id) => document.getElementById(id)).filter((el): el is HTMLElement => Boolean(el))
    if (!elements.length) return
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0]
        if (visible) setActive(visible.target.id)
      },
      { rootMargin: '-40% 0px -50% 0px', threshold: [0.1, 0.5] },
    )
    elements.forEach((element) => observer.observe(element))
    return () => observer.disconnect()
  }, [pathname])

  useEffect(() => {
    setMenuOpen(false)
  }, [pathname])

  // Closing the sheet returns focus to the button; leaving it inside a removed
  // subtree drops keyboard users back to the top of the page.
  useEffect(() => {
    if (!menuOpen) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false)
        burgerRef.current?.focus()
      }
    }
    const onPointer = (event: PointerEvent) => {
      const target = event.target as Node | null
      if (!target) return
      if (menuRef.current?.contains(target) || burgerRef.current?.contains(target)) return
      setMenuOpen(false)
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('pointerdown', onPointer)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('pointerdown', onPointer)
    }
  }, [menuOpen])

  return (
    <header className={`nav-shell ${scrolled ? 'scrolled' : ''}`}>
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
          {LINKS.map((link) => {
            const isActive = link.section ? active === link.section : pathname === link.href
            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={isActive ? 'page' : undefined}
                style={isActive ? { color: 'var(--ink)' } : undefined}
              >
                {link.label}
              </Link>
            )
          })}
        </nav>

        <div className="nav-cta">
          <ThemeToggle />
          {signedIn ? (
            <Link href="/console" className="btn primary sm">
              Open workspace
            </Link>
          ) : (
            <>
              <Link href="/sign-in" className="btn ghost sm nav-signin">
                Sign in
              </Link>
              <Link href="/sign-up" className="btn primary sm">
                Start free
              </Link>
            </>
          )}
          <button
            ref={burgerRef}
            type="button"
            aria-controls="primary-menu-sheet"
            className="icon-btn nav-burger"
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((value) => !value)}
          >
            {menuOpen ? <X size={17} /> : <Menu size={17} />}
          </button>
        </div>
      </div>

      {menuOpen && (
        <div className="nav-sheet" id="primary-menu-sheet" ref={menuRef}>
          {LINKS.map((link, index) => (
            <Link
              key={link.href}
              href={link.href}
              className="nav-sheet-link"
              style={{ animationDelay: `${index * 30}ms` }}
              onClick={() => setMenuOpen(false)}
            >
              {link.label}
            </Link>
          ))}
          <Link href={signedIn ? '/console' : '/sign-up'} className="btn primary block" onClick={() => setMenuOpen(false)}>
            {signedIn ? 'Open workspace' : 'Start free'}
          </Link>
        </div>
      )}
    </header>
  )
}
