import { SiteHeader } from '@/components/site-header'
import { SiteFooter } from '@/components/site-footer'
import { DocumentCheck } from '@/components/document-check'
import { getSession } from '@/lib/session'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'Check a document',
  description:
    'Free, no-account document forgery check. Upload a photo of an Aadhaar, PAN, licence, voter ID or passport and see in plain language whether the file shows signs of editing.',
}

export default async function CheckPage() {
  const session = await getSession()
  return (
    <div>
      <SiteHeader signedIn={Boolean(session)} />
      <main className="wrap" style={{ padding: '38px 24px 64px' }}>
        <DocumentCheck />
      </main>
      <SiteFooter />
    </div>
  )
}
