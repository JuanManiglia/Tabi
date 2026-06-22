import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { type Metadata } from 'next'

export const metadata: Metadata = { title: 'Términos · Tabi' }

export default function TerminosPage() {
  return (
    <div className="min-h-screen bg-surface-muted">
      <div className="max-w-2xl mx-auto px-4 md:px-8 py-10 md:py-16">
        <Link href="/" className="inline-flex items-center gap-1.5 text-sm text-ink-muted hover:text-ink transition-colors mb-8">
          <ArrowLeft size={15} /> Volver
        </Link>

        <h1 className="font-display text-display-lg font-bold text-ink mb-2">Términos de uso</h1>
        <p className="text-sm text-ink-faint mb-8">Borrador · revísalo con un profesional antes de publicar.</p>

        <div className="space-y-6 text-[15px] text-ink-muted leading-relaxed">
          <Section title="El servicio">
            <p>Tabi es un planificador de viajes colaborativo. Te damos acceso para crear, organizar y compartir itinerarios. Ofrecemos el servicio «tal cual», y podemos cambiar o suspender funciones.</p>
          </Section>

          <Section title="Tu cuenta">
            <p>Necesitas una cuenta (vía Google) para usar Tabi. Eres responsable de la actividad de tu cuenta y de mantener su seguridad.</p>
          </Section>

          <Section title="Tu contenido">
            <p>Lo que creas (viajes, notas, fotos) es tuyo. Nos concedes permiso para almacenarlo y mostrarlo dentro de la app y a las personas con quienes lo compartas. Eres responsable de tener derechos sobre lo que subes.</p>
          </Section>

          <Section title="Uso aceptable">
            <p>No uses Tabi para nada ilegal, para abusar del servicio o de sus integraciones (Google, IA, etc.), ni para acceder a datos de otros sin permiso.</p>
          </Section>

          <Section title="Planes y pagos">
            <p>Hay un plan gratuito y planes de pago con límites distintos. Los límites y precios pueden cambiar; te avisaremos de cambios relevantes.</p>
          </Section>

          <Section title="Limitación de responsabilidad">
            <p>Tabi se ofrece sin garantías. La información de mapas, lugares y horarios proviene de terceros y puede contener errores: verifica siempre reservas y datos críticos. No nos hacemos responsables de decisiones de viaje basadas en la app.</p>
          </Section>

          <Section title="Contacto">
            <p>Dudas sobre estos términos: <span className="text-ink">hola@tabi.app</span>.</p>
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
