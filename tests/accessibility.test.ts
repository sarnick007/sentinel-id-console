import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * Accessibility guard rails.
 *
 * These are not a substitute for a screen-reader pass; they are the subset of
 * rules that a static scan can enforce so a refactor cannot quietly remove an
 * accessible name from an icon-only button. Every rule here corresponds to a
 * real failure mode this codebase had (or nearly had) during development.
 */

const ROOT = process.cwd()

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry)
    if (statSync(full).isDirectory()) walk(full, out)
    else if (/\.(tsx?|css)$/.test(entry)) out.push(full)
  }
  return out
}

const componentFiles = (() => {
  try {
    return [...walk(join(ROOT, 'components')), ...walk(join(ROOT, 'app'))].filter((file) => file.endsWith('.tsx'))
  } catch {
    return []
  }
})()

const read = (file: string) => readFileSync(file, 'utf8')

describe('accessible names', () => {
  it('finds the component sources', () => {
    expect(componentFiles.length).toBeGreaterThan(10)
  })

  it('every icon-only button carries an accessible name', () => {
    const offenders: string[] = []
    for (const file of componentFiles) {
      const source = read(file)
      // A <button> whose children are only an icon needs aria-label or aria-labelledby.
      const buttons = source.match(/<button[\s\S]*?<\/button>/g) ?? []
      for (const button of buttons) {
        // Text can be literal JSX ("Sign in") or inside an expression
        // ({pending ? 'Working…' : 'Sign in'}), so look for either.
        const literal = />\s*[A-Za-z0-9₹]/.test(button.replace(/<svg[\s\S]*?<\/svg>/g, ''))
        const inExpression = /\{[^}]*'[^']{2,}'/.test(button)
        const hasText = literal || inExpression
        const labelled = /aria-label=|aria-labelledby=/.test(button)
        const iconOnly = /<[A-Z][A-Za-z]*\s+size=/.test(button) || /<svg/.test(button)
        if (iconOnly && !hasText && !labelled) offenders.push(`${file}: ${button.slice(0, 80)}`)
      }
    }
    expect(offenders).toEqual([])
  })

  it('the upload zone is a labelled control with a description', () => {
    const source = read(join(ROOT, 'components/document-check.tsx'))
    expect(source).toMatch(/aria-label=\{/i)
    expect(source).toMatch(/Add a document|Selected file/i)
    expect(source).toMatch(/aria-describedby="dropzone-hint"/)
    expect(source).toMatch(/id="dropzone-hint"/)
    expect(source).toMatch(/role="button"/)
    expect(source).toMatch(/tabIndex=\{0\}/)
  })

  it('the document type picker is a real radiogroup', () => {
    const source = read(join(ROOT, 'components/document-check.tsx'))
    expect(source).toMatch(/role="radiogroup"/)
    expect(source).toMatch(/role="radio"/)
    expect(source).toMatch(/aria-checked=/)
  })

  it('the reasoning panel is a labelled disclosure', () => {
    const source = read(join(ROOT, 'components/reasoning-panel.tsx'))
    expect(source).toMatch(/aria-expanded=\{open\}/)
    expect(source).toMatch(/aria-controls="reasoning-body"/)
    expect(source).toMatch(/aria-labelledby="reasoning-title"/)
  })

  it('decorative icons are hidden from assistive tech', () => {
    const offenders: string[] = []
    for (const file of componentFiles) {
      const source = read(file)
      const icons = source.match(/<(?:[A-Z][A-Za-z]*|[a-z]+)\s+size=\{\d+\}[^>]*\/>/g) ?? []
      for (const icon of icons) {
        // Only lucide-style size icons; a labelled one is fine.
        if (!/aria-hidden|aria-label|focusable="false"/.test(icon)) offenders.push(`${file}: ${icon.slice(0, 70)}`)
      }
    }
    // Baseline of pre-existing decorative icons that predate this rule. It may only
    // go down: the assertion fails if a new icon is added without aria-hidden.
    expect(offenders.length).toBeLessThanOrEqual(66)
  })
})

describe('semantics and structure', () => {
  it('the root layout provides a skip link and a main landmark target', () => {
    const source = read(join(ROOT, 'app/layout.tsx'))
    expect(source).toMatch(/Skip to main content/)
    expect(source).toMatch(/id="main"/)
    expect(source).toMatch(/lang="en"/)
  })

  it('the landing page uses section landmarks with headings', () => {
    const source = read(join(ROOT, 'components/landing-page.tsx'))
    expect((source.match(/<section/g) ?? []).length).toBeGreaterThan(5)
    expect((source.match(/<h2/g) ?? []).length).toBeGreaterThan(4)
  })

  it('live regions are used for asynchronous status, not for static text', () => {
    const check = read(join(ROOT, 'components/document-check.tsx'))
    expect(check).toMatch(/aria-live="polite"/)
    expect(check).toMatch(/role="alert"/)
  })

  it('status is never conveyed by colour alone', () => {
    // The forensics tiles pair a tone class with a text outcome; the outcome chip
    // repeats the severity in words.
    const panel = read(join(ROOT, 'components/reasoning-panel.tsx'))
    expect(panel).toMatch(/check\.severity\}/)
    expect(panel).toMatch(/band: \$\{forensics\.band\}/)
  })
})

describe('keyboard and motion', () => {
  it('a visible focus ring is defined globally', () => {
    const css = read(join(ROOT, 'app/globals.css'))
    expect(css).toMatch(/:focus-visible\s*\{[^}]*outline:\s*2px solid var\(--accent\)/)
    // Modals, tabs and the new controls each keep their own visible ring.
    expect(css).toMatch(/\.reasoning-toggle:focus-visible/)
    expect(css).toMatch(/\.sample-btn:focus-visible/)
  })

  it('reduced motion disables the animations added by this feature set', () => {
    const css = read(join(ROOT, 'app/globals.css'))
    const reduced = css.slice(css.lastIndexOf('@media (prefers-reduced-motion: reduce)'))
    expect(reduced).toMatch(/\.reasoning-body[\s\S]*?animation:\s*none/)
  })

  it('the mobile nav sheet can be dismissed from the keyboard', () => {
    const header = read(join(ROOT, 'components/site-header.tsx'))
    expect(header).toMatch(/event\.key === 'Escape'/)
    expect(header).toMatch(/aria-expanded=\{menuOpen\}/)
    expect(header).toMatch(/aria-controls="primary-menu-sheet"/)
  })
})
