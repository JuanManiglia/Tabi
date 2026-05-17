'use server'

export interface UnsplashPhoto {
  id: string
  url: string
  thumb: string
  blur_hash: string | null
  attribution: {
    name: string
    username: string
  }
}

export async function searchUnsplashCovers(query: string): Promise<UnsplashPhoto[]> {
  const key = process.env.UNSPLASH_ACCESS_KEY
  if (!key || !query.trim()) return []

  try {
    const res = await fetch(
      `https://api.unsplash.com/search/photos?query=${encodeURIComponent(query)}&per_page=12&orientation=landscape&content_filter=high`,
      {
        headers: { Authorization: `Client-ID ${key}` },
        next: { revalidate: 3600 },
      }
    )
    if (!res.ok) return []

    const data = await res.json()
    return (data.results ?? []).map((photo: Record<string, unknown>) => {
      const urls = photo.urls as Record<string, string>
      const user = photo.user as { name: string; username: string }
      return {
        id: photo.id as string,
        url: urls.regular,
        thumb: urls.small,
        blur_hash: photo.blur_hash as string | null,
        attribution: { name: user.name, username: user.username },
      }
    })
  } catch {
    return []
  }
}
