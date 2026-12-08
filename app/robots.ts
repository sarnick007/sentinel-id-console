import type { MetadataRoute } from 'next'

const base = process.env.SENTINEL_PUBLIC_URL ?? 'http://localhost:3000'

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: '*', allow: '/', disallow: ['/console', '/api/'] }],
    sitemap: `${base}/sitemap.xml`,
  }
}
