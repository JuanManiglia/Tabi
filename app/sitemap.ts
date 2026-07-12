import { type MetadataRoute } from 'next'
import { getPublicTemplates } from '@/lib/trips/queries'

const BASE = 'https://tabi-app-six.vercel.app'

// Sitemap para el motor SEO: estáticas + una URL por plantilla pública.
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const statics: MetadataRoute.Sitemap = ['', '/templates', '/pricing', '/privacidad', '/terminos'].map(p => ({
    url: `${BASE}${p}`,
    changeFrequency: 'weekly',
    priority: p === '' ? 1 : 0.6,
  }))

  let templates: MetadataRoute.Sitemap = []
  try {
    templates = (await getPublicTemplates()).map(t => ({
      url: `${BASE}/templates/${t.id}`,
      lastModified: t.template_published_at ?? undefined,
      changeFrequency: 'weekly',
      priority: 0.8,
    }))
  } catch { /* sin plantillas o DB caída — sitemap parcial */ }

  return [...statics, ...templates]
}
