import Link from 'next/link'
import { SiteHeader } from '@/components/site-header'
import { SiteFooter } from '@/components/site-footer'

export const metadata = { title: 'Privacy policy' }

export default function PrivacyPage() {
  return (
    <>
      <SiteHeader />
      <main className="policy">
        <Link href="/" className="back">
          ← Back to SENTINEL-ID
        </Link>
        <p className="eyebrow" style={{ marginTop: 18 }}>
          Privacy
        </p>
        <h1>Privacy policy</h1>
        <p className="updated">Prototype · decision support only</p>

        <h2>What we process</h2>
        <p>
          When you use the officer console we process the file you upload, the fields extracted from it, the deterministic
          and model findings, and the review outcome. When you use triage we process the text or image you submit and the
          structured plan generated from it. Account sessions store an identifier, email and display name.
        </p>

        <h2>What we do not do</h2>
        <ul>
          <li>We do not retain uploaded documents in demo mode; they are processed in memory and discarded with the response.</li>
          <li>We do not query government registries, issuer APIs or biometric databases. Any such claim in the interface is labelled “needs issuer check”.</li>
          <li>We do not sell data, build advertising profiles, or share content with third parties beyond the model provider required to produce an answer.</li>
          <li>We never render uploaded text as HTML; it is displayed as inert text.</li>
        </ul>

        <h2>Model processing</h2>
        <p>
          Inputs may be sent to a third-party assist-model provider for extraction and classification. Do not upload documents or describe
          situations you are not authorised to process. In an operational deployment, configure a model endpoint inside your
          own trust boundary if your data-protection obligations require it.
        </p>

        <h2>Audit trail</h2>
        <p>
          Screening and triage events are recorded in a hash-chained ledger scoped to your session so decisions can be
          reviewed. In demo mode that ledger is in-memory and expires automatically.
        </p>

        <h2>Retention and deletion</h2>
        <p>
          Demo data expires with the process or after twelve hours, whichever comes first. Operational deployments must
          define a retention policy, an encryption-at-rest strategy and a documented deletion procedure before processing
          real identity documents.
        </p>

        <h2>Your rights</h2>
        <p>
          For access, correction or deletion requests, contact your deploying organisation’s data protection officer. This
          prototype is not a data controller for third-party documents that a user chooses to upload.
        </p>
      </main>
      <SiteFooter />
    </>
  )
}
