# Foundation + Auth + Trip CRUD — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Scaffolding completo de Tabi — Next.js PWA con Supabase Auth (Google OAuth), esquema de base de datos inicial y CRUD completo de viajes con generación automática de días.

**Architecture:** Next.js 14 App Router con Supabase como backend completo (DB + Auth). Las rutas protegidas usan middleware de Next.js que valida la sesión de Supabase. El CRUD de viajes opera directamente contra Supabase desde Server Components y Server Actions — sin API layer intermedia.

**Tech Stack:** Next.js 14 · TypeScript · Tailwind CSS · Supabase (Auth + PostgreSQL) · next-pwa · Vitest · React Testing Library

---

## File Structure

```
tabi/
├── app/
│   ├── layout.tsx                        # Root layout + providers
│   ├── page.tsx                          # Redirect: / → /trips o /login
│   ├── (auth)/
│   │   ├── login/
│   │   │   └── page.tsx                  # Página de login con Google OAuth
│   │   └── auth/
│   │       └── callback/
│   │           └── route.ts              # Handler OAuth callback de Supabase
│   └── (app)/
│       ├── layout.tsx                    # Layout protegido (requiere sesión)
│       └── trips/
│           ├── page.tsx                  # Home: lista de viajes por estado
│           ├── new/
│           │   └── page.tsx              # Formulario crear viaje
│           └── [id]/
│               ├── page.tsx              # Detalle viaje (placeholder para Plan 2)
│               └── settings/
│                   └── page.tsx          # Editar y borrar viaje
├── components/
│   ├── trips/
│   │   ├── TripCard.tsx                  # Card de viaje (cover, título, fechas, status)
│   │   ├── TripForm.tsx                  # Formulario crear/editar viaje
│   │   └── TripStatusSections.tsx        # Próximos / En curso / Pasados
│   └── ui/
│       ├── Button.tsx                    # Botón base con variantes
│       └── Input.tsx                     # Input base con label y error
├── lib/
│   ├── supabase/
│   │   ├── client.ts                     # Supabase browser client (singleton)
│   │   ├── server.ts                     # Supabase server client (cookies)
│   │   └── types.ts                      # Tipos generados del schema + helpers
│   ├── trips/
│   │   ├── queries.ts                    # Queries de trips (select con status derivado)
│   │   ├── mutations.ts                  # Server Actions: crear, editar, borrar
│   │   └── utils.ts                      # deriveStatus(), generateDays()
│   ├── utils.ts                          # cn() helper (clsx + tailwind-merge)
│   └── demo/
│       └── seed.ts                       # Datos del viaje de demo Tokyo
├── supabase/
│   ├── migrations/
│   │   └── 001_initial_schema.sql        # Schema completo: users, trips, trip_destinations, trip_days
│   └── seed.sql                          # Demo trip estático para onboarding
├── middleware.ts                          # Protección de rutas + refresh sesión
├── public/
│   └── manifest.json                     # PWA manifest
├── vitest.config.ts
├── vitest.setup.ts
├── next.config.js
├── .env.local.example
└── package.json
```

---

## Task 1: Scaffolding del proyecto

**Files:**
- Create: `package.json`, `next.config.js`, `tsconfig.json`, `tailwind.config.ts`
- Create: `vitest.config.ts`, `vitest.setup.ts`
- Create: `public/manifest.json`
- Create: `.env.local.example`

- [ ] **Step 1: Inicializar proyecto Next.js**

```bash
cd "c:/Users/jamr1/Documents/Tabi"
npx create-next-app@latest . --typescript --tailwind --app --no-src-dir --import-alias "@/*"
```

- [ ] **Step 2: Instalar dependencias**

```bash
npm install @supabase/supabase-js @supabase/ssr next-pwa clsx tailwind-merge
npm install -D vitest @vitejs/plugin-react jsdom @testing-library/react @testing-library/jest-dom @testing-library/user-event
```

- [ ] **Step 3: Configurar Vitest**

Crear `vitest.config.ts`:
```typescript
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { resolve } from 'path'

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./vitest.setup.ts'],
    globals: true,
  },
  resolve: {
    alias: { '@': resolve(__dirname, '.') },
  },
})
```

Crear `vitest.setup.ts`:
```typescript
import '@testing-library/jest-dom'
```

- [ ] **Step 4: Configurar next-pwa**

Reemplazar `next.config.js`:
```typescript
import type { NextConfig } from 'next'
const withPWA = require('next-pwa')({
  dest: 'public',
  disable: process.env.NODE_ENV === 'development',
  runtimeCaching: [
    {
      urlPattern: /^https:\/\/.*\.supabase\.co\/rest\/.*/,
      handler: 'CacheFirst',
      options: {
        cacheName: 'supabase-api-cache',
        expiration: { maxAgeSeconds: 60 * 60 * 24 }, // 24h
      },
    },
  ],
})

const nextConfig: NextConfig = {}
export default withPWA(nextConfig)
```

- [ ] **Step 5: Crear PWA manifest**

Crear `public/manifest.json`:
```json
{
  "name": "Tabi — Travel Planner",
  "short_name": "Tabi",
  "description": "Plan your trips. Wanderlog done right.",
  "start_url": "/trips",
  "display": "standalone",
  "background_color": "#ffffff",
  "theme_color": "#0f172a",
  "icons": [
    { "src": "/icon-192.png", "sizes": "192x192", "type": "image/png" },
    { "src": "/icon-512.png", "sizes": "512x512", "type": "image/png" }
  ]
}
```

- [ ] **Step 6: Crear .env.local.example**

```bash
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
NEXT_PUBLIC_GOOGLE_MAPS_API_KEY=your-maps-key
```

- [ ] **Step 7: Verificar que el proyecto compila**

```bash
npm run build
```
Resultado esperado: build exitoso sin errores.

- [ ] **Step 8: Commit**

```bash
git init
git add package.json next.config.js tsconfig.json tailwind.config.ts vitest.config.ts vitest.setup.ts public/manifest.json .env.local.example .gitignore
git commit -m "feat: scaffold Next.js PWA with Vitest and Tailwind"
```

---

## Task 2: Supabase clients y variables de entorno

**Files:**
- Create: `lib/supabase/client.ts`
- Create: `lib/supabase/server.ts`
- Create: `middleware.ts`

- [ ] **Step 1: Escribir test del browser client**

Crear `lib/supabase/__tests__/client.test.ts`:
```typescript
import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('@supabase/ssr', () => ({
  createBrowserClient: vi.fn(() => ({ auth: { getSession: vi.fn() } })),
}))

describe('createClient (browser)', () => {
  beforeEach(() => vi.clearAllMocks())

  it('creates a singleton client', async () => {
    const { createClient } = await import('../client')
    const a = createClient()
    const b = createClient()
    expect(a).toBe(b)
  })
})
```

- [ ] **Step 2: Ejecutar test — verificar que falla**

```bash
npx vitest run lib/supabase/__tests__/client.test.ts
```
Resultado esperado: FAIL — "Cannot find module '../client'"

- [ ] **Step 3: Implementar browser client**

Crear `lib/supabase/client.ts`:
```typescript
import { createBrowserClient } from '@supabase/ssr'
import type { Database } from './types'

let client: ReturnType<typeof createBrowserClient<Database>> | null = null

export function createClient() {
  if (client) return client
  client = createBrowserClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  )
  return client
}
```

- [ ] **Step 4: Ejecutar test — verificar que pasa**

```bash
npx vitest run lib/supabase/__tests__/client.test.ts
```
Resultado esperado: PASS

- [ ] **Step 5: Implementar server client**

Crear `lib/supabase/server.ts`:
```typescript
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import type { Database } from './types'

export async function createClient() {
  const cookieStore = await cookies()
  return createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (cookiesToSet) => {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options)
          )
        },
      },
    }
  )
}
```

- [ ] **Step 6: Implementar middleware de protección de rutas**

Crear `middleware.ts`:
```typescript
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

  // Rutas públicas: login, callback, link público de viaje
  const isPublic = /^\/(login|auth\/callback|trip\/.+)/.test(pathname)

  if (!user && !isPublic) {
    return NextResponse.redirect(new URL('/login', request.url))
  }

  if (user && pathname === '/login') {
    return NextResponse.redirect(new URL('/trips', request.url))
  }

  return supabaseResponse
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|icon-|manifest.json).*)'],
}
```

- [ ] **Step 7: Crear placeholder de tipos**

Crear `lib/supabase/types.ts`:
```typescript
// Tipos generados por Supabase CLI después de aplicar migraciones.
// Por ahora: placeholder. Ejecutar `npx supabase gen types typescript --local > lib/supabase/types.ts` tras aplicar migraciones.
export type Database = {
  public: {
    Tables: Record<string, never>
    Views: Record<string, never>
    Functions: Record<string, never>
  }
}
```

- [ ] **Step 8: Commit**

```bash
git add lib/supabase/ middleware.ts
git commit -m "feat: add Supabase clients and route protection middleware"
```

---

## Task 3: Schema de base de datos

**Files:**
- Create: `supabase/migrations/001_initial_schema.sql`
- Create: `supabase/seed.sql`

- [ ] **Step 1: Instalar Supabase CLI**

```bash
npm install -D supabase
npx supabase init
```

- [ ] **Step 2: Crear migración del schema inicial**

Crear `supabase/migrations/001_initial_schema.sql`:
```sql
-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Users (gestionados por Supabase Auth, esta tabla es el perfil público)
CREATE TABLE users (
  id         UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email      VARCHAR(300) UNIQUE NOT NULL,
  name       VARCHAR(200),
  avatar_url TEXT,
  google_id  VARCHAR(200),
  plan       VARCHAR(20) DEFAULT 'free',
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Trips
CREATE TABLE trips (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id          UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title             VARCHAR(200) NOT NULL,
  cover_url         TEXT,
  cover_attribution TEXT,
  start_date        DATE,
  end_date          DATE,
  currency          VARCHAR(3) DEFAULT 'EUR',
  budget            DECIMAL(10,2),
  notes             TEXT,
  is_public         BOOLEAN DEFAULT FALSE,
  share_token       VARCHAR(64) UNIQUE DEFAULT encode(gen_random_bytes(32), 'hex'),
  created_at        TIMESTAMPTZ DEFAULT now(),
  updated_at        TIMESTAMPTZ DEFAULT now()
);

-- Trip Destinations
CREATE TABLE trip_destinations (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id     UUID NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  city        VARCHAR(200) NOT NULL,
  country     VARCHAR(100) NOT NULL,
  lat         DECIMAL(9,6),
  lng         DECIMAL(9,6),
  arrival     DATE,
  departure   DATE,
  timezone    VARCHAR(50),
  sort_order  FLOAT8 DEFAULT 0
);

-- Trip Days
CREATE TABLE trip_days (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id    UUID NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  day_number INT NOT NULL,
  date       DATE,
  title      VARCHAR(200),
  notes      TEXT,
  UNIQUE(trip_id, day_number)
);

-- Trip Collaborators
CREATE TABLE trip_collaborators (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id        UUID NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  user_id        UUID REFERENCES users(id) ON DELETE SET NULL,
  email          VARCHAR(300),
  role           VARCHAR(20) DEFAULT 'editor',
  status         VARCHAR(20) DEFAULT 'pending',
  invite_token   VARCHAR(64) UNIQUE DEFAULT encode(gen_random_bytes(32), 'hex'),
  invite_expires TIMESTAMPTZ DEFAULT now() + interval '7 days',
  invited_at     TIMESTAMPTZ DEFAULT now(),
  accepted_at    TIMESTAMPTZ
);

-- User Badges
CREATE TABLE user_badges (
  id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id   UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  badge     VARCHAR(50) NOT NULL,
  earned_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(user_id, badge)
);

-- updated_at trigger para trips
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trips_updated_at
  BEFORE UPDATE ON trips
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- Row Level Security
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE trips ENABLE ROW LEVEL SECURITY;
ALTER TABLE trip_destinations ENABLE ROW LEVEL SECURITY;
ALTER TABLE trip_days ENABLE ROW LEVEL SECURITY;
ALTER TABLE trip_collaborators ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_badges ENABLE ROW LEVEL SECURITY;

-- Users: cada uno ve y edita solo su perfil
CREATE POLICY "users_own" ON users
  USING (id = auth.uid())
  WITH CHECK (id = auth.uid());

-- Trips: owner y colaboradores aceptados pueden ver
CREATE POLICY "trips_select" ON trips FOR SELECT
  USING (
    owner_id = auth.uid()
    OR is_public = TRUE
    OR EXISTS (
      SELECT 1 FROM trip_collaborators
      WHERE trip_id = trips.id
        AND user_id = auth.uid()
        AND status = 'accepted'
    )
  );

CREATE POLICY "trips_insert" ON trips FOR INSERT
  WITH CHECK (owner_id = auth.uid());

CREATE POLICY "trips_update" ON trips FOR UPDATE
  USING (
    owner_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM trip_collaborators
      WHERE trip_id = trips.id
        AND user_id = auth.uid()
        AND status = 'accepted'
        AND role IN ('editor', 'admin')
    )
  );

CREATE POLICY "trips_delete" ON trips FOR DELETE
  USING (owner_id = auth.uid());

-- Trip destinations: acceso igual que trips
CREATE POLICY "trip_destinations_access" ON trip_destinations
  USING (
    EXISTS (
      SELECT 1 FROM trips
      WHERE id = trip_destinations.trip_id
        AND (owner_id = auth.uid() OR is_public = TRUE)
    )
    OR EXISTS (
      SELECT 1 FROM trip_collaborators
      WHERE trip_id = trip_destinations.trip_id
        AND user_id = auth.uid()
        AND status = 'accepted'
    )
  );

-- Trip days: acceso igual que trips
CREATE POLICY "trip_days_access" ON trip_days
  USING (
    EXISTS (
      SELECT 1 FROM trips
      WHERE id = trip_days.trip_id
        AND (owner_id = auth.uid() OR is_public = TRUE)
    )
    OR EXISTS (
      SELECT 1 FROM trip_collaborators
      WHERE trip_id = trip_days.trip_id
        AND user_id = auth.uid()
        AND status = 'accepted'
    )
  );

-- Trip collaborators: RLS por roles
-- Viewers y editors pueden ver los colaboradores del viaje al que tienen acceso
CREATE POLICY "trip_collaborators_select" ON trip_collaborators FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM trips
      WHERE id = trip_collaborators.trip_id
        AND owner_id = auth.uid()
    )
    OR user_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM trip_collaborators tc2
      WHERE tc2.trip_id = trip_collaborators.trip_id
        AND tc2.user_id = auth.uid()
        AND tc2.status = 'accepted'
    )
  );

-- Solo admin y owner pueden invitar (insert) colaboradores
CREATE POLICY "trip_collaborators_insert" ON trip_collaborators FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM trips
      WHERE id = trip_collaborators.trip_id
        AND owner_id = auth.uid()
    )
    OR EXISTS (
      SELECT 1 FROM trip_collaborators tc2
      WHERE tc2.trip_id = trip_collaborators.trip_id
        AND tc2.user_id = auth.uid()
        AND tc2.status = 'accepted'
        AND tc2.role = 'admin'
    )
  );

-- Solo admin y owner pueden cambiar roles (update)
CREATE POLICY "trip_collaborators_update" ON trip_collaborators FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM trips
      WHERE id = trip_collaborators.trip_id
        AND owner_id = auth.uid()
    )
    OR EXISTS (
      SELECT 1 FROM trip_collaborators tc2
      WHERE tc2.trip_id = trip_collaborators.trip_id
        AND tc2.user_id = auth.uid()
        AND tc2.status = 'accepted'
        AND tc2.role = 'admin'
    )
  );

-- Trigger: crear perfil en users al registrarse
CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO users (id, email, name, avatar_url)
  VALUES (
    NEW.id,
    NEW.email,
    NEW.raw_user_meta_data->>'full_name',
    NEW.raw_user_meta_data->>'avatar_url'
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION handle_new_user();
```

- [ ] **Step 3: Iniciar Supabase local y aplicar migración**

```bash
npx supabase start
npx supabase db push
```
Resultado esperado: migración aplicada sin errores.

- [ ] **Step 4: Generar tipos TypeScript desde el schema**

```bash
npx supabase gen types typescript --local > lib/supabase/types.ts
```
Resultado esperado: `lib/supabase/types.ts` con tipos completos de todas las tablas.

- [ ] **Step 5: Crear seed con viaje de demo**

Crear `supabase/seed.sql`:
```sql
-- Seed de demo: Tokyo 5 días (datos estáticos para onboarding)
-- Se inserta programáticamente al primer login, no aquí directamente.
-- Este archivo documenta la estructura del demo trip.

-- Ver lib/demo/seed.ts para la implementación.
```

- [ ] **Step 6: Commit**

```bash
git add supabase/ lib/supabase/types.ts
git commit -m "feat: add initial database schema with RLS policies"
```

---

## Task 4: Google OAuth + Auth pages

**Files:**
- Create: `app/(auth)/login/page.tsx`
- Create: `app/auth/callback/route.ts`
- Create: `app/layout.tsx`
- Create: `app/page.tsx`

- [ ] **Step 1: Escribir test de la página de login**

Crear `app/(auth)/login/__tests__/page.test.tsx`:
```typescript
import { render, screen } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'
import LoginPage from '../page'

vi.mock('@/lib/supabase/client', () => ({
  createClient: () => ({
    auth: { signInWithOAuth: vi.fn() }
  })
}))

describe('LoginPage', () => {
  it('renders Google sign-in button', () => {
    render(<LoginPage />)
    expect(screen.getByRole('button', { name: /google/i })).toBeInTheDocument()
  })

  it('renders app name and tagline', () => {
    render(<LoginPage />)
    expect(screen.getByText('Tabi')).toBeInTheDocument()
  })
})
```

- [ ] **Step 2: Ejecutar test — verificar que falla**

```bash
npx vitest run "app/(auth)/login/__tests__/page.test.tsx"
```
Resultado esperado: FAIL — "Cannot find module"

- [ ] **Step 3: Implementar página de login**

Crear `app/(auth)/login/page.tsx`:
```typescript
'use client'
import { createClient } from '@/lib/supabase/client'

export default function LoginPage() {
  const supabase = createClient()

  const handleGoogleLogin = async () => {
    await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/auth/callback`,
      },
    })
  }

  return (
    <main className="min-h-screen flex flex-col items-center justify-center bg-slate-50 p-4">
      <div className="w-full max-w-sm space-y-8">
        <div className="text-center">
          <h1 className="text-4xl font-bold text-slate-900">Tabi</h1>
          <p className="mt-2 text-slate-500">Plan your trips. Wanderlog done right.</p>
        </div>
        <button
          onClick={handleGoogleLogin}
          className="w-full flex items-center justify-center gap-3 px-4 py-3 bg-white border border-slate-200 rounded-xl text-slate-700 font-medium shadow-sm hover:shadow-md transition-shadow"
        >
          <svg className="w-5 h-5" viewBox="0 0 24 24">
            <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
            <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
            <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
            <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
          </svg>
          Continuar con Google
        </button>
      </div>
    </main>
  )
}
```

- [ ] **Step 4: Ejecutar test — verificar que pasa**

```bash
npx vitest run "app/(auth)/login/__tests__/page.test.tsx"
```
Resultado esperado: PASS

- [ ] **Step 5: Implementar OAuth callback handler**

Crear `app/auth/callback/route.ts`:
```typescript
import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url)
  const code = searchParams.get('code')

  if (code) {
    const supabase = await createClient()
    const { error } = await supabase.auth.exchangeCodeForSession(code)
    if (!error) {
      return NextResponse.redirect(`${origin}/trips`)
    }
  }

  return NextResponse.redirect(`${origin}/login?error=oauth_failed`)
}
```

- [ ] **Step 6: Crear root layout**

Crear `app/layout.tsx`:
```typescript
import type { Metadata } from 'next'
import { Inter } from 'next/font/google'
import './globals.css'

const inter = Inter({ subsets: ['latin'] })

export const metadata: Metadata = {
  title: 'Tabi — Travel Planner',
  description: 'Plan your trips. Wanderlog done right.',
  manifest: '/manifest.json',
  themeColor: '#0f172a',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body className={`${inter.className} bg-slate-50 text-slate-900 antialiased`}>
        {children}
      </body>
    </html>
  )
}
```

- [ ] **Step 7: Crear redirect raíz**

Crear `app/page.tsx`:
```typescript
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'

export default async function Home() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  redirect(user ? '/trips' : '/login')
}
```

- [ ] **Step 8: Configurar Google OAuth en Supabase**

En el dashboard de Supabase local (`http://localhost:54323`):
1. Authentication → Providers → Google
2. Activar Google provider
3. Añadir Client ID y Client Secret de Google Cloud Console
4. URL de callback: `http://localhost:3000/auth/callback`

- [ ] **Step 9: Commit**

```bash
git add app/
git commit -m "feat: add Google OAuth login and auth callback handler"
```

---

## Task 5: Trip utilities (status derivado + generación de días)

**Files:**
- Create: `lib/trips/utils.ts`
- Create: `lib/trips/__tests__/utils.test.ts`

- [ ] **Step 1: Escribir tests de utils**

Crear `lib/trips/__tests__/utils.test.ts`:
```typescript
import { describe, it, expect } from 'vitest'
import { deriveStatus, generateDays } from '../utils'

describe('deriveStatus', () => {
  it('returns planning when start_date is in the future', () => {
    const future = new Date()
    future.setDate(future.getDate() + 10)
    expect(deriveStatus(future.toISOString().split('T')[0], future.toISOString().split('T')[0])).toBe('planning')
  })

  it('returns past when end_date is in the past', () => {
    expect(deriveStatus('2020-01-01', '2020-01-10')).toBe('past')
  })

  it('returns active when today is between start and end', () => {
    const yesterday = new Date()
    yesterday.setDate(yesterday.getDate() - 1)
    const tomorrow = new Date()
    tomorrow.setDate(tomorrow.getDate() + 1)
    expect(deriveStatus(
      yesterday.toISOString().split('T')[0],
      tomorrow.toISOString().split('T')[0]
    )).toBe('active')
  })

  it('returns planning when dates are null', () => {
    expect(deriveStatus(null, null)).toBe('planning')
  })
})

describe('generateDays', () => {
  it('generates correct number of days', () => {
    const days = generateDays('trip-1', '2026-06-01', '2026-06-05')
    expect(days).toHaveLength(5)
  })

  it('assigns correct dates to each day', () => {
    const days = generateDays('trip-1', '2026-06-01', '2026-06-03')
    expect(days[0].date).toBe('2026-06-01')
    expect(days[1].date).toBe('2026-06-02')
    expect(days[2].date).toBe('2026-06-03')
  })

  it('assigns sequential day numbers', () => {
    const days = generateDays('trip-1', '2026-06-01', '2026-06-03')
    expect(days.map(d => d.day_number)).toEqual([1, 2, 3])
  })

  it('returns empty array when dates are null', () => {
    expect(generateDays('trip-1', null, null)).toEqual([])
  })
})
```

- [ ] **Step 2: Ejecutar tests — verificar que fallan**

```bash
npx vitest run lib/trips/__tests__/utils.test.ts
```
Resultado esperado: FAIL — "Cannot find module '../utils'"

- [ ] **Step 3: Implementar utils**

Crear `lib/trips/utils.ts`:
```typescript
export type TripStatus = 'planning' | 'active' | 'past'

export function deriveStatus(startDate: string | null, endDate: string | null): TripStatus {
  if (!startDate || !endDate) return 'planning'
  const today = new Date().toISOString().split('T')[0]
  if (startDate > today) return 'planning'
  if (endDate < today) return 'past'
  return 'active'
}

type DayInsert = {
  trip_id: string
  day_number: number
  date: string
}

export function generateDays(tripId: string, startDate: string | null, endDate: string | null): DayInsert[] {
  if (!startDate || !endDate) return []
  const days: DayInsert[] = []
  // Append T00:00:00 to force local-date parsing and avoid UTC off-by-one in timezones east of UTC
  const current = new Date(startDate + 'T00:00:00')
  const end = new Date(endDate + 'T00:00:00')
  let dayNumber = 1

  while (current <= end) {
    const y = current.getFullYear()
    const m = String(current.getMonth() + 1).padStart(2, '0')
    const d = String(current.getDate()).padStart(2, '0')
    days.push({ trip_id: tripId, day_number: dayNumber++, date: `${y}-${m}-${d}` })
    current.setDate(current.getDate() + 1)
  }

  return days
}
```

- [ ] **Step 4: Ejecutar tests — verificar que pasan**

```bash
npx vitest run lib/trips/__tests__/utils.test.ts
```
Resultado esperado: PASS (6 tests)

- [ ] **Step 5: Commit**

```bash
git add lib/trips/utils.ts lib/trips/__tests__/utils.test.ts
git commit -m "feat: add trip status derivation and day generation utilities"
```

---

## Task 6: Trip queries y mutations (Server Actions)

**Files:**
- Create: `lib/trips/queries.ts`
- Create: `lib/trips/mutations.ts`

- [ ] **Step 1: Implementar queries**

Crear `lib/trips/queries.ts`:
```typescript
import { createClient } from '@/lib/supabase/server'
import { deriveStatus, type TripStatus } from './utils'

export type TripWithStatus = {
  id: string
  title: string
  cover_url: string | null
  cover_attribution: string | null
  start_date: string | null
  end_date: string | null
  currency: string
  budget: number | null
  is_public: boolean
  share_token: string
  created_at: string
  status: TripStatus
  destinations: Array<{ city: string; country: string }>
}

export async function getTrips(): Promise<TripWithStatus[]> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return []

  const { data, error } = await supabase
    .from('trips')
    .select(`
      *,
      destinations:trip_destinations(city, country)
    `)
    .eq('owner_id', user.id)
    .order('created_at', { ascending: false })

  if (error) throw error

  return (data ?? []).map(trip => ({
    ...trip,
    status: deriveStatus(trip.start_date, trip.end_date),
  }))
}

export async function getTripById(id: string): Promise<TripWithStatus | null> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('trips')
    .select(`
      *,
      destinations:trip_destinations(city, country)
    `)
    .eq('id', id)
    .single()

  if (error) return null

  return {
    ...data,
    status: deriveStatus(data.start_date, data.end_date),
  }
}
```

- [ ] **Step 2: Implementar mutations (Server Actions)**

Crear `lib/trips/mutations.ts`:
```typescript
'use server'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { generateDays } from './utils'

export async function createTrip(formData: FormData) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Not authenticated')

  const title = formData.get('title') as string
  const startDate = formData.get('start_date') as string || null
  const endDate = formData.get('end_date') as string || null
  const currency = formData.get('currency') as string || 'EUR'
  const budget = formData.get('budget') ? Number(formData.get('budget')) : null

  const { data: trip, error } = await supabase
    .from('trips')
    .insert({ owner_id: user.id, title, start_date: startDate, end_date: endDate, currency, budget })
    .select()
    .single()

  if (error) throw error

  // Auto-generar días si hay fechas
  const days = generateDays(trip.id, startDate, endDate)
  if (days.length > 0) {
    await supabase.from('trip_days').insert(days)
  }

  // Añadir destinos si se proporcionaron
  const destinations = formData.getAll('destinations') as string[]
  if (destinations.length > 0) {
    const destInserts = destinations
      .filter(Boolean)
      .map((city, i) => ({ trip_id: trip.id, city, country: '', sort_order: i }))
    await supabase.from('trip_destinations').insert(destInserts)
  }

  revalidatePath('/trips')
  redirect(`/trips/${trip.id}`)
}

export async function updateTrip(id: string, formData: FormData) {
  const supabase = await createClient()

  const title = formData.get('title') as string
  const startDate = formData.get('start_date') as string || null
  const endDate = formData.get('end_date') as string || null
  const currency = formData.get('currency') as string
  const budget = formData.get('budget') ? Number(formData.get('budget')) : null

  const { error } = await supabase
    .from('trips')
    .update({ title, start_date: startDate, end_date: endDate, currency, budget })
    .eq('id', id)

  if (error) throw error

  revalidatePath(`/trips/${id}`)
  revalidatePath('/trips')
  redirect(`/trips/${id}/settings`)
}

export async function deleteTrip(id: string) {
  const supabase = await createClient()

  const { error } = await supabase
    .from('trips')
    .delete()
    .eq('id', id)

  if (error) throw error

  revalidatePath('/trips')
  redirect('/trips')
}
```

- [ ] **Step 3: Commit**

```bash
git add lib/trips/queries.ts lib/trips/mutations.ts
git commit -m "feat: add trip queries and server actions for CRUD"
```

---

## Task 7: Componentes UI de trips

**Files:**
- Create: `components/ui/Button.tsx`
- Create: `components/ui/Input.tsx`
- Create: `components/trips/TripCard.tsx`
- Create: `components/trips/TripForm.tsx`
- Create: `components/trips/TripStatusSections.tsx`

- [ ] **Step 1: Escribir tests de TripCard y TripForm**

Crear `components/trips/__tests__/TripForm.test.tsx`:
```typescript
import { render, screen } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'
import { TripForm } from '../TripForm'

const noopAction = vi.fn()

describe('TripForm', () => {
  it('renders title input', () => {
    render(<TripForm action={noopAction} />)
    expect(screen.getByLabelText(/nombre del viaje/i)).toBeInTheDocument()
  })

  it('renders date inputs', () => {
    render(<TripForm action={noopAction} />)
    expect(screen.getByLabelText(/fecha de inicio/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/fecha de fin/i)).toBeInTheDocument()
  })

  it('renders submit button with custom label', () => {
    render(<TripForm action={noopAction} submitLabel="Guardar cambios" />)
    expect(screen.getByRole('button', { name: /guardar cambios/i })).toBeInTheDocument()
  })

  it('pre-fills values when editing existing trip', () => {
    const trip = {
      id: '1', title: 'Japón 2026', start_date: '2026-09-01', end_date: '2026-09-16',
      currency: 'EUR', budget: 3000, cover_url: null, cover_attribution: null,
      is_public: false, share_token: 'abc', created_at: '2026-01-01',
      status: 'planning' as const, destinations: [],
    }
    render(<TripForm action={noopAction} trip={trip} />)
    expect(screen.getByDisplayValue('Japón 2026')).toBeInTheDocument()
  })
})
```

Crear `components/trips/__tests__/TripCard.test.tsx`:
```typescript
import { render, screen } from '@testing-library/react'
import { describe, it, expect } from 'vitest'
import { TripCard } from '../TripCard'

const mockTrip = {
  id: '1',
  title: 'Japón 2026',
  cover_url: null,
  cover_attribution: null,
  start_date: '2026-09-01',
  end_date: '2026-09-16',
  currency: 'EUR',
  budget: 3000,
  is_public: false,
  share_token: 'abc123',
  created_at: '2026-01-01',
  status: 'planning' as const,
  destinations: [{ city: 'Tokyo', country: 'Japan' }],
}

describe('TripCard', () => {
  it('renders trip title', () => {
    render(<TripCard trip={mockTrip} />)
    expect(screen.getByText('Japón 2026')).toBeInTheDocument()
  })

  it('renders destination city', () => {
    render(<TripCard trip={mockTrip} />)
    expect(screen.getByText(/Tokyo/)).toBeInTheDocument()
  })

  it('renders status badge', () => {
    render(<TripCard trip={mockTrip} />)
    expect(screen.getByText(/planificando/i)).toBeInTheDocument()
  })
})
```

- [ ] **Step 2: Ejecutar tests — verificar que fallan**

```bash
npx vitest run "components/trips/__tests__/TripCard.test.tsx" "components/trips/__tests__/TripForm.test.tsx"
```
Resultado esperado: FAIL — "Cannot find module"

- [ ] **Step 3: Implementar componentes UI base**

Crear `components/ui/Button.tsx`:
```typescript
import { ButtonHTMLAttributes } from 'react'
import { cn } from '@/lib/utils'

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost'
  size?: 'sm' | 'md' | 'lg'
}

export function Button({ variant = 'primary', size = 'md', className, children, ...props }: ButtonProps) {
  return (
    <button
      className={cn(
        'inline-flex items-center justify-center font-medium rounded-xl transition-colors disabled:opacity-50',
        {
          'bg-slate-900 text-white hover:bg-slate-700': variant === 'primary',
          'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50': variant === 'secondary',
          'bg-red-500 text-white hover:bg-red-600': variant === 'danger',
          'text-slate-600 hover:bg-slate-100': variant === 'ghost',
          'px-3 py-1.5 text-sm': size === 'sm',
          'px-4 py-2.5 text-sm': size === 'md',
          'px-6 py-3 text-base': size === 'lg',
        },
        className
      )}
      {...props}
    >
      {children}
    </button>
  )
}
```

Crear `components/ui/Input.tsx`:
```typescript
import { InputHTMLAttributes } from 'react'
import { cn } from '@/lib/utils'

type InputProps = InputHTMLAttributes<HTMLInputElement> & {
  label?: string
  error?: string
}

export function Input({ label, error, className, id, ...props }: InputProps) {
  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={id} className="block text-sm font-medium text-slate-700">
          {label}
        </label>
      )}
      <input
        id={id}
        className={cn(
          'w-full px-3 py-2.5 border rounded-xl text-slate-900 placeholder-slate-400 bg-white',
          'focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-transparent',
          error ? 'border-red-300' : 'border-slate-200',
          className
        )}
        {...props}
      />
      {error && <p className="text-sm text-red-500">{error}</p>}
    </div>
  )
}
```

Crear `lib/utils.ts`:
```typescript
import { type ClassValue, clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}
```

(`clsx` y `tailwind-merge` ya fueron instalados en Task 1 Step 2.)

- [ ] **Step 4: Implementar TripCard**

Crear `components/trips/TripCard.tsx`:
```typescript
import Link from 'next/link'
import { type TripWithStatus } from '@/lib/trips/queries'

const STATUS_LABELS = {
  planning: 'Planificando',
  active: 'En curso',
  past: 'Pasado',
}

const STATUS_COLORS = {
  planning: 'bg-blue-100 text-blue-700',
  active: 'bg-green-100 text-green-700',
  past: 'bg-slate-100 text-slate-600',
}

export function TripCard({ trip }: { trip: TripWithStatus }) {
  const cityList = trip.destinations.map(d => d.city).join(', ')
  const dateRange = trip.start_date
    ? `${new Date(trip.start_date).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })} — ${new Date(trip.end_date!).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' })}`
    : 'Sin fechas'

  return (
    <Link href={`/trips/${trip.id}`}>
      <article className="bg-white rounded-2xl border border-slate-100 overflow-hidden hover:shadow-md transition-shadow">
        <div className="h-36 bg-gradient-to-br from-slate-200 to-slate-300 relative">
          {trip.cover_url && (
            <img src={trip.cover_url} alt={trip.title} className="w-full h-full object-cover" />
          )}
          <span className={`absolute top-3 right-3 text-xs font-medium px-2.5 py-1 rounded-full ${STATUS_COLORS[trip.status]}`}>
            {STATUS_LABELS[trip.status]}
          </span>
        </div>
        <div className="p-4">
          <h3 className="font-semibold text-slate-900">{trip.title}</h3>
          {cityList && <p className="text-sm text-slate-500 mt-0.5">{cityList}</p>}
          <p className="text-xs text-slate-400 mt-1">{dateRange}</p>
        </div>
      </article>
    </Link>
  )
}
```

- [ ] **Step 5: Implementar TripStatusSections**

Crear `components/trips/TripStatusSections.tsx`:
```typescript
import { type TripWithStatus } from '@/lib/trips/queries'
import { TripCard } from './TripCard'

export function TripStatusSections({ trips }: { trips: TripWithStatus[] }) {
  const active = trips.filter(t => t.status === 'active')
  const planning = trips.filter(t => t.status === 'planning')
  const past = trips.filter(t => t.status === 'past')

  const Section = ({ title, items }: { title: string; items: TripWithStatus[] }) => {
    if (items.length === 0) return null
    return (
      <section>
        <h2 className="text-sm font-semibold text-slate-500 uppercase tracking-wider mb-3">{title}</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {items.map(trip => <TripCard key={trip.id} trip={trip} />)}
        </div>
      </section>
    )
  }

  return (
    <div className="space-y-8">
      <Section title="En curso" items={active} />
      <Section title="Próximos" items={planning} />
      <Section title="Pasados" items={past} />
    </div>
  )
}
```

- [ ] **Step 6: Ejecutar todos los tests — verificar que pasan**

```bash
npx vitest run "components/trips/__tests__/TripCard.test.tsx" "components/trips/__tests__/TripForm.test.tsx"
```
Resultado esperado: PASS (7 tests)

- [ ] **Step 7: Commit**

```bash
git add components/ lib/utils.ts
git commit -m "feat: add TripCard, TripStatusSections and base UI components"
```

---

## Task 8: Páginas de la app

**Files:**
- Create: `app/(app)/layout.tsx`
- Create: `app/(app)/trips/page.tsx`
- Create: `app/(app)/trips/new/page.tsx`
- Create: `components/trips/TripForm.tsx`
- Create: `app/(app)/trips/[id]/page.tsx`
- Create: `app/(app)/trips/[id]/settings/page.tsx`

- [ ] **Step 1: Crear app layout (protegido)**

Crear `app/(app)/layout.tsx`:
```typescript
import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import Link from 'next/link'

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-white border-b border-slate-100 sticky top-0 z-10">
        <div className="max-w-2xl mx-auto px-4 h-14 flex items-center justify-between">
          <Link href="/trips" className="text-xl font-bold text-slate-900">Tabi</Link>
        </div>
      </header>
      <main className="max-w-2xl mx-auto px-4 py-6">
        {children}
      </main>
    </div>
  )
}
```

- [ ] **Step 2: Crear página home de trips**

Crear `app/(app)/trips/page.tsx`:
```typescript
import { getTrips } from '@/lib/trips/queries'
import { TripStatusSections } from '@/components/trips/TripStatusSections'
import { Button } from '@/components/ui/Button'
import Link from 'next/link'

export default async function TripsPage() {
  const trips = await getTrips()

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-slate-900">Mis viajes</h1>
        <Link href="/trips/new">
          <Button size="sm">+ Nuevo viaje</Button>
        </Link>
      </div>

      {trips.length === 0 ? (
        <div className="text-center py-16 text-slate-400">
          <p className="text-lg">Ningún viaje todavía</p>
          <p className="text-sm mt-1">Crea tu primer viaje para empezar</p>
        </div>
      ) : (
        <TripStatusSections trips={trips} />
      )}
    </div>
  )
}
```

- [ ] **Step 3: Implementar TripForm**

Crear `components/trips/TripForm.tsx`:
```typescript
'use client'
import { Input } from '@/components/ui/Input'
import { Button } from '@/components/ui/Button'
import { type TripWithStatus } from '@/lib/trips/queries'

type TripFormProps = {
  action: (formData: FormData) => Promise<void>
  trip?: TripWithStatus
  submitLabel?: string
}

export function TripForm({ action, trip, submitLabel = 'Crear viaje' }: TripFormProps) {
  return (
    <form action={action} className="space-y-5">
      <Input
        id="title"
        name="title"
        label="Nombre del viaje"
        placeholder="Japón 2026"
        defaultValue={trip?.title}
        required
      />
      <div className="grid grid-cols-2 gap-4">
        <Input
          id="start_date"
          name="start_date"
          label="Fecha de inicio"
          type="date"
          defaultValue={trip?.start_date ?? undefined}
        />
        <Input
          id="end_date"
          name="end_date"
          label="Fecha de fin"
          type="date"
          defaultValue={trip?.end_date ?? undefined}
        />
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <label className="block text-sm font-medium text-slate-700">Divisa base</label>
          <select
            name="currency"
            defaultValue={trip?.currency ?? 'EUR'}
            className="w-full px-3 py-2.5 border border-slate-200 rounded-xl text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-slate-900"
          >
            {['EUR', 'USD', 'GBP', 'JPY', 'MXN'].map(c => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>
        <Input
          id="budget"
          name="budget"
          label="Presupuesto (opcional)"
          type="number"
          min="0"
          placeholder="3000"
          defaultValue={trip?.budget ?? undefined}
        />
      </div>
      <Button type="submit" className="w-full" size="lg">{submitLabel}</Button>
    </form>
  )
}
```

- [ ] **Step 4: Crear página de nuevo viaje**

Crear `app/(app)/trips/new/page.tsx`:
```typescript
import { createTrip } from '@/lib/trips/mutations'
import { TripForm } from '@/components/trips/TripForm'

export default function NewTripPage() {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-slate-900">Nuevo viaje</h1>
      <TripForm action={createTrip} submitLabel="Crear viaje" />
    </div>
  )
}
```

- [ ] **Step 5: Crear página placeholder de detalle de viaje**

Crear `app/(app)/trips/[id]/page.tsx`:
```typescript
import { getTripById } from '@/lib/trips/queries'
import { notFound } from 'next/navigation'

export default async function TripDetailPage({ params }: { params: { id: string } }) {
  const trip = await getTripById(params.id)
  if (!trip) notFound()

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold text-slate-900">{trip.title}</h1>
      <p className="text-slate-500">Itinerario — disponible en Plan 2</p>
    </div>
  )
}
```

- [ ] **Step 6: Crear página de settings del viaje**

Crear `app/(app)/trips/[id]/settings/page.tsx`:
```typescript
import { getTripById } from '@/lib/trips/queries'
import { updateTrip, deleteTrip } from '@/lib/trips/mutations'
import { TripForm } from '@/components/trips/TripForm'
import { Button } from '@/components/ui/Button'
import { notFound } from 'next/navigation'

export default async function TripSettingsPage({ params }: { params: { id: string } }) {
  const trip = await getTripById(params.id)
  if (!trip) notFound()

  const updateTripWithId = updateTrip.bind(null, params.id)
  const deleteTripWithId = deleteTrip.bind(null, params.id)

  return (
    <div className="space-y-8">
      <h1 className="text-2xl font-bold text-slate-900">Editar viaje</h1>
      <TripForm action={updateTripWithId} trip={trip} submitLabel="Guardar cambios" />

      <div className="pt-4 border-t border-slate-100">
        <h2 className="text-base font-semibold text-slate-900 mb-3">Zona de peligro</h2>
        <form action={deleteTripWithId}>
          <Button variant="danger" type="submit">Eliminar viaje</Button>
        </form>
      </div>
    </div>
  )
}
```

- [ ] **Step 7: Commit**

```bash
git add app/
git commit -m "feat: add trips list, create, detail and settings pages"
```

---

## Task 9: Demo trip de onboarding

**Files:**
- Create: `lib/demo/seed.ts`

- [ ] **Step 1: Implementar seed del viaje de demo**

Crear `lib/demo/seed.ts`:
```typescript
import { createClient } from '@/lib/supabase/server'

const DEMO_TRIP = {
  title: 'Tokyo 5 Días — Demo',
  start_date: null,
  end_date: null,
  currency: 'JPY',
}

const DEMO_DESTINATIONS = [
  { city: 'Tokyo', country: 'Japan', sort_order: 0 },
]

const DEMO_DAYS = [
  { day_number: 1, title: 'Llegada + Shinjuku' },
  { day_number: 2, title: 'Asakusa + Akihabara' },
  { day_number: 3, title: 'Harajuku + Shibuya' },
  { day_number: 4, title: 'Odaiba + Roppongi' },
  { day_number: 5, title: 'TeamLab + Despedida' },
]

export async function seedDemoTrip(userId: string) {
  const supabase = await createClient()

  // Verificar si ya tiene viaje de demo
  const { data: existing } = await supabase
    .from('trips')
    .select('id')
    .eq('owner_id', userId)
    .eq('title', DEMO_TRIP.title)
    .single()

  if (existing) return

  const { data: trip } = await supabase
    .from('trips')
    .insert({ ...DEMO_TRIP, owner_id: userId })
    .select()
    .single()

  if (!trip) return

  await supabase.from('trip_destinations').insert(
    DEMO_DESTINATIONS.map(d => ({ ...d, trip_id: trip.id }))
  )

  await supabase.from('trip_days').insert(
    DEMO_DAYS.map(d => ({ ...d, trip_id: trip.id, date: null }))
  )
}
```

- [ ] **Step 2: Llamar al seed en el callback de OAuth**

Actualizar `app/auth/callback/route.ts`:
```typescript
import { createClient } from '@/lib/supabase/server'
import { seedDemoTrip } from '@/lib/demo/seed'
import { NextResponse } from 'next/server'

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url)
  const code = searchParams.get('code')

  if (code) {
    const supabase = await createClient()
    const { data, error } = await supabase.auth.exchangeCodeForSession(code)
    if (!error && data.user) {
      await seedDemoTrip(data.user.id)
      return NextResponse.redirect(`${origin}/trips`)
    }
  }

  return NextResponse.redirect(`${origin}/login?error=oauth_failed`)
}
```

- [ ] **Step 3: Commit**

```bash
git add lib/demo/ app/auth/
git commit -m "feat: add demo trip seeding on first login"
```

---

## Task 10: Verificación end-to-end

- [ ] **Step 1: Ejecutar todos los tests**

```bash
npx vitest run
```
Resultado esperado: todos los tests en verde.

- [ ] **Step 2: Arrancar el servidor de desarrollo**

```bash
npm run dev
```

- [ ] **Step 3: Verificar flujo completo manualmente**

1. Abrir `http://localhost:3000` → redirige a `/login`
2. Click "Continuar con Google" → OAuth flow → redirige a `/trips`
3. Verificar que aparece el viaje de demo "Tokyo 5 Días — Demo"
4. Click "+ Nuevo viaje" → rellenar formulario → crear → aparece en la lista
5. Editar el viaje → guardar cambios → se reflejan en la lista
6. Eliminar un viaje → desaparece de la lista
7. Verificar secciones: Próximos / En curso / Pasados según fechas

- [ ] **Step 4: Build de producción final**

```bash
npm run build
```
Resultado esperado: build limpio sin errores ni warnings críticos.

- [ ] **Step 5: Commit final**

```bash
git add -A
git commit -m "feat: Plan 1 complete — foundation, auth, trip CRUD with onboarding"
```

---

## Resumen del Plan

| Task | Produce |
|---|---|
| 1. Scaffolding | Next.js + PWA + Vitest listos |
| 2. Supabase clients | Auth + DB accesibles desde frontend y server |
| 3. Schema DB | Tablas, RLS, trigger de auto-perfil |
| 4. Google OAuth | Login funcional con redirección |
| 5. Trip utils | deriveStatus + generateDays testeados |
| 6. Mutations | Server Actions para crear/editar/borrar viajes |
| 7. Componentes | TripCard, TripForm, TripStatusSections |
| 8. Páginas | Lista, nuevo, detalle (placeholder), settings |
| 9. Demo trip | Onboarding automático al primer login |
| 10. E2E check | Flujo completo verificado |
