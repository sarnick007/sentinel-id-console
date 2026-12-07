import Link from 'next/link'
import { SiteHeader } from '@/components/site-header'
import { SiteFooter } from '@/components/site-footer'

export const metadata = { title: 'Terms of use' }

export default function TermsPage() {
  return (
    <>
      <SiteHeader />
      <main className="policy">
        <Link href="/" className="back">
          ← Back to SENTINEL-ID
        </Link>
        <p className="eyebrow" style={{ marginTop: 18 }}>
          Terms
        </p>
        <h1>Terms of use</h1>
        <p className="updated">Prototype · not a legal identity determination</p>

        <h2>Decision support only</h2>
        <p>
          Confidence scores, OCR extraction, QR reconciliation and model findings are aids for trained people. No output is
          proof of authenticity, eligibility or wrongdoing, and no output may be used as the sole basis for an enforcement,
          medical, immigration or eligibility decision.
        </p>

        <h2>Emergencies</h2>
        <p>
          SENTINEL-ID is not an emergency service. It does not place calls, dispatch responders or monitor anything in real
          time. In a life-threatening situation, call 112 (India) immediately and do not wait for this application.
        </p>

        <h2>Lawful use</h2>
        <p>
          Use the console only for authorised screening work. Follow your organisation’s procedures and applicable Indian
          law, including the Digital Personal Data Protection Act, 2023. Do not upload documents you are not authorised to
          process.
        </p>

        <h2>Known limitations</h2>
        <ul>
          <li>Computer vision and OCR can fail on glare, blur, cropped captures, unusual scripts and damaged documents.</li>
          <li>A visible QR code or security print is not proof of authenticity; only an issuer check is.</li>
          <li>Model availability can change; the deterministic engine is the guaranteed floor, not a substitute for issuer verification.</li>
        </ul>

        <h2>Accounts and security</h2>
        <p>
          Keep credentials private, use an official work email where possible, and report suspected unauthorised access to
          your deploying administrator. Demo sessions are non-persistent and must not be used for real identity documents.
        </p>

        <h2>No warranty</h2>
        <p>
          This prototype is provided as-is for evaluation and hackathon demonstration. It carries no warranty of accuracy,
          availability or fitness for a production decision.
        </p>
      </main>
      <SiteFooter />
    </>
  )
}
