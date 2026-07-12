import { type MetadataRoute } from 'next'

const BASE = 'https://tabi-app-six.vercel.app'

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{
      userAgent: '*',
      allow: '/',
      // Superficies privadas / con sesión: nada que indexar ahí.
      disallow: ['/trips', '/profile', '/explore', '/api/', '/invite/'],
    }],
    sitemap: `${BASE}/sitemap.xml`,
  }
}
