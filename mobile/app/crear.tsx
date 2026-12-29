import { useMemo, useState } from 'react'
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native'
import { useRouter } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { font, useTheme } from '../theme'
import { Tap } from '../ui'
import { SwipeDeck } from '../ui/SwipeDeck'
import type { DeckCard, DeckPhoto } from '../ui/SwipeDeck'
import { useCatalog } from '../data/catalog'
import { createDraftTrip } from '../data/draft'
import { formatDayDate, pad2 } from '../data/places'
import { cityOf } from '@/lib/create/cities'
import { pickDeck, placeScore } from '@/lib/create/deck'
import { buildDraft } from '@/lib/create/draft'
import { TASTE_PHOTOS } from '@/lib/create/tastePhotos'
import { TASTES } from '@/lib/create/types'
import type { CatalogPhoto, CatalogPlace, Pace, Taste } from '@/lib/create/types'

// Crear un viaje deslizando: días y ritmo, gustos, lugares y borrador. Todo pasa
// en el móvil y sin cuenta; al final el borrador se guarda como viaje local.

type Step = 'dias' | 'ritmo' | 'gustos' | 'lugares' | 'borrador'
const STEPS: Step[] = ['dias', 'ritmo', 'gustos', 'lugares', 'borrador']
// Cartas del mazo de lugares: más días, más ciudades caben y más hay que preguntar.
const deckSize = (days: number) => (days <= 10 ? 30 : days <= 16 ? 40 : 50)

const TASTE_TEXT: Record<Taste, { title: string; body: string }> = {
  templos: { title: 'Templos y santuarios', body: 'Pagodas, jardines zen y caminos de torii.' },
  naturaleza: { title: 'Naturaleza', body: 'Montañas, bosques de bambú y jardines.' },
  comida: { title: 'Comer', body: 'Mercados, ramen, sushi e izakayas.' },
  moderna: { title: 'Ciudad moderna', body: 'Rascacielos, neones y miradores.' },
  pop: { title: 'Anime y cultura pop', body: 'Akihabara, manga, recreativos y Ghibli.' },
  onsen: { title: 'Onsen y relax', body: 'Baños termales y ryokan.' },
  arte: { title: 'Arte y museos', body: 'Museos, arte digital y arquitectura.' },
  compras: { title: 'Compras', body: 'Barrios comerciales, papelerías y segunda mano.' },
  noche: { title: 'Vida nocturna', body: 'Callejones de bares y karaoke.' },
  historia: { title: 'Historia', body: 'Castillos, barrios antiguos y samuráis.' },
}

const PACES: { key: Pace; title: string; body: string }[] = [
  { key: 'relajado', title: 'Relajado', body: 'Hasta 3 paradas al día. Tiempo para perderse y sentarse.' },
  { key: 'equilibrado', title: 'Equilibrado', body: 'Unas 4 paradas al día. Lo normal en un primer viaje.' },
  { key: 'intenso', title: 'Intenso', body: 'Hasta 6 paradas al día. Verlo todo, descansar a la vuelta.' },
]

const deckPhoto = (p: CatalogPhoto): DeckPhoto => ({ url: p.url, credit: p.author || p.license ? [p.author, p.license].filter(Boolean).join(' · ') : null })
const photosOf = (p: CatalogPlace): DeckPhoto[] => (p.photos ?? []).map(deckPhoto)

// 'DD/MM/AAAA' → 'YYYY-MM-DD', o null si no es una fecha real.
function parseDate(text: string): string | null {
  const m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(text.trim())
  if (!m) return null
  const d = Number(m[1])
  const mo = Number(m[2])
  const y = Number(m[3])
  const t = new Date(Date.UTC(y, mo - 1, d))
  if (t.getUTCFullYear() !== y || t.getUTCMonth() !== mo - 1 || t.getUTCDate() !== d) return null
  return `${y}-${pad2(mo)}-${pad2(d)}`
}

export default function Crear() {
  const t = useTheme()
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const catalog = useCatalog()

  const [step, setStep] = useState<Step>('dias')
  const [days, setDays] = useState(10)
  const [dateText, setDateText] = useState('')
  const [pace, setPace] = useState<Pace>('equilibrado')
  const [tasteAt, setTasteAt] = useState(0)
  const [tastes, setTastes] = useState<Taste[]>([])
  const [placeAt, setPlaceAt] = useState(0)
  const [likedIds, setLikedIds] = useState<string[]>([])
  const [rejectedIds, setRejectedIds] = useState<string[]>([])
  const [saving, setSaving] = useState(false)

  const startDate = parseDate(dateText)
  const dateBad = dateText.trim() !== '' && !startDate

  // Cada gusto tiene sus fotos propias; si faltan, la de un lugar que lo represente.
  const tasteCards: DeckCard[] = useMemo(() => TASTES.map(key => {
    let photos = TASTE_PHOTOS[key].map(deckPhoto)
    if (photos.length === 0) {
      const sample = catalog.places
        .filter(p => p.photoUrl && !p.passing && p.tastes.includes(key))
        .sort((a, b) => a.rank - b.rank || a.tastes.length - b.tastes.length || a.slug.localeCompare(b.slug))[0]
      photos = sample ? photosOf(sample).slice(0, 1) : []
    }
    return { id: key, title: TASTE_TEXT[key].title, kicker: null, body: TASTE_TEXT[key].body, photos }
  }), [catalog.places])

  // El mazo se fija al terminar los gustos: no cambia mientras se desliza. Las
  // paradas de paso no se preguntan: las coloca el borrador si quedan de camino.
  const deck = useMemo(() => pickDeck(catalog.places.filter(p => !p.passing), tastes, { size: deckSize(days) }), [catalog.places, tastes, days])
  const placeCards: DeckCard[] = useMemo(() => deck.map(p => ({
    id: p.id,
    title: p.name,
    kicker: [cityOf(p.city)?.name ?? p.city, p.area].filter(Boolean).join(' · ').toUpperCase(),
    body: p.why,
    photos: photosOf(p),
  })), [deck])

  const liked = deck.filter(p => likedIds.includes(p.id))
  const draft = useMemo(() => {
    if (step !== 'borrador') return null
    // Para rellenar: lo que no se eligió pero tampoco se rechazó, lo más afín primero.
    const extras = catalog.places
      .filter(p => !likedIds.includes(p.id) && !rejectedIds.includes(p.id))
      .sort((a, b) => placeScore(b, tastes) - placeScore(a, tastes) || a.rank - b.rank || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0))
    return buildDraft({ liked: deck.filter(p => likedIds.includes(p.id)), extras, days, pace, startDate })
  }, [step, catalog.places, deck, likedIds, rejectedIds, tastes, days, pace, startDate])

  const back = () => {
    const i = STEPS.indexOf(step)
    if (i === 0) { router.back(); return }
    if (step === 'lugares') { setPlaceAt(0); setLikedIds([]); setRejectedIds([]) }
    if (step === 'gustos') { setTasteAt(0); setTastes([]) }
    setStep(STEPS[i - 1])
  }

  const answerTaste = (card: DeckCard, yes: boolean) => {
    if (yes) setTastes(prev => [...prev, card.id as Taste])
    if (tasteAt + 1 >= tasteCards.length) setStep('lugares')
    else setTasteAt(tasteAt + 1)
  }
  const answerPlace = (card: DeckCard, yes: boolean) => {
    if (yes) setLikedIds(prev => [...prev, card.id])
    else setRejectedIds(prev => [...prev, card.id])
    if (placeAt + 1 >= placeCards.length) setStep('borrador')
    else setPlaceAt(placeAt + 1)
  }

  const save = async () => {
    if (!draft || saving) return
    setSaving(true)
    const tripId = await createDraftTrip(draft, { pace, startDate })
    router.replace({ pathname: '/viaje/[tripId]/plan', params: { tripId } })
  }

  const label = (text: string) => <Text style={{ fontFamily: font.mono600, fontSize: 11, color: t.dim, letterSpacing: 1.1 }}>{text}</Text>
  const heading = (text: string) => <Text accessibilityRole="header" style={{ fontFamily: font.cond700, fontSize: 34, lineHeight: 36, color: t.fg, textTransform: 'uppercase', letterSpacing: 0.34 }}>{text}</Text>
  const primary = (text: string, onPress: () => void, disabled = false) => (
    <Tap accessibilityRole="button" disabled={disabled} onPress={onPress} style={{ height: 56, alignItems: 'center', justifyContent: 'center', backgroundColor: t.accent, opacity: disabled ? 0.4 : 1 }}>
      <Text style={{ fontFamily: font.cond700, fontSize: 17, color: t.onAccent, textTransform: 'uppercase', letterSpacing: 0.68 }}>{text}</Text>
    </Tap>
  )

  const stepNo = STEPS.indexOf(step) + 1
  const empty = !catalog.loading && catalog.places.length === 0

  return (
    <View style={{ flex: 1, backgroundColor: t.bg, paddingTop: insets.top + 6, paddingBottom: insets.bottom + 12 }}>
      <View style={{ paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Atrás" onPress={back} style={{ minHeight: 44, justifyContent: 'center' }}>
          <Text style={{ fontFamily: font.mono600, fontSize: 13, color: t.fg, letterSpacing: 0.52 }}>← ATRÁS</Text>
        </Pressable>
        <Text style={{ fontFamily: font.mono600, fontSize: 11, color: t.dim, letterSpacing: 0.9 }}>PASO {pad2(stepNo)} / {pad2(STEPS.length)}</Text>
      </View>
      <View style={{ flexDirection: 'row', gap: 4, paddingHorizontal: 20, marginTop: 4, marginBottom: 18 }}>
        {STEPS.map((s, i) => <View key={s} style={{ flex: 1, height: 4, backgroundColor: i < stepNo ? t.accent : t.line }} />)}
      </View>

      {empty ? (
        <View style={{ flex: 1, paddingHorizontal: 20, gap: 12, justifyContent: 'center' }}>
          {heading('Sin catálogo')}
          <Text style={{ fontFamily: font.sans, fontSize: 15, lineHeight: 22, color: t.body }}>No se pudieron cargar los lugares. Hace falta conexión la primera vez.</Text>
          {primary('Reintentar', catalog.reload)}
        </View>
      ) : step === 'dias' ? (
        <View style={{ flex: 1, paddingHorizontal: 20, gap: 22 }}>
          {heading('¿Cuántos días?')}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Pressable accessibilityRole="button" accessibilityLabel="Un día menos" onPress={() => setDays(d => Math.max(2, d - 1))} style={{ width: 64, height: 64, alignItems: 'center', justifyContent: 'center', backgroundColor: t.panel }}>
              <Text style={{ fontFamily: font.mono600, fontSize: 28, color: t.fg }}>−</Text>
            </Pressable>
            <View style={{ flex: 1, alignItems: 'center' }}>
              <Text accessibilityLabel={`${days} días`} style={{ fontFamily: font.mono600, fontSize: 64, lineHeight: 68, color: t.fg }}>{pad2(days)}</Text>
              <Text style={{ fontFamily: font.mono, fontSize: 11, color: t.dim, letterSpacing: 1 }}>DÍAS</Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Un día más" onPress={() => setDays(d => Math.min(30, d + 1))} style={{ width: 64, height: 64, alignItems: 'center', justifyContent: 'center', backgroundColor: t.panel }}>
              <Text style={{ fontFamily: font.mono600, fontSize: 28, color: t.fg }}>+</Text>
            </Pressable>
          </View>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {[7, 10, 14, 21].map(n => (
              <Pressable key={n} accessibilityRole="radio" accessibilityState={{ selected: days === n }} onPress={() => setDays(n)} style={{ flex: 1, height: 44, alignItems: 'center', justifyContent: 'center', backgroundColor: days === n ? t.accent : t.panel }}>
                <Text style={{ fontFamily: font.mono600, fontSize: 13, color: days === n ? t.onAccent : t.fg }}>{n}</Text>
              </Pressable>
            ))}
          </View>
          <View style={{ gap: 8 }}>
            {label('FECHA DE LLEGADA · OPCIONAL')}
            <TextInput
              value={dateText}
              onChangeText={setDateText}
              placeholder="DD/MM/AAAA"
              placeholderTextColor={t.done}
              keyboardType="numbers-and-punctuation"
              accessibilityLabel="Fecha de llegada, día, mes y año. Opcional"
              style={{ height: 52, paddingHorizontal: 12, backgroundColor: t.panel, color: t.fg, fontFamily: font.mono600, fontSize: 18, borderWidth: 1.5, borderColor: dateBad ? t.warn : t.panel }}
            />
            <Text style={{ fontFamily: font.sans, fontSize: 13, lineHeight: 19, color: dateBad ? t.warn : t.body }}>
              {dateBad ? 'Esa fecha no existe. Escríbela como 12/11/2027.' : startDate ? `Llegas el ${formatDayDate(startDate) ?? ''}.` : 'Si aún no la sabes, déjalo vacío: la pones después.'}
            </Text>
          </View>
          <View style={{ flex: 1 }} />
          {primary('Seguir', () => setStep('ritmo'), dateBad)}
        </View>
      ) : step === 'ritmo' ? (
        <View style={{ flex: 1, paddingHorizontal: 20, gap: 14 }}>
          {heading('¿A qué ritmo?')}
          <View accessibilityRole="radiogroup" style={{ gap: 8, marginTop: 8 }}>
            {PACES.map(p => {
              const on = pace === p.key
              return (
                <Pressable key={p.key} accessibilityRole="radio" accessibilityState={{ selected: on }} onPress={() => setPace(p.key)} style={{ padding: 16, gap: 4, backgroundColor: t.panel, borderLeftWidth: 4, borderLeftColor: on ? t.accent : t.panel }}>
                  <Text style={{ fontFamily: font.cond700, fontSize: 22, color: on ? t.accentText : t.fg, textTransform: 'uppercase', letterSpacing: 0.44 }}>{p.title}</Text>
                  <Text style={{ fontFamily: font.sans, fontSize: 14, lineHeight: 20, color: t.body }}>{p.body}</Text>
                </Pressable>
              )
            })}
          </View>
          <View style={{ flex: 1 }} />
          {primary('Seguir', () => setStep('gustos'))}
        </View>
      ) : step === 'gustos' ? (
        <View style={{ flex: 1, paddingHorizontal: 20, gap: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
            {label('¿QUÉ TE APETECE?')}
            <Text style={{ fontFamily: font.mono, fontSize: 11, color: t.dim }}>{pad2(tasteAt + 1)} / {pad2(tasteCards.length)}</Text>
          </View>
          <SwipeDeck cards={tasteCards} index={tasteAt} onAnswer={answerTaste} yes="Me gusta" no="No tanto" />
        </View>
      ) : step === 'lugares' ? (
        <View style={{ flex: 1, paddingHorizontal: 20, gap: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            {label(`ELEGIDOS ${pad2(likedIds.length)}`)}
            <Text style={{ flex: 1, fontFamily: font.mono, fontSize: 11, color: t.dim }}>{pad2(placeAt + 1)} / {pad2(placeCards.length)}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Terminar ya y ver el viaje" disabled={likedIds.length === 0} onPress={() => setStep('borrador')} hitSlop={8} style={{ minHeight: 36, justifyContent: 'center', opacity: likedIds.length === 0 ? 0.35 : 1 }}>
              <Text style={{ fontFamily: font.mono600, fontSize: 11, color: t.accentText, letterSpacing: 0.8 }}>VER MI VIAJE →</Text>
            </Pressable>
          </View>
          <SwipeDeck cards={placeCards} index={placeAt} onAnswer={answerPlace} yes="Quiero ir" no="Paso" />
        </View>
      ) : draft ? (
        <View style={{ flex: 1 }}>
          <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 16, gap: 18 }}>
            {heading(liked.length === 0 ? 'No elegiste ningún lugar' : 'Tu viaje')}
            {liked.length === 0 ? (
              <Text style={{ fontFamily: font.sans, fontSize: 15, lineHeight: 22, color: t.body }}>Vuelve atrás y marca «Me interesa» en lo que te apetezca ver.</Text>
            ) : (
              <>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  {draft.cities.map(c => (
                    <View key={c.city} style={{ paddingHorizontal: 10, height: 40, justifyContent: 'center', backgroundColor: t.panel, borderLeftWidth: 3, borderLeftColor: t.accent }}>
                      <Text style={{ fontFamily: font.mono600, fontSize: 12, color: t.fg, letterSpacing: 0.6 }}>
                        {(cityOf(c.city)?.name ?? c.city).toUpperCase()} · {c.nights === 1 ? '1 NOCHE' : `${c.nights} NOCHES`}
                      </Text>
                    </View>
                  ))}
                </View>
                {draft.days.some(d => d.stops.length === 0) ? (
                  <View style={{ padding: 12, gap: 4, backgroundColor: t.panel }}>
                    {label(`DÍAS LIBRES · ${pad2(draft.days.filter(d => d.stops.length === 0).length)}`)}
                    <Text style={{ fontFamily: font.sans, fontSize: 13, lineHeight: 19, color: t.body }}>
                      Con lo que has elegido no se llenan todos los días. Quedan libres al final de cada ciudad: para descansar, repetir o añadir lo tuyo.
                    </Text>
                  </View>
                ) : null}
                {draft.days.map(d => (
                  <View key={d.number} style={{ gap: 6 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                      <Text style={{ fontFamily: font.mono600, fontSize: 11, color: t.dim, letterSpacing: 1 }}>DÍA {pad2(d.number)}{d.date ? ` · ${formatDayDate(d.date)}` : ''}</Text>
                      <View style={{ flex: 1, height: 1, backgroundColor: t.line }} />
                    </View>
                    <Text style={{ fontFamily: font.cond700, fontSize: 20, color: t.fg, textTransform: 'uppercase', letterSpacing: 0.3 }}>{d.title}</Text>
                    {d.stops.length === 0 ? (
                      <Text style={{ fontFamily: font.sans, fontSize: 13, color: t.dim }}>Día libre.</Text>
                    ) : d.stops.map((s, i) => (
                      <View key={s.place.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                        <Text style={{ width: 20, fontFamily: font.mono, fontSize: 11, color: t.dim }}>{pad2(i + 1)}</Text>
                        <Text numberOfLines={1} style={{ flex: 1, fontFamily: font.cond600, fontSize: 16, color: s.suggested ? t.dim : t.body, textTransform: 'uppercase' }}>{s.place.name}</Text>
                        {s.suggested ? <Text style={{ fontFamily: font.mono, fontSize: 9, color: t.dim, letterSpacing: 0.8 }}>{s.place.passing ? 'DE PASO' : 'SUGERIDO'}</Text> : null}
                      </View>
                    ))}
                  </View>
                ))}
                {draft.wishlist.length > 0 ? (
                  <View style={{ padding: 12, gap: 4, backgroundColor: t.panel }}>
                    {label(`NO CABEN · ${pad2(draft.wishlist.length)}`)}
                    <Text style={{ fontFamily: font.sans, fontSize: 13, lineHeight: 19, color: t.body }}>
                      {draft.wishlist.slice(0, 6).map(p => p.name).join(', ')}{draft.wishlist.length > 6 ? '…' : ''}. Con más días o un ritmo más intenso entrarían.
                    </Text>
                  </View>
                ) : null}
              </>
            )}
          </ScrollView>
          <View style={{ paddingHorizontal: 20, paddingTop: 10, borderTopWidth: 1, borderTopColor: t.line, gap: 8 }}>
            {primary(saving ? 'Guardando…' : 'Abrir mi viaje', () => { void save() }, saving || liked.length === 0)}
            <Text style={{ fontFamily: font.sans, fontSize: 12, lineHeight: 17, color: t.dim, textAlign: 'center' }}>Se guarda en este móvil. Podrás cambiarlo todo después.</Text>
          </View>
        </View>
      ) : null}
    </View>
  )
}
