import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

export async function middleware(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (cookiesToSet) => {
          cookiesToSet.forEach(({ name, value, options }) => {
            supabaseResponse.cookies.set(name, value, options)
          })
        },
      },
    }
  )

  const { data: { user } } = await supabase.auth.getUser()
  const { pathname } = request.nextUrl

  // Public paths: landing, login, OAuth, share/invite/templates/pricing + legal.
  // /launch es la pantalla de arranque de la APK: siempre debe pintar (la maleta
  // animada) sin que el middleware la redirija; ella misma enruta a /trips.
  const isPublic = pathname === '/' || pathname === '/launch' || pathname === '/sitemap.xml' || pathname === '/robots.txt'
    || /^\/(login|auth\/callback|share\/|recap\/|invite\/|templates|pricing|privacidad|terminos)/.test(pathname)

  if (!user && !isPublic) {
    return NextResponse.redirect(new URL('/login', request.url))
  }

  if (user && pathname === '/login') {
    return NextResponse.redirect(new URL('/trips', request.url))
  }

  return supabaseResponse
}

export const config = {
  // Exclude Next internals and any static asset by extension, so files in
  // /public (e.g. tabi-icon.png) are served directly instead of being caught
  // by the auth redirect — which returned a 307 and showed a broken image.
  // api/place-card, api/place-guide-card, api/place-search, api/live-notify, api/route-times y api/draft-review quedan fuera: la app nativa no manda cookies y la ruta valida
  // por sí misma el token Bearer.
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|manifest.json|sw.js|workbox-|.well-known|api/place-photo|api/place-card|api/place-guide-card|api/place-search|api/live-notify|api/route-times|api/draft-review|.*\\.(?:png|jpg|jpeg|gif|svg|webp|ico)$).*)',
  ],
}
