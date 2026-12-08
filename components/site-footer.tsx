import Link from 'next/link'

const COLUMNS = [
  {
    title: 'Product',
    links: [
      { href: '/check', label: 'Check a document (free)' },
      { href: '/#product', label: 'Document screening' },
      { href: '/#product', label: 'Intent triage' },
      { href: '/#workflow', label: 'Evidence pipeline' },
      { href: '/#developers', label: 'Developer API' },
      { href: '/pricing', label: 'Pricing' },
    ],
  },
  {
    title: 'Company',
    links: [
      { href: '/#security', label: 'Security & trust' },
      { href: '/#customers', label: 'Who it is for' },
      { href: '/#contact', label: 'Talk to us' },
      { href: '/pricing', label: 'Plans' },
    ],
  },
  {
    title: 'Legal',
    links: [
      { href: '/privacy', label: 'Privacy' },
      { href: '/terms', label: 'Terms' },
      { href: '/terms', label: 'Decision-support limits' },
    ],
  },
]

export function SiteFooter() {
  return (
    <footer className="footer-v2">
      <div className="wrap">
        <div className="footer-grid">
          <div className="footer-brand">
            <span className="brand" style={{ pointerEvents: 'none' }}>
              SENTINEL-ID
            </span>
            <p>
              Decision-support software that converts messy, real-world input into structured, verified actions — with a
              human accountable for every call.
            </p>
          </div>
          {COLUMNS.map((column) => (
            <div className="footer-col" key={column.title}>
              <h4>{column.title}</h4>
              {column.links.map((link) => (
                <Link key={`${column.title}-${link.label}`} href={link.href}>
                  {link.label}
                </Link>
              ))}
            </div>
          ))}
        </div>
        <div className="footer-legal">
          <span>© {new Date().getFullYear()} SENTINEL-ID Technologies. All rights reserved.</span>
          <span>Decision support only · not an identity determination · no government registry integration.</span>
        </div>
      </div>
    </footer>
  )
}
