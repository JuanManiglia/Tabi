import { useState } from 'react'
import { Modal, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native'
import * as Sharing from 'expo-sharing'
import { Image } from 'expo-image'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { font, useTheme } from '../../../theme'
import { Enter, TabBar, Tap } from '../../../ui'
import { DEMO_TRIP_ID } from '../../../data/demo'
import { isDraftTrip } from '../../../data/tripStore'
import { useTrip } from '../../../data/tripStore'
import { useSession } from '../../../data/auth'
import { allFiles, ensureLocal, isImage, useFileStates, useTripDocs } from '../../../data/docs'
import type { Booking, BookingKind, DocFile } from '../../../data/docs'
import { getUi, setUi } from '../../../data/uiState'
import { pad2 } from '../../../data/places'

const MONTHS = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC']

const KIND_LABEL: Record<BookingKind, string> = {
  flight: 'VUELO', train: 'TREN', shinkansen: 'SHINKANSEN', bus: 'AUTOBÚS', ferry: 'FERRI', stay: 'ALOJAMIENTO', car: 'COCHE', tour: 'ACTIVIDAD', ticket: 'ENTRADA', restaurant: 'RESTAURANTE', other: 'RESERVA',
}

// Categorías del filtro: una sola a la vez, para no recorrer todo el viaje.
type Cat = 'flight' | 'train' | 'stay' | 'ticket' | 'other'
const CATS: { key: Cat; label: string; kinds: BookingKind[]; docTypes: (string | null)[] }[] = [
  { key: 'flight', label: 'VUELOS', kinds: ['flight'], docTypes: ['flight'] },
  { key: 'train', label: 'TREN Y BUS', kinds: ['train', 'shinkansen', 'bus', 'ferry'], docTypes: ['train'] },
  { key: 'stay', label: 'ALOJAMIENTO', kinds: ['stay'], docTypes: ['hotel'] },
  { key: 'ticket', label: 'ENTRADAS', kinds: ['ticket', 'tour', 'restaurant'], docTypes: [] },
  { key: 'other', label: 'OTROS', kinds: ['car', 'other'], docTypes: ['other', null] },
]

function shortDate(iso: string | null): { d: string; m: string } | null {
  if (!iso) return null
  const [, m, d] = iso.slice(0, 10).split('-').map(Number)
  if (!m || !d) return null
  return { d: pad2(d), m: MONTHS[m - 1] }
}

function nightsBetween(start: string | null, end: string | null): number | null {
  if (!start || !end) return null
  const day = (iso: string) => {
    const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
    return Date.UTC(y, m - 1, d) / 86_400_000
  }
  const n = Math.round(day(end) - day(start))
  return n > 0 ? n : null
}

// Pestaña Entradas: reservas del viaje con su localizador y sus archivos, guardados en el móvil.
export default function Entradas() {
  const t = useTheme()
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const { tripId } = useLocalSearchParams<{ tripId: string }>()
  const isDemo = tripId === DEMO_TRIP_ID
  const isDraft = isDraftTrip(tripId)
  const { session } = useSession()
  const { view } = useTrip(tripId)
  const { docs, fromCache, loading, reload } = useTripDocs(tripId, !isDemo)
  const stateOf = useFileStates()
  const [picked, setPicked] = useState<string | null>(() => getUi(tripId).docsCat)
  const [openId, setOpenId] = useState<string | null>(null)
  const [viewer, setViewer] = useState<{ uri: string; name: string } | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)

  const files = allFiles(docs)
  const saved = files.filter(f => stateOf(f.id) === 'saved').length
  const goBack = () => router.replace(session ? '/viajes' : '/login')

  const groups = CATS.map(c => ({
    ...c,
    bookings: (docs?.bookings ?? []).filter(b => c.kinds.includes(b.kind)),
    loose: (docs?.loose ?? []).filter(f => c.docTypes.includes(f.docType ?? null)),
  })).map(g => ({ ...g, count: g.bookings.length + g.loose.length }))
  const active = groups.find(g => g.key === picked && g.count > 0) ?? groups.find(g => g.count > 0) ?? null

  const pick = (key: Cat) => {
    setPicked(key)
    setOpenId(null)
    setUi(tripId, { docsCat: key })
  }

  const open = async (f: DocFile) => {
    setNotice(null)
    const uri = await ensureLocal(tripId, f)
    if (!uri) {
      setNotice('NO SE PUDO ABRIR · SIN CONEXIÓN Y SIN COPIA GUARDADA')
      return
    }
    if (isImage(f)) {
      setViewer({ uri, name: f.name })
      return
    }
    // PDF y demás: lo abre la app que elija el usuario.
    try {
      await Sharing.shareAsync(uri, { mimeType: f.mime ?? 'application/pdf', dialogTitle: f.name })
    } catch {
      setNotice('NO HAY APP PARA ABRIR ESTE ARCHIVO')
    }
  }

  const onRefresh = async () => {
    setRefreshing(true)
    await reload()
    setRefreshing(false)
  }

  const fileRow = (f: DocFile) => {
    const s = stateOf(f.id)
    const label = s === 'saved' ? 'GUARDADO' : s === 'loading' ? 'BAJANDO…' : s === 'error' ? 'REINTENTAR' : 'SIN BAJAR'
    const color = s === 'saved' ? t.ok : s === 'error' ? t.warn : t.dim
    return (
      <Tap
        key={f.id}
        accessibilityRole="button"
        accessibilityLabel={`Abrir ${f.name}. ${label}`}
        onPress={() => { void open(f) }}
        style={{ minHeight: 50, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, backgroundColor: t.bg, borderWidth: 1, borderColor: t.line }}
      >
        <Text style={{ fontFamily: font.mono600, fontSize: 10, color: t.onAccent, backgroundColor: t.accent, paddingHorizontal: 5, paddingVertical: 3, letterSpacing: 0.5 }}>{isImage(f) ? 'IMG' : 'PDF'}</Text>
        <Text numberOfLines={1} style={{ flex: 1, fontFamily: font.sans, fontSize: 14, color: t.fg }}>{f.name}</Text>
        <Text style={{ fontFamily: font.mono600, fontSize: 10, color, letterSpacing: 0.6 }}>{label}</Text>
      </Tap>
    )
  }

  // Fila compacta; al tocarla se despliega el localizador, las notas y los archivos.
  const card = (b: Booking, i: number) => {
    const expanded = openId === b.id
    const date = shortDate(b.date)
    const end = b.endDate && b.endDate !== b.date ? shortDate(b.endDate) : null
    const isStay = b.kind === 'stay'
    const nights = isStay ? nightsBetween(b.date, b.endDate) : null
    const meta = [
      KIND_LABEL[b.kind],
      [b.time, b.endTime].filter(Boolean).join(' → ') || null,
      end ? `HASTA ${end.d} ${end.m}` : null,
    ].filter(Boolean).join(' · ')
    // Desplegado: entrada, salida y noches en celdas grandes.
    const stayCell = (label: string, sd: { d: string; m: string } | null, time: string | null, first?: boolean) => (
      <View style={{ flex: 1, paddingVertical: 10, paddingHorizontal: 10, gap: 3, borderLeftWidth: first ? 0 : 1, borderLeftColor: t.line }}>
        <Text style={{ fontFamily: font.mono, fontSize: 10, color: t.dim, letterSpacing: 1 }}>{label}</Text>
        <Text numberOfLines={1} style={{ fontFamily: font.mono600, fontSize: 16, lineHeight: 24, color: t.fg }}>{sd ? `${sd.d} ${sd.m}` : '--'}</Text>
        {time ? <Text style={{ fontFamily: font.mono, fontSize: 11, color: t.body }}>{time}</Text> : null}
      </View>
    )
    // Alojamiento: entrada y salida en dos líneas, cada una con su fecha y hora.
    const stayLine = (label: string, sd: { d: string; m: string } | null, time: string | null, extra?: string | null) => (
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Text style={{ width: 62, fontFamily: font.mono, fontSize: 10, color: t.dim, letterSpacing: 0.6 }}>{label}</Text>
        <Text numberOfLines={1} style={{ flex: 1, fontFamily: font.mono600, fontSize: 11, color: t.fg, letterSpacing: 0.44 }}>
          {sd ? `${sd.d} ${sd.m}` : '--'}{time ? ` · ${time}` : ''}{extra ? ` · ${extra}` : ''}
        </Text>
      </View>
    )
    return (
      <Enter key={b.id} index={i} style={{ marginHorizontal: 20, marginBottom: 8, backgroundColor: t.panel, borderLeftWidth: 3, borderLeftColor: expanded ? t.accent : t.line }}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded }}
          accessibilityLabel={`${KIND_LABEL[b.kind]}. ${b.title}. ${b.files.length} archivos`}
          onPress={() => setOpenId(expanded ? null : b.id)}
          style={{ flexDirection: 'row', alignItems: 'stretch', minHeight: 72 }}
        >
          <View style={{ width: 60, alignItems: 'center', justifyContent: 'center', borderRightWidth: 1, borderRightColor: t.line }}>
            {date ? (
              <>
                <Text style={{ fontFamily: font.mono600, fontSize: 22, lineHeight: 26, color: t.fg }}>{date.d}</Text>
                <Text style={{ fontFamily: font.mono, fontSize: 10, color: t.dim, letterSpacing: 0.6 }}>{date.m}</Text>
              </>
            ) : <Text style={{ fontFamily: font.mono600, fontSize: 22, color: t.dim }}>--</Text>}
          </View>
          <View style={{ flex: 1, justifyContent: 'center', paddingHorizontal: 12, paddingVertical: 10, gap: 4 }}>
            <Text numberOfLines={expanded ? 3 : 1} style={{ fontFamily: font.cond700, fontSize: 19, lineHeight: 21, color: t.fg, textTransform: 'uppercase', letterSpacing: 0.19 }}>{b.title}</Text>
            {isStay ? (
              <View style={{ gap: 2 }}>
                {stayLine('ENTRADA', date, b.time)}
                {stayLine('SALIDA', shortDate(b.endDate), b.endTime)}
              </View>
            ) : (
              <Text numberOfLines={1} style={{ fontFamily: font.mono, fontSize: 10, color: t.dim, letterSpacing: 0.6 }}>{meta}</Text>
            )}
          </View>
          <View style={{ justifyContent: 'center', alignItems: 'flex-end', paddingRight: 12, gap: 4 }}>
            {nights ? <Text style={{ fontFamily: font.mono600, fontSize: 10, color: t.fg, letterSpacing: 0.6 }}>{nights} {nights === 1 ? 'NOCHE' : 'NOCHES'}</Text> : null}
            {b.files.length > 0 ? <Text style={{ fontFamily: font.mono600, fontSize: 10, color: t.accentText, letterSpacing: 0.6 }}>{b.files.length} {b.files.length === 1 ? 'ARCHIVO' : 'ARCHIVOS'}</Text> : null}
            <Text style={{ fontFamily: font.mono600, fontSize: 14, color: t.dim }}>{expanded ? '−' : '+'}</Text>
          </View>
        </Pressable>
        {expanded ? (
          <View style={{ paddingHorizontal: 12, paddingBottom: 12, gap: 8 }}>
            {isStay ? (
              <View style={{ flexDirection: 'row', backgroundColor: t.bg }}>
                {stayCell('ENTRADA', date, b.time, true)}
                {stayCell('SALIDA', shortDate(b.endDate), b.endTime)}
                <View style={{ width: 84, paddingVertical: 10, paddingHorizontal: 10, gap: 3, borderLeftWidth: 1, borderLeftColor: t.line }}>
                  <Text style={{ fontFamily: font.mono, fontSize: 10, color: t.dim, letterSpacing: 1 }}>NOCHES</Text>
                  <Text style={{ fontFamily: font.mono600, fontSize: 20, lineHeight: 24, color: t.accentText }}>{nights != null ? pad2(nights) : '--'}</Text>
                </View>
              </View>
            ) : null}
            {b.subtitle ? <Text style={{ fontFamily: font.sans, fontSize: 13, lineHeight: 18, color: t.body }}>{b.subtitle}</Text> : null}
            {b.code ? (
              <View style={{ backgroundColor: t.bg, paddingHorizontal: 12, paddingVertical: 10, gap: 3 }}>
                <Text style={{ fontFamily: font.mono, fontSize: 10, color: t.dim, letterSpacing: 1 }}>LOCALIZADOR</Text>
                <Text selectable style={{ fontFamily: font.mono600, fontSize: 22, color: t.fg, letterSpacing: 1.5 }}>{b.code}</Text>
              </View>
            ) : null}
            {b.notes ? <Text style={{ fontFamily: font.sans, fontSize: 13, lineHeight: 19, color: t.body }}>{b.notes}</Text> : null}
            {b.files.length > 0 ? <View style={{ gap: 6 }}>{b.files.map(fileRow)}</View> : (
              <Text style={{ fontFamily: font.mono, fontSize: 10, color: t.dim, letterSpacing: 0.7 }}>SIN ARCHIVO ADJUNTO</Text>
            )}
          </View>
        ) : null}
      </Enter>
    )
  }

  const placeTitle = (id: string | null) => {
    const row = id ? view.places.find(p => p.id === id) : null
    return row && typeof row.title === 'string' ? row.title : null
  }
  const empty = !loading && docs != null && files.length === 0 && docs.bookings.length === 0
  const allSaved = files.length > 0 && saved === files.length

  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      <View style={{ paddingTop: 6 + insets.top, paddingHorizontal: 20, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Pressable accessibilityRole="button" onPress={goBack} style={{ minHeight: 44, justifyContent: 'center' }}>
          <Text style={{ fontFamily: font.mono600, fontSize: 13, color: t.fg, letterSpacing: 0.52 }}>← VIAJES</Text>
        </Pressable>
        {files.length > 0 ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
            <View style={{ width: 7, height: 7, backgroundColor: allSaved ? t.ok : t.warn }} />
            <Text style={{ fontFamily: font.mono600, fontSize: 11, color: allSaved ? t.ok : t.warn, letterSpacing: 0.66 }}>{pad2(saved)}/{pad2(files.length)} EN EL MÓVIL</Text>
          </View>
        ) : null}
      </View>

      <View style={{ paddingHorizontal: 20, paddingTop: 4, paddingBottom: 12 }}>
        <Text accessibilityRole="header" style={{ fontFamily: font.cond700, fontSize: 34, lineHeight: 36, color: t.fg, textTransform: 'uppercase', letterSpacing: 0.3 }}>Entradas</Text>
      </View>

      {/* Filtro fijo: solo las categorías con contenido */}
      {groups.some(g => g.count > 0) ? (
        <View style={{ borderBottomWidth: 1, borderBottomColor: t.line, paddingBottom: 12 }}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: 20, gap: 6 }}>
            {groups.filter(g => g.count > 0).map(g => {
              const selected = g.key === active?.key
              return (
                <Pressable
                  key={g.key}
                  accessibilityRole="tab"
                  accessibilityState={{ selected }}
                  accessibilityLabel={`${g.label}, ${g.count}`}
                  onPress={() => pick(g.key)}
                  style={{ height: 44, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: selected ? t.accent : t.panel }}
                >
                  <Text style={{ fontFamily: font.cond700, fontSize: 14, letterSpacing: 0.84, color: selected ? t.onAccent : t.fg }}>{g.label}</Text>
                  <Text style={{ fontFamily: font.mono600, fontSize: 11, color: selected ? t.onAccent : t.dim }}>{pad2(g.count)}</Text>
                </Pressable>
              )
            })}
          </ScrollView>
        </View>
      ) : null}

      <ScrollView
        key={active?.key ?? 'none'}
        style={{ flex: 1 }}
        contentContainerStyle={{ flexGrow: 1, paddingTop: 12, paddingBottom: 24 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={t.dim} />}
      >
        {fromCache && docs ? (
          <View style={{ marginHorizontal: 20, marginBottom: 10, paddingHorizontal: 12, paddingVertical: 9, backgroundColor: t.warnBg }}>
            <Text style={{ fontFamily: font.mono, fontSize: 11, color: t.warnText, letterSpacing: 0.44 }}>SIN CONEXIÓN · LISTA GUARDADA</Text>
          </View>
        ) : null}
        {notice ? (
          <View style={{ marginHorizontal: 20, marginBottom: 10, paddingHorizontal: 12, paddingVertical: 9, backgroundColor: t.warnBg }}>
            <Text style={{ fontFamily: font.mono, fontSize: 11, color: t.warnText, letterSpacing: 0.44 }}>{notice}</Text>
          </View>
        ) : null}

        {isDemo || empty || (!loading && !docs) ? (
          <View style={{ marginHorizontal: 20, padding: 18, gap: 6, backgroundColor: t.panel, borderLeftWidth: 3, borderLeftColor: t.line }}>
            <Text style={{ fontFamily: font.cond700, fontSize: 24, color: t.fg, textTransform: 'uppercase' }}>
              {isDemo ? 'La demo no tiene entradas' : isDraft ? 'Aún sin entradas' : empty ? 'Sin reservas todavía' : 'No se pudo cargar'}
            </Text>
            <Text style={{ fontFamily: font.sans, fontSize: 15, lineHeight: 24, color: t.body }}>
              {isDemo ? 'Entra con tu cuenta para ver las de tus viajes.' : isDraft ? 'Este viaje vive solo en tu móvil. Entra con tu cuenta para guardarlo y añadirle vuelos, alojamientos y entradas.' : empty ? 'Añade vuelos, alojamientos y entradas en la web; aparecerán aquí con sus archivos.' : 'Sin conexión y sin copia guardada. Tira hacia abajo para reintentar.'}
            </Text>
          </View>
        ) : null}

        {active ? active.bookings.map(card) : null}

        {active && active.loose.length > 0 ? (
          <View style={{ marginHorizontal: 20, marginTop: active.bookings.length > 0 ? 10 : 0, gap: 6 }}>
            {active.bookings.length > 0 ? <Text style={{ fontFamily: font.mono600, fontSize: 11, color: t.dim, letterSpacing: 1.1, marginBottom: 2 }}>DOCUMENTOS SUELTOS</Text> : null}
            {active.loose.map(f => {
              const of = f.parentType === 'place' ? placeTitle(f.parentId) : null
              return (
                <View key={f.id} style={{ gap: 4 }}>
                  {of ? <Text numberOfLines={1} style={{ fontFamily: font.mono, fontSize: 10, color: t.dim, letterSpacing: 0.7, textTransform: 'uppercase' }}>{of}</Text> : null}
                  {fileRow(f)}
                </View>
              )
            })}
          </View>
        ) : null}
      </ScrollView>

      <TabBar active="entradas" bottom={insets.bottom} onPress={{
        hoy: () => router.replace({ pathname: '/viaje/[tripId]', params: { tripId } }),
        mapa: () => router.replace({ pathname: '/viaje/[tripId]/mapa', params: { tripId } }),
        viaje: () => router.replace({ pathname: '/viaje/[tripId]/plan', params: { tripId } }),
      }} />

      {/* Visor de imágenes a pantalla completa (entradas con QR, billetes en foto) */}
      <Modal visible={viewer != null} animationType="fade" onRequestClose={() => setViewer(null)} statusBarTranslucent>
        <View style={{ flex: 1, backgroundColor: '#000000' }}>
          {viewer ? <Image source={viewer.uri} contentFit="contain" style={{ flex: 1 }} accessibilityLabel={viewer.name} /> : null}
          <Tap
            accessibilityRole="button"
            accessibilityLabel="Cerrar"
            onPress={() => setViewer(null)}
            hitSlop={8}
            style={{ position: 'absolute', top: insets.top + 8, left: 14, width: 40, height: 40, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(15,16,18,0.72)' }}
          >
            <Text style={{ fontFamily: font.mono600, fontSize: 20, lineHeight: 22, color: '#F2F0EA' }}>←</Text>
          </Tap>
        </View>
      </Modal>
    </View>
  )
}
