import type { MetadataRoute } from 'next'

const base = process.env.SENTINEL_PUBLIC_URL ?? 'http://localhost:3000'

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date()
  return [
    { url: `${base}/`, lastModified: now, changeFrequency: 'weekly', priority: 1 },
    { url: `${base}/pricing`, lastModified: now, changeFrequency: 'monthly', priority: 0.9 },
    { url: `${base}/check`, lastModified: now, changeFrequency: 'monthly', priority: 0.9 },
    { url: `${base}/sign-up`, lastModified: now, changeFrequency: 'monthly', priority: 0.6 },
    { url: `${base}/sign-in`, lastModified: now, changeFrequency: 'yearly', priority: 0.4 },
    { url: `${base}/privacy`, lastModified: now, changeFrequency: 'yearly', priority: 0.3 },
    { url: `${base}/terms`, lastModified: now, changeFrequency: 'yearly', priority: 0.3 },
  ]
}
