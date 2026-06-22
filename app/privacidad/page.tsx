import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { type Metadata } from 'next'

export const metadata: Metadata = { title: 'Privacidad · Tabi' }

export default function PrivacidadPage() {
  return (
    <div className="min-h-screen bg-surface-muted">
      <div className="max-w-2xl mx-auto px-4 md:px-8 py-10 md:py-16">
        <Link href="/" className="inline-flex items-center gap-1.5 text-sm text-ink-muted hover:text-ink transition-colors mb-8">
          <ArrowLeft size={15} /> Volver
        </Link>

        <h1 className="font-display text-display-lg font-bold text-ink mb-2">Política de privacidad</h1>
        <p className="text-sm text-ink-faint mb-8">Borrador · revísalo con un profesional antes de publicar.</p>

        <div className="space-y-6 text-[15px] text-ink-muted leading-relaxed">
          <Section title="Qué datos tratamos">
            <ul className="list-disc pl-5 space-y-1">
              <li><b>Cuenta:</b> tu nombre, correo y foto de perfil, obtenidos al iniciar sesión con Google.</li>
              <li><b>Tus viajes:</b> destinos, lugares, días, notas, gastos y fotos que añades.</li>
              <li><b>Ubicación:</b> solo si la activas, y únicamente para centrar el mapa. No la almacenamos.</li>
              <li><b>Uso técnico:</b> datos mínimos de funcionamiento (sesión, errores).</li>
            </ul>
          </Section>

          <Section title="Con quién compartimos datos">
            <p>Usamos proveedores que procesan datos solo para que la app funcione:</p>
            <ul className="list-disc pl-5 space-y-1 mt-1">
              <li><b>Google</b> — inicio de sesión y mapas.</li>
              <li><b>Supabase</b> — base de datos y autenticación (almacena tus viajes).</li>
              <li><b>Vercel</b> — alojamiento de la aplicación.</li>
              <li><b>Anthropic</b> — funciones de IA (sugerencias, guías).</li>
              <li><b>Unsplash</b> — fotos de portada.</li>
            </ul>
            <p className="mt-2"><b>No vendemos tus datos</b> ni los usamos para publicidad de terceros.</p>
          </Section>

          <Section title="Tus derechos">
            <p>Puedes acceder, corregir o eliminar tus datos en cualquier momento desde tu cuenta, o escribiéndonos. Al borrar tu cuenta se eliminan tus viajes asociados.</p>
          </Section>

          <Section title="Conservación y seguridad">
            <p>Conservamos tus datos mientras tengas cuenta. La sesión se mantiene mediante cookies seguras. Aplicamos control de acceso por fila (RLS) para que solo tú (y quienes invites) veáis tus viajes.</p>
          </Section>

          <Section title="Contacto">
            <p>Para cualquier cuestión sobre tus datos, escríbenos a <span className="text-ink">hola@tabi.app</span>.</p>
          </Section>
        </div>

        <p className="text-xs text-ink-faint mt-10 pt-6 border-t border-ink/[0.06]">
          Última actualización: junio de 2026. Este texto es un borrador orientativo, no asesoramiento legal.
        </p>
      </div>
    </div>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="font-semibold text-ink text-base mb-1.5">{title}</h2>
      {children}
    </section>
  )
}
