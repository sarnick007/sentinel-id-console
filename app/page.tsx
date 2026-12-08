import { LandingPage } from '@/components/landing-page'
import { getSession } from '@/lib/session'
import { runtimeConfig } from '@/lib/env'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'SENTINEL-ID · A universal bridge from human intent to verified action',
  description:
    'Gemini-powered triage and evidence-first document screening. Messy real-world input becomes a structured, verified, life-saving action plan. Decision support for humans, never an autonomous verdict.',
}

export default async function Home() {
  const session = await getSession()
  return <LandingPage signedIn={Boolean(session)} demoLoginEnabled={runtimeConfig().allowDemoLogin} />
}
