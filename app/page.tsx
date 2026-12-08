import { LandingPage } from '@/components/landing-page'
import { getSession } from '@/lib/session'
import { runtimeConfig } from '@/lib/env'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'SENTINEL-ID · A universal bridge from human intent to verified action',
  description:
    'Evidence-first document screening and intent triage for teams whose decisions have to survive a review. Messy real-world input becomes a structured, verified action plan — with a human accountable for every call.',
}

export default async function Home() {
  const session = await getSession()
  return <LandingPage signedIn={Boolean(session)} demoLoginEnabled={runtimeConfig().allowDemoLogin} />
}
