'use client'
import { useState, useRef } from 'react'
import { Users, Plus, Mail, QrCode, Copy, Check, Trash2, Loader2, Crown, Clock, X, ChevronDown } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/Button'
import { type Collaborator, type CollaboratorRole } from '@/lib/trips/collaborators'
import { type TripWithStatus } from '@/lib/trips/queries'
import { inviteCollaborator, createQrInvite, removeCollaborator } from '@/app/actions/collaborators'

interface Props {
  trip: TripWithStatus
  initialCollaborators: Collaborator[]
  /** Perfil del dueño del viaje (nombre real, no el título del viaje). Null si
   *  RLS aún no permite leerlo (migración 035 sin aplicar). */
  owner?: { name: string | null; email: string | null; avatar_url: string | null } | null
  /** Ronda I — solo owner/admin gestionan colaboradores (coincide con la
   *  política real de trip_collaborators: is_trip_owner OR is_trip_admin, NO
   *  is_trip_editor) — un editor tampoco ve invitar/expulsar/QR. */
  canManage: boolean
}

const ROLE_LABELS: Record<CollaboratorRole, string> = {
  viewer: 'Lector',
  editor: 'Editor',
  admin:  'Admin',
}

const ROLE_COLORS: Record<CollaboratorRole, string> = {
  viewer: 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
  editor: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  admin:  'bg-purple-500/15 text-purple-700 dark:text-purple-300',
}

// Ronda I/034: un 'viewer' YA NO es solo lectura — puede añadir deseos, votar
// y comentar (opinar no es editar el plan). El texto viejo ("Solo puede ver
// el viaje") quedó desactualizado con ese cambio; aquí queda al día.
const ROLE_DESC: Record<CollaboratorRole, string> = {
  viewer: 'Puede ver y añadir deseos.',
  editor: 'Puede añadir y editar el plan.',
  admin:  'Puede editar todo y gestionar colaboradores.',
}

function initials(name: string | null, email: string | null): string {
  if (name)  return name.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2)
  if (email) return email[0].toUpperCase()
  return '?'
}

// ─── Role picker ──────────────────────────────────────────────────────────────

function RolePicker({ value, onChange }: { value: CollaboratorRole; onChange: (r: CollaboratorRole) => void }) {
  return (
    <div className="space-y-1.5">
      <p className="text-xs font-medium text-ink-muted">Rol</p>
      <div className="flex gap-2">
        {(['viewer', 'editor', 'admin'] as const).map(r => (
          <button
            key={r}
            onClick={() => onChange(r)}
            className={cn(
              'flex-1 py-2 rounded-xl text-xs font-semibold transition-all',
              value === r
                ? ROLE_COLORS[r] + ' ring-1 ring-inset ring-current/20'
                : 'bg-surface-subtle text-ink-muted hover:bg-surface-muted',
            )}
          >
            {ROLE_LABELS[r]}
          </button>
        ))}
      </div>
      <p className="text-[11px] text-ink-faint">{ROLE_DESC[value]}</p>
    </div>
  )
}

// ─── Inline QR panel ─────────────────────────────────────────────────────────

function QrPanel({ token }: { token: string }) {
  const [copied, setCopied] = useState(false)
  const url = typeof window !== 'undefined' ? `${window.location.origin}/invite/${token}` : ''

  const copy = () => {
    navigator.clipboard.writeText(url).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    })
  }

  return (
    <div className="flex items-start gap-4 p-3 rounded-xl bg-surface-subtle border border-ink/[0.06]">
      <div className="bg-white p-2 rounded-xl shadow-sm flex-shrink-0">
        <QRCodeSVG value={url} size={100} bgColor="#ffffff" fgColor="#1a1714" level="M" />
      </div>
      <div className="flex-1 min-w-0 space-y-2">
        <div>
          <p className="text-[12px] font-semibold text-ink">Escanea para unirte</p>
          <p className="text-[11px] text-ink-faint mt-0.5 leading-relaxed">
            Abre la cámara del móvil y apunta al QR. No hace falta instalar ninguna app.
          </p>
        </div>
        <button
          onClick={copy}
          className="flex items-center gap-1.5 text-[11px] font-medium px-3 py-1.5 rounded-full bg-surface hover:bg-surface-muted text-ink-muted hover:text-ink border border-ink/[0.08] transition-colors"
        >
          {copied ? <Check size={10} className="text-emerald-500" /> : <Copy size={10} />}
          {copied ? 'Enlace copiado' : 'Copiar enlace'}
        </button>
      </div>
    </div>
  )
}

// ─── Pending row extras ───────────────────────────────────────────────────────

function PendingExtras({ collab }: { collab: Collaborator }) {
  const [showQr, setShowQr] = useState(false)
  const [copied, setCopied] = useState(false)
  const url = typeof window !== 'undefined' ? `${window.location.origin}/invite/${collab.invite_token}` : ''

  const copy = () => {
    navigator.clipboard.writeText(url).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    })
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-1.5">
        <button
          onClick={copy}
          className="flex items-center gap-1 text-[11px] font-medium px-2.5 py-1 rounded-full bg-surface-subtle hover:bg-surface-muted text-ink-faint hover:text-ink transition-colors"
        >
          {copied ? <Check size={10} className="text-emerald-500" /> : <Copy size={10} />}
          {copied ? 'Copiado' : 'Copiar enlace'}
        </button>
        <button
          onClick={() => setShowQr(v => !v)}
          className={cn(
            'flex items-center gap-1 text-[11px] font-medium px-2.5 py-1 rounded-full transition-colors',
            showQr ? 'bg-ink text-surface' : 'bg-surface-subtle hover:bg-surface-muted text-ink-faint hover:text-ink',
          )}
        >
          <QrCode size={10} />
          {showQr ? 'Cerrar' : 'Ver QR'}
        </button>
      </div>
      {showQr && <QrPanel token={collab.invite_token} />}
    </div>
  )
}

// ─── Main component ───────────────────────────────────────────────────────────

export function CollaboratorsSection({ trip, initialCollaborators, owner, canManage }: Props) {
  const [collaborators, setCollaborators] = useState<Collaborator[]>(initialCollaborators)
  const [mode,     setMode]     = useState<null | 'email' | 'qr'>(null)
  const [email,    setEmail]    = useState('')
  const [role,     setRole]     = useState<CollaboratorRole>('editor')
  const [inviting, setInviting] = useState(false)
  const [removing, setRemoving] = useState<string | null>(null)
  const [newQrToken, setNewQrToken] = useState<string | null>(null)
  const inviteBlockRef = useRef<HTMLDivElement>(null)

  const focusInviteBlock = () => {
    inviteBlockRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }

  const accepted = collaborators.filter(c => c.status === 'accepted')
  const pending  = collaborators.filter(c => c.status === 'pending')

  const closeForm = () => { setMode(null); setEmail(''); setNewQrToken(null) }

  const handleEmailInvite = async () => {
    if (!email.trim()) return
    setInviting(true)
    try {
      const collab = await inviteCollaborator(trip.id, email.trim(), role)
      setCollaborators(prev => {
        const idx = prev.findIndex(c => c.id === collab.id)
        return idx >= 0 ? prev.map(c => c.id === collab.id ? collab : c) : [...prev, collab]
      })
      const url = `${window.location.origin}/invite/${collab.invite_token}`
      await navigator.clipboard.writeText(url)
      toast.success('Invitación creada y enlace copiado')
      closeForm()
    } catch (e: any) {
      toast.error(e?.message ?? 'No se pudo crear la invitación')
    } finally {
      setInviting(false)
    }
  }

  const handleQrInvite = async () => {
    setInviting(true)
    try {
      const collab = await createQrInvite(trip.id, role)
      setCollaborators(prev => [...prev, collab])
      setNewQrToken(collab.invite_token)
    } catch (e: any) {
      toast.error(e?.message ?? 'No se pudo generar el QR')
    } finally {
      setInviting(false)
    }
  }

  const handleRemove = async (id: string) => {
    setRemoving(id)
    try {
      await removeCollaborator(id, trip.id)
      setCollaborators(prev => prev.filter(c => c.id !== id))
      toast.success('Colaborador eliminado')
    } catch {
      toast.error('No se pudo eliminar')
    } finally {
      setRemoving(null)
    }
  }

  const peopleCount = 1 + accepted.length // mismo cálculo que tripPeopleCount en TripDetailView

  return (
    <div className="max-w-lg space-y-5">

      {/* ── Facepile: dueño + colaboradores accepted, de un vistazo ────── */}
      <div className="flex items-center gap-3.5 flex-wrap">
        <Facepile owner={owner} accepted={accepted} canManage={canManage} onAddClick={focusInviteBlock} />
        <div className="min-w-0">
          <p className="text-sm font-semibold text-ink">
            Sois {peopleCount} en este viaje
          </p>
          {peopleCount > 1 && (
            <p className="text-[11px] text-ink-faint mt-0.5">
              Los gastos compartidos se dividen ÷{peopleCount}
            </p>
          )}
        </div>
      </div>

      {/* ── Owner ─────────────────────────────────────── */}
      <div>
        <p className="text-[11px] font-bold uppercase tracking-widest text-ink-faint mb-2">Propietario</p>
        <CollabRow
          avatar={owner?.avatar_url}
          label={owner?.name ?? owner?.email ?? 'Propietario'}
          sublabel="Propietario del viaje"
          badge={<span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300"><Crown size={9} />Propietario</span>}
        />
      </div>

      {/* ── Accepted ──────────────────────────────────── */}
      {accepted.length > 0 && (
        <div>
          <p className="text-[11px] font-bold uppercase tracking-widest text-ink-faint mb-2">Colaboradores</p>
          <div className="space-y-2">
            {accepted.map(c => (
              <CollabRow
                key={c.id}
                avatar={c.avatar_url}
                label={c.display_name ?? c.email ?? 'Usuario'}
                sublabel={
                  <>
                    {ROLE_DESC[c.role]}
                    {/* Email en tercera línea, tenue — solo si hay nombre real
                        (si no, el email ya ES el label de arriba, repetirlo
                        no aporta). Prioridad: nombre + rol claros. */}
                    {c.display_name && c.email && (
                      <span className="block text-[10px] text-ink-faint/70 truncate mt-0.5">{c.email}</span>
                    )}
                  </>
                }
                badge={<RoleBadge role={c.role} />}
                action={canManage ? <RemoveBtn id={c.id} removing={removing} onRemove={handleRemove} /> : undefined}
              />
            ))}
          </div>
        </div>
      )}

      {/* ── Pending ───────────────────────────────────── */}
      {pending.length > 0 && (
        <div>
          <p className="text-[11px] font-bold uppercase tracking-widest text-ink-faint mb-2">Invitaciones pendientes</p>
          <div className="space-y-2">
            {pending.map(c => (
              <CollabRow
                key={c.id}
                label={c.email ?? 'Enlace QR'}
                sublabel={<span className="inline-flex items-center gap-1 text-ink-faint"><Clock size={10} />Pendiente de aceptar</span>}
                badge={<RoleBadge role={c.role} />}
                extra={<PendingExtras collab={c} />}
                action={canManage ? <RemoveBtn id={c.id} removing={removing} onRemove={handleRemove} /> : undefined}
              />
            ))}
          </div>
        </div>
      )}

      {/* ── Empty state ───────────────────────────────── */}
      {collaborators.length === 0 && !mode && (
        <div className="flex flex-col items-center text-center py-8">
          <div className="w-12 h-12 rounded-2xl bg-surface-subtle flex items-center justify-center mb-3">
            <Users size={20} className="text-ink-faint" />
          </div>
          <p className="text-sm font-semibold text-ink">Solo tú por ahora</p>
          <p className="text-xs text-ink-muted mt-1 text-balance">Invita a alguien para planificar juntos.</p>
        </div>
      )}

      {/* ── Forms ─────────────────────────────────────── */}
      {mode === 'email' && (
        <div className="bg-surface-subtle rounded-2xl p-4 space-y-3 border border-ink/[0.06]">
          <div className="flex items-center justify-between">
            <p className="text-sm font-semibold text-ink">Invitar por email</p>
            <button onClick={closeForm} className="p-1 rounded-lg text-ink-faint hover:text-ink"><X size={15} /></button>
          </div>
          <div>
            <p className="text-xs font-medium text-ink-muted mb-1">Email</p>
            <input
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder="amigo@ejemplo.com"
              className="w-full px-3 py-2.5 text-sm bg-surface border border-ink/[0.08] rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-400/30 text-ink placeholder:text-ink-faint"
              onKeyDown={e => e.key === 'Enter' && handleEmailInvite()}
              autoFocus
            />
          </div>
          <RolePicker value={role} onChange={setRole} />
          <div className="flex gap-2 pt-1">
            <button onClick={closeForm} className="flex-1 py-2.5 rounded-xl text-sm font-medium text-ink-muted bg-surface hover:bg-surface-muted transition-colors">
              Cancelar
            </button>
            <Button
              variant="primary"
              size="md"
              className="flex-1"
              loading={inviting}
              disabled={!email.trim()}
              leadingIcon={<Copy size={13} />}
              onClick={handleEmailInvite}
            >
              Crear y copiar enlace
            </Button>
          </div>
        </div>
      )}

      {mode === 'qr' && (
        <div className="bg-surface-subtle rounded-2xl p-4 space-y-3 border border-ink/[0.06]">
          <div className="flex items-center justify-between">
            <p className="text-sm font-semibold text-ink">Compartir por QR</p>
            <button onClick={closeForm} className="p-1 rounded-lg text-ink-faint hover:text-ink"><X size={15} /></button>
          </div>

          {newQrToken ? (
            <>
              <QrPanel token={newQrToken} />
              <p className="text-[11px] text-ink-faint text-center">Válido 30 días · cualquier persona con el enlace puede unirse</p>
              <button onClick={closeForm} className="w-full py-2.5 rounded-xl text-sm font-medium text-ink-muted bg-surface hover:bg-surface-muted transition-colors">
                Cerrar
              </button>
            </>
          ) : (
            <>
              <RolePicker value={role} onChange={setRole} />
              <p className="text-[11px] text-ink-faint">Cualquier persona que escanee el QR podrá unirse al viaje con este rol.</p>
              <div className="flex gap-2 pt-1">
                <button onClick={closeForm} className="flex-1 py-2.5 rounded-xl text-sm font-medium text-ink-muted bg-surface hover:bg-surface-muted transition-colors">
                  Cancelar
                </button>
                <button
                  onClick={handleQrInvite}
                  disabled={inviting}
                  className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-semibold bg-brand-400 text-white hover:bg-brand-500 disabled:opacity-60 transition-colors"
                >
                  {inviting ? <Loader2 size={14} className="animate-spin" /> : <QrCode size={13} />}
                  {inviting ? 'Generando…' : 'Generar QR'}
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {/* ── Invitar: dos tarjetas grandes — mismos flujos de siempre
            (mode 'email'/'qr'), solo cambia la presentación. */}
      {canManage && !mode && (
        <div ref={inviteBlockRef}>
          <div className="grid grid-cols-2 gap-3">
            <button
              onClick={() => setMode('email')}
              className="flex flex-col items-center gap-2 p-5 rounded-2xl border-2 border-dashed border-ink/[0.08] hover:border-brand-400/40 hover:bg-brand-50/50 dark:hover:bg-brand-400/[0.06] transition-colors text-center"
            >
              <div className="w-11 h-11 rounded-2xl bg-brand-400/10 flex items-center justify-center text-brand-400 flex-shrink-0">
                <Mail size={20} />
              </div>
              <div>
                <p className="text-sm font-semibold text-ink">Por email</p>
                <p className="text-[11px] text-ink-muted mt-0.5">Enlace directo a la app</p>
              </div>
            </button>
            <button
              onClick={() => setMode('qr')}
              className="flex flex-col items-center gap-2 p-5 rounded-2xl border-2 border-dashed border-ink/[0.08] hover:border-brand-400/40 hover:bg-brand-50/50 dark:hover:bg-brand-400/[0.06] transition-colors text-center"
            >
              <div className="w-11 h-11 rounded-2xl bg-brand-400/10 flex items-center justify-center text-brand-400 flex-shrink-0">
                <QrCode size={20} />
              </div>
              <div>
                <p className="text-sm font-semibold text-ink">Por QR</p>
                <p className="text-[11px] text-ink-muted mt-0.5">Escanear en persona</p>
              </div>
            </button>
          </div>
          <p className="text-[11px] text-ink-faint text-center mt-3">
            Las invitaciones abren la app directamente
          </p>
        </div>
      )}
    </div>
  )
}

// ─── Small helpers ────────────────────────────────────────────────────────────

function RoleBadge({ role }: { role: CollaboratorRole }) {
  return <span className={cn('text-[10px] font-semibold px-2 py-0.5 rounded-full', ROLE_COLORS[role])}>{ROLE_LABELS[role]}</span>
}

function RemoveBtn({ id, removing, onRemove }: { id: string; removing: string | null; onRemove: (id: string) => void }) {
  return (
    <button
      onClick={() => onRemove(id)}
      disabled={removing === id}
      className="p-1.5 rounded-lg text-ink-faint hover:text-red-500 hover:bg-red-50 transition-colors"
    >
      {removing === id ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />}
    </button>
  )
}

function Facepile({ owner, accepted, canManage, onAddClick }: {
  owner?: { name: string | null; email: string | null; avatar_url: string | null } | null
  accepted: Collaborator[]
  canManage: boolean
  onAddClick: () => void
}) {
  // Dueño primero, luego accepted — mismo orden y mismo N que "Sois N en
  // este viaje" al lado. Pendientes fuera: aún no viajan con nosotros.
  const people = [
    { avatar: owner?.avatar_url ?? null, label: owner?.name ?? owner?.email ?? 'Tú' },
    ...accepted.map(c => ({ avatar: c.avatar_url ?? null, label: c.display_name ?? c.email ?? 'Usuario' })),
  ]
  return (
    <div className="flex items-center flex-shrink-0">
      {people.map((p, i) => (
        <div
          key={i}
          className={cn(
            'w-10 h-10 rounded-full border-[2.5px] border-surface overflow-hidden flex-shrink-0 bg-surface-subtle',
            i > 0 && '-ml-2.5',
          )}
        >
          {p.avatar ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={p.avatar} alt="" className="w-full h-full object-cover" />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-brand-300 to-brand-500 flex items-center justify-center">
              <span className="text-[12px] font-bold text-white">{initials(p.label, null)}</span>
            </div>
          )}
        </div>
      ))}
      {canManage && (
        <button
          onClick={onAddClick}
          title="Invitar a alguien"
          aria-label="Invitar a alguien"
          className="w-10 h-10 rounded-full -ml-2.5 flex-shrink-0 border-[2.5px] border-dashed border-ink/20 bg-surface flex items-center justify-center text-ink-faint hover:text-brand-400 hover:border-brand-400/40 transition-colors"
        >
          <Plus size={16} />
        </button>
      )}
    </div>
  )
}

function CollabRow({
  avatar, label, sublabel, badge, extra, action,
}: {
  avatar?:   string | null
  label:     string | React.ReactNode
  sublabel?: string | React.ReactNode
  badge:     React.ReactNode
  extra?:    React.ReactNode
  action?:   React.ReactNode
}) {
  const labelStr = typeof label === 'string' ? label : ''
  return (
    <div className="flex items-start gap-3 bg-surface rounded-2xl border border-ink/[0.06] px-3.5 py-3 shadow-card group">
      <div className="w-9 h-9 rounded-full bg-surface-subtle flex items-center justify-center flex-shrink-0 overflow-hidden mt-0.5">
        {avatar
          ? <img src={avatar} alt="" className="w-full h-full object-cover" />
          : <span className="text-[13px] font-bold text-ink-muted">{initials(labelStr, null)}</span>
        }
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <p className="text-sm font-semibold text-ink truncate">{label}</p>
          {badge}
        </div>
        {sublabel && <p className="text-[11px] text-ink-faint mt-0.5">{sublabel}</p>}
        {extra && <div className="mt-2">{extra}</div>}
      </div>
      {action && (
        <div className="flex-shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
          {action}
        </div>
      )}
    </div>
  )
}
