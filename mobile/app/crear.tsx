import { useEffect, useMemo, useState } from 'react'
import { Alert, Modal, Pressable, ScrollView, Text, TextInput, View, useWindowDimensions } from 'react-native'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { font, useTheme } from '../theme'
import { Tap } from '../ui'
import { SwipeDeck } from '../ui/SwipeDeck'
import type { DeckCard, DeckPhoto } from '../ui/SwipeDeck'
import { useCatalog } from '../data/catalog'
import { useSession } from '../data/auth'
import { createDraftTrip, loadRecipe, replanTrip, tripSignature } from '../data/draft'
import type { StoredRecipe } from '../data/draft'
import { reviewDraft } from '../data/review'
import { DEMO_TRIP_ID, refresh, useTrip } from '../data/tripStore'
import { formatDayDate, pad2 } from '../data/places'
import { CITIES, cityOf } from '@/lib/create/cities'
import { buildCityDeck, orderCities } from '@/lib/create/deck'
import { maxBasesFor } from '@/lib/create/draft'
import { applyRecipe, changeLabel, extendToFit } from '@/lib/create/recipe'
import { citySeason, monthRanges, tripPeriods } from '@/lib/create/seasons'
import type { Change, ChangeBody, Recipe } from '@/lib/create/recipe'
import type { Proposal } from '@/lib/create/review'
import { newId } from '@/lib/places/search'
import { TASTES } from '@/lib/create/types'
import type { CatalogPhoto, CatalogPlace, Pace, Taste } from '@/lib/create/types'

// Crear un viaje deslizando: días y ritmo, ciudades, gustos, lugares (ciudad por
// ciudad, con sus platos) y borrador. Todo pasa en el móvil y sin cuenta; al
// final el borrador se guarda como viaje local.

type Step = 'dias' | 'ritmo' | 'gustos' | 'ciudades' | 'lugares' | 'borrador'
const STEPS: Step[] = ['dias', 'ritmo', 'ciudades', 'gustos', 'lugares', 'borrador']

const DISH_KIND = { plato: 'PLATO TÍPICO', dulce: 'DULCE TÍPICO', bebida: 'BEBIDA TÍPICA' } as const
const DISH_ID = 'plato:'
const dayWord = (n: number) => (n === 1 ? '1 DÍA' : `${n} DÍAS`)

// Hoja inferior abierta sobre el borrador
type Sheet =
  | null
  | { kind: 'stop'; placeId: string; city: string; cityDay: number; name: string }
  | { kind: 'left'; placeId: string; city: string; name: string }
  | { kind: 'history' }
  | { kind: 'review' }
type ReviewState = { loading: boolean; summary: string; proposals: Proposal[]; error: string | null }
const REVIEW_ERROR = {
  session: 'El repaso con IA necesita tu cuenta. Guarda el viaje, entra y vuelve con "Replanificar".',
  limit: 'Has llegado al tope de repasos de hoy. Mañana hay más.',
  offline: 'Sin conexión. El repaso con IA necesita red.',
  error: 'El repaso no ha salido. Prueba de nuevo en un momento.',
} as const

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

const deckPhoto = (p: CatalogPhoto): DeckPhoto => ({ url: p.url, credit: p.author || p.license ? [p.author, p.license].filter((x, i, all) => Boolean(x) && all.indexOf(x) === i).join(' · ') : null })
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
  // Con la letra del sistema muy ampliada, lo que va en fila pasa a ir apilado
  const bigText = useWindowDimensions().fontScale > 1.25
  const catalog = useCatalog()

  const [step, setStep] = useState<Step>('dias')
  const [days, setDays] = useState(10)
  const [dateText, setDateText] = useState('')
  const [pace, setPace] = useState<Pace>('equilibrado')
  const [tastes, setTastes] = useState<Taste[]>([])
  const [cityCardAt, setCityCardAt] = useState(0)
  const [chosen, setChosen] = useState<string[]>([])
  const [cityIdx, setCityIdx] = useState(0)
  const [cardAt, setCardAt] = useState(0)
  const [likedIds, setLikedIds] = useState<string[]>([])
  const [rejectedIds, setRejectedIds] = useState<string[]>([])
  const [likedDishIds, setLikedDishIds] = useState<string[]>([])
  // Cambios hechos sobre el borrador, en orden. El viaje se recalcula siempre
  // desde las respuestas más esta lista: deshacer uno es quitarlo de aquí.
  const [changes, setChanges] = useState<Change[]>([])
  const [sheet, setSheet] = useState<Sheet>(null)
  const [review, setReview] = useState<ReviewState | null>(null)
  // Replanificar un viaje ya guardado: se abre con su receta en el borrador.
  const { replan } = useLocalSearchParams<{ replan?: string }>()
  const replanId = typeof replan === 'string' && replan !== '' ? replan : null
  const trip = useTrip(replanId ?? DEMO_TRIP_ID)
  const [stored, setStored] = useState<StoredRecipe | null>(null)
  const [loadingRecipe, setLoadingRecipe] = useState(replanId != null)
  const { session } = useSession()
  const [saving, setSaving] = useState(false)

  const startDate = parseDate(dateText)
  // Periodos del año que pisa el viaje (cerezos, lluvias, festivos...); sin fecha, ninguno
  const periods = useMemo(() => tripPeriods(parseDate(dateText), days), [dateText, days])
  const dateBad = dateText.trim() !== '' && !startDate

  // Una carta por ciudad, en orden de ruta, con las portadas de sus imprescindibles.
  const cityCards: DeckCard[] = useMemo(() => orderCities(CITIES.map(c => c.key)).map(key => {
    const c = cityOf(key)!
    const from = (c.dayTripFrom ?? []).map(b => cityOf(b)?.name ?? b)
    const photos = catalog.places
      .filter(p => p.city === key && !p.passing && p.photoUrl)
      .sort((x, y) => Number(y.slug === c.cover) - Number(x.slug === c.cover) || x.rank - y.rank || (x.slug < y.slug ? -1 : 1))
      .slice(0, 4)
      .flatMap(p => photosOf(p).slice(0, 1))
    return {
      id: key,
      title: c.name,
      kicker: `${from.length > 0 ? `EXCURSIÓN DE UN DÍA · DESDE ${from.join(' O ').toUpperCase()}` : c.idealDays > c.minNights ? `MÍNIMO ${dayWord(c.minNights)} · IDEAL ${c.idealDays}` : `${dayWord(c.minNights)} COMO MÍNIMO`} · MEJOR ${monthRanges(c.bestMonths)}`,
      body: c.blurb,
      photos,
    }
  }).filter(c => catalog.places.some(p => p.city === c.id && !p.passing)), [catalog.places])

  // Ciudades donde se duerme entre las elegidas: una excursión no cuenta si su base también va.
  const basesOf = (keys: string[]) => keys.filter(k => !(cityOf(k)?.dayTripFrom ?? []).some(b => keys.includes(b))).length
  const fit = maxBasesFor(days)

  // Los mazos se fijan al terminar de elegir ciudades: uno por ciudad, en orden
  // de ruta. Las paradas de paso no se preguntan: las coloca el borrador.
  const ordered = useMemo(() => orderCities(chosen), [chosen])
  const cityDecks = useMemo(() => ordered.map(city => buildCityDeck({ city, places: catalog.places, dishes: catalog.dishes, tastes, days, cityCount: ordered.length })), [ordered, catalog.places, catalog.dishes, tastes, days])
  const city = ordered[cityIdx]
  const cityName = city ? cityOf(city)?.name ?? city : ''
  const cards: DeckCard[] = useMemo(() => (cityDecks[cityIdx] ?? []).map(c => c.kind === 'place' ? {
    id: c.place.id,
    title: c.place.name,
    kicker: [cityOf(c.place.city)?.name ?? c.place.city, c.place.area].filter(Boolean).join(' · ').toUpperCase(),
    body: c.place.why,
    photos: photosOf(c.place),
  } : {
    id: DISH_ID + c.dish.id,
    title: c.dish.name,
    kicker: `${DISH_KIND[c.dish.kind]} · ${(cityOf(c.dish.city)?.name ?? c.dish.city).toUpperCase()}`,
    body: c.dish.why,
    photos: c.dish.photoUrl ? [deckPhoto({ url: c.dish.photoUrl, author: c.dish.photoAuthor, license: c.dish.photoLicense, source: c.dish.photoSource })] : [],
  }), [cityDecks, cityIdx])
  const onDish = (cards[cardAt]?.id ?? '').startsWith(DISH_ID)

  const recipe: Recipe = useMemo(() => ({
    v: 1, days, pace, startDate, tastes, cities: ordered, likedIds, rejectedIds, likedDishIds, changes,
  }), [days, pace, startDate, tastes, ordered, likedIds, rejectedIds, likedDishIds, changes])
  const applied = useMemo(
    () => (step === 'borrador' ? applyRecipe(recipe, { places: catalog.places, dishes: catalog.dishes }) : null),
    [step, recipe, catalog.places, catalog.dishes],
  )
  const draft = applied?.draft ?? null
  // Lo que haría falta para que entre todo; null si ya cabe
  const stretch = useMemo(
    () => (draft && draft.needTotal > draft.days.length ? extendToFit(recipe, { places: catalog.places, dishes: catalog.dishes }) : null),
    [draft, recipe, catalog.places, catalog.dishes],
  )

  useEffect(() => {
    if (!replanId) return
    let live = true
    void refresh(replanId)
    void loadRecipe(replanId).then(found => {
      if (!live) return
      if (found) {
        const r = found.recipe
        setDays(r.days)
        setPace(r.pace)
        setDateText(r.startDate ? r.startDate.split('-').reverse().join('/') : '')
        setTastes(r.tastes)
        setChosen(r.cities)
        setCityIdx(Math.max(0, r.cities.length - 1))
        setLikedIds(r.likedIds)
        setRejectedIds(r.rejectedIds)
        setLikedDishIds(r.likedDishIds)
        setChanges(r.changes)
        setStored(found)
        setStep('borrador')
      }
      setLoadingRecipe(false)
    })
    return () => { live = false }
  }, [replanId])

  const resetPlaces = () => { setCityIdx(0); setCardAt(0); setLikedIds([]); setRejectedIds([]); setLikedDishIds([]) }
  const openDraft = () => setStep('borrador')

  const back = () => {
    const i = STEPS.indexOf(step)
    if (i === 0) { router.back(); return }
    if (step === 'lugares') resetPlaces()
    if (step === 'gustos') { setCityCardAt(0); setChosen([]) }
    if (step === 'ciudades') { setCityCardAt(0); setChosen([]) }
    setStep(STEPS[i - 1])
  }

  const toggleTaste = (key: Taste) => setTastes(prev => prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key])
  const answerCity = (card: DeckCard, yes: boolean) => {
    const next = yes ? [...chosen, card.id] : chosen
    setChosen(next)
    if (cityCardAt + 1 < cityCards.length) { setCityCardAt(cityCardAt + 1); return }
    // Sin ninguna ciudad no hay viaje: se vuelve a empezar la ronda.
    if (next.length === 0) { setCityCardAt(0); return }
    setStep('gustos')
  }
  const nextCity = () => {
    if (cityIdx + 1 >= ordered.length) openDraft()
    else { setCityIdx(cityIdx + 1); setCardAt(0) }
  }
  const answerCard = (card: DeckCard, yes: boolean) => {
    if (card.id.startsWith(DISH_ID)) { if (yes) setLikedDishIds(prev => [...prev, card.id.slice(DISH_ID.length)]) }
    else if (yes) setLikedIds(prev => [...prev, card.id])
    else setRejectedIds(prev => [...prev, card.id])
    if (cardAt + 1 >= cards.length) nextCity()
    else setCardAt(cardAt + 1)
  }
  // Quita la ciudad que se está viendo, con todo lo marcado en ella.
  const dropCity = () => {
    if (!city) return
    const rest = ordered.filter(c => c !== city)
    const gone = new Set(catalog.places.filter(p => p.city === city).map(p => p.id))
    const goneDishes = new Set(catalog.dishes.filter(d => d.city === city).map(d => d.id))
    setLikedIds(prev => prev.filter(id => !gone.has(id)))
    setLikedDishIds(prev => prev.filter(id => !goneDishes.has(id)))
    setChosen(rest)
    setCardAt(0)
    if (rest.length === 0) { resetPlaces(); setCityCardAt(0); setStep('ciudades'); return }
    if (cityIdx >= rest.length) openDraft()
  }

  // Borrador: cada ajuste es un cambio más de la lista.
  const push = (bodies: ChangeBody[], by: 'user' | 'ai' = 'user', why?: string) => setChanges(prev => [
    ...prev,
    ...bodies.map(b => ({ ...b, id: newId(), at: Date.now(), by, ...(why ? { why } : {}) }) as Change),
  ])
  const undo = (id: string) => setChanges(prev => prev.filter(c => c.id !== id))
  const fixCity = (key: string, n: number) => push([{ kind: 'cityDays', city: key, days: n }])
  const removeCity = (key: string) => push([{ kind: 'removeCity', city: key }])
  const removeDay = (dayCity: string, cityDaysNow: number, stopIds: string[]) => {
    if (cityDaysNow <= 1) removeCity(dayCity)
    else push([{ kind: 'removeDay', city: dayCity, placeIds: stopIds, days: cityDaysNow - 1 }])
  }

  // Repaso con IA: las propuestas que ya no encajan con el borrador no se enseñan.
  const runReview = async () => {
    if (!draft) return
    setSheet({ kind: 'review' })
    setReview({ loading: true, summary: '', proposals: [], error: null })
    const result = await reviewDraft(draft, pace)
    if (!result.ok) { setReview({ loading: false, summary: '', proposals: [], error: REVIEW_ERROR[result.reason] }); return }
    const fits = (p: Proposal) => !applyRecipe(
      { ...recipe, changes: [...changes, { ...p.change, id: 'prueba', at: 0, by: 'ai' } as Change] },
      { places: catalog.places, dishes: catalog.dishes },
    ).skipped.includes('prueba')
    setReview({ loading: false, summary: result.summary, proposals: result.proposals.filter(fits), error: null })
  }
  const answerProposal = (p: Proposal, accept: boolean) => {
    if (accept) push([p.change], 'ai', p.why)
    setReview(prev => (prev ? { ...prev, proposals: prev.proposals.filter(x => x !== p) } : prev))
  }

  // Al replanificar hace falta el viaje cargado: sin él no se sabe qué sustituir.
  const tripReady = !replanId || trip.view.trip_days.length > 0
  const openPlan = (tripId: string) => router.replace({ pathname: '/viaje/[tripId]/plan', params: { tripId } })
  const save = async () => {
    if (!draft || saving || draft.days.length === 0 || !tripReady) return
    const input = { pace, startDate, recipe }
    if (!replanId) {
      setSaving(true)
      openPlan(await createDraftTrip(draft, input))
      return
    }
    const go = async () => {
      setSaving(true)
      await replanTrip(replanId, trip.view, draft, input)
      openPlan(replanId)
    }
    if (stored && tripSignature(trip.view) !== stored.signature) {
      Alert.alert(
        'Se rehace el itinerario',
        'Has cambiado este viaje a mano después de crearlo. Al guardar se pierden esos cambios: paradas añadidas, quitadas o movidas.',
        [{ text: 'Cancelar', style: 'cancel' }, { text: 'Guardar', style: 'destructive', onPress: () => { void go() } }],
        { cancelable: true },
      )
    } else void go()
  }

  const label = (text: string) => <Text style={{ fontFamily: font.mono600, fontSize: 11, color: t.dim, letterSpacing: 1.1 }}>{text}</Text>
  const heading = (text: string) => <Text accessibilityRole="header" style={{ fontFamily: font.cond700, fontSize: 34, lineHeight: 36, color: t.fg, textTransform: 'uppercase', letterSpacing: 0.34 }}>{text}</Text>
  const primary = (text: string, onPress: () => void, disabled = false) => (
    <Tap accessibilityRole="button" disabled={disabled} onPress={onPress} style={{ minHeight: 56, paddingVertical: 8, paddingHorizontal: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: t.accent, opacity: disabled ? 0.4 : 1 }}>
      <Text style={{ fontFamily: font.cond700, fontSize: 17, color: t.onAccent, textTransform: 'uppercase', letterSpacing: 0.68, textAlign: 'center' }}>{text}</Text>
    </Tap>
  )

  const small = (text: string, onPress: () => void, opts: { disabled?: boolean; accent?: boolean; a11y?: string } = {}) => (
    <Pressable accessibilityRole="button" accessibilityLabel={opts.a11y ?? text} disabled={opts.disabled} onPress={onPress} style={{ minHeight: 48, paddingHorizontal: 12, justifyContent: 'center', backgroundColor: t.panel, opacity: opts.disabled ? 0.35 : 1 }}>
      <Text style={{ fontFamily: font.mono600, fontSize: 10, color: opts.accent ? t.accentText : t.fg, letterSpacing: 0.8 }}>{text}</Text>
    </Pressable>
  )
  const nameOfCity = (key: string) => cityOf(key)?.name ?? key
  // Días de una ciudad dentro del borrador, para elegir destino al mover o añadir
  const cityDaysOf = (key: string) => (draft?.days ?? []).filter(d => d.city === key)
  // Historial: lo último arriba, agrupado por el día donde está hoy el lugar, o por ciudad
  const historyGroups: { title: string; items: Change[] }[] = []
  for (const c of [...changes].reverse()) {
    const n = applied?.where[c.id]
    const title = n != null ? `DÍA ${pad2(n)}` : 'city' in c ? nameOfCity(c.city).toUpperCase() : 'VIAJE'
    const group = historyGroups.find(g => g.title === title)
    if (group) group.items.push(c)
    else historyGroups.push({ title, items: [c] })
  }

  // Replanificando: salir al viaje sin guardar. Si hay cambios, se pregunta antes.
  const leave = () => {
    const exit = () => (router.canGoBack() ? router.back() : replanId ? openPlan(replanId) : router.replace('/viajes'))
    if (!stored || JSON.stringify(recipe) === JSON.stringify(stored.recipe)) { exit(); return }
    Alert.alert('¿Salir sin guardar?', 'Los cambios que has hecho aquí no se aplican al viaje.', [
      { text: 'Seguir aquí', style: 'cancel' },
      { text: 'Salir', style: 'destructive', onPress: exit },
    ], { cancelable: true })
  }

  const stepNo = STEPS.indexOf(step) + 1
  const empty = !catalog.loading && catalog.places.length === 0

  return (
    <View style={{ flex: 1, backgroundColor: t.bg, paddingTop: insets.top + 6, paddingBottom: insets.bottom + 12 }}>
      <View style={{ paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        {replanId && step === 'borrador' ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Salir y volver al viaje" onPress={leave} style={{ minHeight: 44, justifyContent: 'center' }}>
            <Text style={{ fontFamily: font.mono600, fontSize: 13, color: t.fg, letterSpacing: 0.52 }}>← VIAJE</Text>
          </Pressable>
        ) : (
          <Pressable accessibilityRole="button" accessibilityLabel="Atrás" onPress={back} style={{ minHeight: 44, justifyContent: 'center' }}>
            <Text style={{ fontFamily: font.mono600, fontSize: 13, color: t.fg, letterSpacing: 0.52 }}>← ATRÁS</Text>
          </Pressable>
        )}
        {replanId && step !== 'borrador' ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Salir y volver al viaje" onPress={leave} hitSlop={8} style={{ minHeight: 44, justifyContent: 'center' }}>
            <Text style={{ fontFamily: font.mono600, fontSize: 11, color: t.accentText, letterSpacing: 0.9 }}>SALIR</Text>
          </Pressable>
        ) : (
          <Text style={{ fontFamily: font.mono600, fontSize: 11, color: t.dim, letterSpacing: 0.9 }}>PASO {pad2(stepNo)} / {pad2(STEPS.length)}</Text>
        )}
      </View>
      <View style={{ flexDirection: 'row', gap: 4, paddingHorizontal: 20, marginTop: 4, marginBottom: 18 }}>
        {STEPS.map((s, i) => <View key={s} style={{ flex: 1, height: 4, backgroundColor: i < stepNo ? t.accent : t.line }} />)}
      </View>

      {loadingRecipe ? (
        <View style={{ flex: 1, paddingHorizontal: 20, justifyContent: 'center' }}>
          <Text style={{ fontFamily: font.mono600, fontSize: 12, color: t.dim, letterSpacing: 1 }}>CARGANDO TU VIAJE…</Text>
        </View>
      ) : replanId && !stored ? (
        <View style={{ flex: 1, paddingHorizontal: 20, gap: 12, justifyContent: 'center' }}>
          {heading('No se puede replanificar')}
          <Text style={{ fontFamily: font.sans, fontSize: 15, lineHeight: 22, color: t.body }}>Las respuestas de este viaje se guardaron en el móvil donde se creó, y aquí no están.</Text>
          {primary('Volver', () => router.back())}
        </View>
      ) : empty ? (
        <View style={{ flex: 1, paddingHorizontal: 20, gap: 12, justifyContent: 'center' }}>
          {heading('Sin catálogo')}
          <Text style={{ fontFamily: font.sans, fontSize: 15, lineHeight: 22, color: t.body }}>No se pudieron cargar los lugares. Hace falta conexión la primera vez.</Text>
          {primary('Reintentar', catalog.reload)}
        </View>
      ) : step === 'dias' ? (
        <View style={{ flex: 1, paddingHorizontal: 20, gap: 12 }}>
          {/* Con letra grande o pantalla pequeña el contenido no cabe: se desplaza y el botón sigue a la vista */}
          <ScrollView style={{ flex: 1 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 22, paddingBottom: 8 }}>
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
              <Pressable key={n} accessibilityRole="radio" accessibilityState={{ selected: days === n }} onPress={() => setDays(n)} style={{ flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', backgroundColor: days === n ? t.accent : t.panel }}>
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
            {periods.map(p => (
              <View key={p.key} style={{ padding: 10, gap: 2, backgroundColor: t.panel, borderLeftWidth: 3, borderLeftColor: t.line }}>
                <Text style={{ fontFamily: font.mono600, fontSize: 11, color: t.fg, letterSpacing: 0.8 }}>{p.title.toUpperCase()}</Text>
                <Text style={{ fontFamily: font.sans, fontSize: 13, lineHeight: 19, color: t.body }}>{p.note}</Text>
              </View>
            ))}
          </View>
          </ScrollView>
          {primary('Seguir', () => setStep('ritmo'), dateBad)}
        </View>
      ) : step === 'ritmo' ? (
        <View style={{ flex: 1, paddingHorizontal: 20, gap: 12 }}>
          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ gap: 14, paddingBottom: 8 }}>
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
          <Text style={{ fontFamily: font.sans, fontSize: 13, lineHeight: 19, color: t.dim }}>Aparte, algún día lleva una o dos paradas cortas que quedan de camino: no cuentan en ese número.</Text>
          </ScrollView>
          {primary('Seguir', () => setStep('ciudades'))}
        </View>
      ) : step === 'gustos' ? (
        <View style={{ flex: 1, paddingHorizontal: 20, gap: 14 }}>
          {heading('¿Qué te apetece ver?')}
          <Text style={{ fontFamily: font.sans, fontSize: 14, lineHeight: 20, color: t.body }}>Marca lo que más te tire. Sale primero en cada ciudad; lo demás también aparece.</Text>
          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingBottom: 8 }}>
            {TASTES.map(key => {
              const on = tastes.includes(key)
              return (
                <Pressable key={key} accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => toggleTaste(key)} style={{ width: bigText ? '100%' : '48.5%', minHeight: 84, padding: 12, gap: 4, backgroundColor: t.panel, borderLeftWidth: 4, borderLeftColor: on ? t.accent : t.panel }}>
                  <Text style={{ fontFamily: font.cond700, fontSize: 18, lineHeight: 20, color: on ? t.accentText : t.fg, textTransform: 'uppercase', letterSpacing: 0.36 }}>{TASTE_TEXT[key].title}</Text>
                  <Text numberOfLines={bigText ? 3 : 2} style={{ fontFamily: font.sans, fontSize: 12, lineHeight: 16, color: t.body }}>{TASTE_TEXT[key].body}</Text>
                </Pressable>
              )
            })}
          </ScrollView>
          {primary(tastes.length === 0 ? 'Me da igual, seguir' : 'Seguir', () => { resetPlaces(); setStep('lugares') })}
        </View>
      ) : step === 'ciudades' ? (
        <View style={{ flex: 1, paddingHorizontal: 20, gap: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 10 }}>
            <Text style={{ flex: 1, fontFamily: font.mono600, fontSize: 11, color: basesOf(chosen) > fit ? t.warn : t.dim, letterSpacing: 1.1 }}>
              {`ELEGIDAS ${pad2(chosen.length)} · EN ${days} DÍAS CABEN ${fit}`}
            </Text>
            <Text style={{ fontFamily: font.mono, fontSize: 11, color: t.dim }}>{pad2(cityCardAt + 1)} / {pad2(cityCards.length)}</Text>
          </View>
          {chosen.length > days ? (
            <Text style={{ fontFamily: font.sans, fontSize: 13, lineHeight: 18, color: t.warn }}>Llevas más ciudades que días: alguna se quedará fuera. En el borrador podrás alargar el viaje o quitar las que sobren.</Text>
          ) : basesOf(chosen) > fit ? (
            <Text style={{ fontFamily: font.sans, fontSize: 13, lineHeight: 18, color: t.body }}>Llevas más ciudades de las que caben con calma. Puedes seguir: en el borrador decides cuál quitar.</Text>
          ) : null}
          <SwipeDeck cards={cityCards} index={cityCardAt} onAnswer={answerCity} yes="Quiero ir" no="Esta vez no" />
        </View>
      ) : step === 'lugares' ? (
        <View style={{ flex: 1, paddingHorizontal: 20, gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 10 }}>
            {label(`CIUDAD ${pad2(cityIdx + 1)} / ${pad2(ordered.length)}`)}
            <Text style={{ fontFamily: font.mono, fontSize: 11, color: t.dim }}>{pad2(Math.min(cardAt + 1, cards.length))} / {pad2(cards.length)}</Text>
          </View>
          <View style={{ flexDirection: bigText ? 'column' : 'row', alignItems: bigText ? 'stretch' : 'center', gap: 8 }}>
            <Text accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={{ flex: bigText ? undefined : 1, fontFamily: font.cond700, fontSize: 28, lineHeight: 30, color: t.fg, textTransform: 'uppercase', letterSpacing: 0.3 }}>{cityName}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              <Pressable accessibilityRole="button" accessibilityLabel={`Quitar ${cityName} del viaje`} onPress={dropCity} hitSlop={6} style={{ minHeight: 44, paddingHorizontal: 10, justifyContent: 'center', borderWidth: 1, borderColor: t.line }}>
                <Text style={{ fontFamily: font.mono600, fontSize: 11, color: t.dim, letterSpacing: 0.8 }}>QUITAR</Text>
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel={cityIdx + 1 >= ordered.length ? 'Terminar y ver el viaje' : 'Pasar a la siguiente ciudad'} onPress={nextCity} hitSlop={6} style={{ minHeight: 44, paddingHorizontal: 10, justifyContent: 'center', backgroundColor: t.panel }}>
                <Text style={{ fontFamily: font.mono600, fontSize: 11, color: t.accentText, letterSpacing: 0.8 }}>{cityIdx + 1 >= ordered.length ? 'VER MI VIAJE →' : 'SIGUIENTE →'}</Text>
              </Pressable>
            </View>
          </View>
          {cards.length === 0 ? (
            <View style={{ flex: 1, justifyContent: 'center', gap: 12 }}>
              <Text style={{ fontFamily: font.sans, fontSize: 15, lineHeight: 22, color: t.body }}>Aún no hay lugares de {cityName} en el catálogo.</Text>
              {primary('Seguir', nextCity)}
            </View>
          ) : (
            <SwipeDeck cards={cards} index={cardAt} onAnswer={answerCard} yes={onDish ? 'Quiero probarlo' : 'Quiero ir'} no="Esta vez no" />
          )}
        </View>
      ) : draft && applied ? (
        <View style={{ flex: 1 }}>
          <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 16, gap: 18 }}>
            {heading(draft.days.length === 0 ? 'Sin viaje todavía' : 'Tu viaje')}
            {draft.days.length === 0 ? (
              <Text style={{ fontFamily: font.sans, fontSize: 15, lineHeight: 22, color: t.body }}>Vuelve atrás y elige al menos una ciudad.</Text>
            ) : (
              <>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  {small('DESHACER', () => undo(changes[changes.length - 1].id), { disabled: changes.length === 0, a11y: 'Deshacer el último cambio' })}
                  {small(`HISTORIAL · ${pad2(changes.length)}`, () => setSheet({ kind: 'history' }), { disabled: changes.length === 0, a11y: `Historial, ${changes.length} cambios` })}
                  {replanId ? small('CAMBIAR LUGARES', back, { a11y: 'Volver a los lugares y ciudades' }) : null}
                  {small('REPASAR CON IA', () => { void runReview() }, { accent: true, disabled: !session, a11y: session ? 'Repasar el viaje con IA' : 'Repasar con IA: necesita tu cuenta' })}
                </View>
                {!session ? (
                  <Text style={{ marginTop: -10, fontFamily: font.sans, fontSize: 12, lineHeight: 17, color: t.dim }}>El repaso con IA pide cuenta: guarda el viaje, entra y vuelve con "Replanificar".</Text>
                ) : null}
                {stretch ? (
                  <View style={{ padding: 12, gap: 8, backgroundColor: t.panel, borderLeftWidth: 3, borderLeftColor: t.warn }}>
                    <Text style={{ fontFamily: font.mono600, fontSize: 11, lineHeight: 16, color: t.warn, letterSpacing: 1 }}>
                      {stretch.changes.length > 0 ? `PARA VERLO TODO NECESITAS ${dayWord(stretch.days)} · TIENES ${draft.days.length}` : `LO ELEGIDO NO CABE EN 30 DÍAS · TIENES ${draft.days.length}`}
                    </Text>
                    {draft.dropped.length > 0 ? (
                      <Text style={{ fontFamily: font.sans, fontSize: 13, lineHeight: 19, color: t.fg }}>
                        {draft.dropped.length === 1 ? 'Se queda fuera' : 'Se quedan fuera'} {draft.dropped.map(nameOfCity).join(', ')}: en {dayWord(draft.days.length).toLowerCase()} no hay un día para cada ciudad.
                      </Text>
                    ) : null}
                    <Text style={{ fontFamily: font.sans, fontSize: 13, lineHeight: 19, color: t.body }}>
                      {stretch.changes.length > 0 ? 'Abajo ves en qué ciudades falta sitio. Puedes pasar días de una a otra, quitar lugares o ciudades, o alargar el viaje.' : 'Quita lugares o alguna ciudad: abajo ves dónde falta sitio.'}
                    </Text>
                    {stretch.changes.length > 0 ? (
                      <Tap accessibilityRole="button" onPress={() => push(stretch.changes)} style={{ minHeight: 44, paddingVertical: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: t.bg }}>
                        <Text style={{ fontFamily: font.cond700, fontSize: 15, color: t.fg, textTransform: 'uppercase', letterSpacing: 0.6, textAlign: 'center' }}>Alargar el viaje a {stretch.days} días</Text>
                      </Tap>
                    ) : null}
                  </View>
                ) : null}
                {periods.length > 0 ? (
                  <View style={{ padding: 12, gap: 8, backgroundColor: t.panel }}>
                    {label('EN ESAS FECHAS')}
                    {periods.map(p => (
                      <Text key={p.key} style={{ fontFamily: font.sans, fontSize: 13, lineHeight: 19, color: t.body }}>
                        <Text style={{ fontFamily: font.mono600, fontSize: 11, color: t.fg, letterSpacing: 0.6 }}>{p.title.toUpperCase()} · </Text>{p.note}
                      </Text>
                    ))}
                  </View>
                ) : null}
                <View style={{ gap: 6 }}>
                  {label(`CIUDADES · ${dayWord(draft.days.length)} EN TOTAL`)}
                  {draft.cityDays.map(c => {
                    const name = nameOfCity(c.city)
                    const several = draft.cityDays.length > 1
                    const short = c.left.length > 0
                    const meta = cityOf(c.city)
                    // Menos días de los que la ciudad pide, y cómo es el mes en que cae
                    const few = !c.excursion && meta != null && c.days < meta.minNights
                    const tight = !c.excursion && meta != null && !few && c.days < meta.idealDays
                    const when = draft.days.find(d => d.city === c.city)?.date ?? null
                    const season = when ? citySeason(c.city, Number(when.slice(5, 7))) : null
                    const box = { width: 44, height: 44, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: t.bg }
                    return (
                      <View key={c.city} style={{ paddingLeft: 10, paddingRight: 6, paddingVertical: 6, gap: 4, backgroundColor: t.panel, borderLeftWidth: 3, borderLeftColor: short ? t.warn : c.excursion ? t.line : t.accent }}>
                        <View style={{ flexDirection: bigText ? 'column' : 'row', alignItems: bigText ? 'flex-start' : 'center', gap: 8 }}>
                          <View style={{ flex: bigText ? undefined : 1 }}>
                            <Text numberOfLines={1} style={{ fontFamily: font.cond700, fontSize: 18, color: t.fg, textTransform: 'uppercase', letterSpacing: 0.3 }}>{name}</Text>
                            <Text style={{ fontFamily: font.mono, fontSize: 10, color: t.dim, letterSpacing: 0.8 }}>{c.excursion ? `EXCURSIÓN DESDE ${nameOfCity(c.base ?? '').toUpperCase()}` : tight ? `${dayWord(c.days)} · IDEAL ${meta?.idealDays}` : dayWord(c.days)}{season?.kind === 'best' ? ' · BUEN MES' : ''}</Text>
                          </View>
                          {several ? (
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                              <Pressable accessibilityRole="button" accessibilityLabel={`Un día menos en ${name}`} disabled={!c.canRemoveDay} onPress={() => fixCity(c.city, c.days - 1)} style={{ ...box, opacity: c.canRemoveDay ? 1 : 0.3 }}>
                                <Text style={{ fontFamily: font.mono600, fontSize: 20, color: t.fg }}>−</Text>
                              </Pressable>
                              <Text accessibilityLabel={`${c.days} días en ${name}`} style={{ minWidth: 26, textAlign: 'center', fontFamily: font.mono600, fontSize: 16, color: t.fg }}>{c.days}</Text>
                              <Pressable accessibilityRole="button" accessibilityLabel={`Un día más en ${name}`} disabled={!c.canAdd} onPress={() => fixCity(c.city, c.days + 1)} style={{ ...box, opacity: c.canAdd ? 1 : 0.3 }}>
                                <Text style={{ fontFamily: font.mono600, fontSize: 20, color: t.fg }}>+</Text>
                              </Pressable>
                              <Pressable accessibilityRole="button" accessibilityLabel={`Quitar ${name} del viaje`} onPress={() => removeCity(c.city)} style={{ minWidth: 56, height: 44, alignItems: 'center', justifyContent: 'center' }}>
                                <Text style={{ fontFamily: font.mono600, fontSize: 10, color: t.dim, letterSpacing: 0.8 }}>QUITAR</Text>
                              </Pressable>
                            </View>
                          ) : null}
                        </View>
                        {few ? (
                          <Text style={{ fontFamily: font.mono600, fontSize: 10, lineHeight: 15, color: t.warn, letterSpacing: 0.6 }}>
                            SE QUEDA CORTA · MÍNIMO RECOMENDADO {dayWord(meta?.minNights ?? 1)}, IDEAL {meta?.idealDays}
                          </Text>
                        ) : null}
                        {season?.kind === 'hard' ? (
                          <Text style={{ fontFamily: font.sans, fontSize: 12, lineHeight: 17, color: t.body }}>Mes difícil aquí. {season.note}</Text>
                        ) : null}
                        {short ? (
                          <Text style={{ fontFamily: font.mono600, fontSize: 10, lineHeight: 15, color: t.warn, letterSpacing: 0.6 }}>
                            {c.left.length === 1 ? 'FALTA 1 LUGAR' : `FALTAN ${c.left.length} LUGARES`} · CON {c.needDays === 1 ? '1 DÍA' : `${c.needDays} DÍAS`} MÁS {c.left.length === 1 ? 'CABE' : 'CABEN'}
                          </Text>
                        ) : null}
                      </View>
                    )
                  })}
                  {draft.cityDays.length > 1 ? (
                    <Text style={{ fontFamily: font.sans, fontSize: 12, lineHeight: 17, color: t.dim }}>El viaje dura lo mismo: los días que quitas a una ciudad pasan a las demás.</Text>
                  ) : null}
                </View>
                {draft.days.some(d => d.stops.length === 0) ? (
                  <View style={{ padding: 12, gap: 4, backgroundColor: t.panel }}>
                    {label(`DÍAS LIBRES · ${pad2(draft.days.filter(d => d.stops.length === 0).length)}`)}
                    <Text style={{ fontFamily: font.sans, fontSize: 13, lineHeight: 19, color: t.body }}>
                      Con lo que has elegido no se llenan todos los días. Quedan libres al final de cada ciudad: para descansar, repetir o añadir lo tuyo.
                    </Text>
                  </View>
                ) : null}
                {draft.days.some(d => d.stops.some(x => x.suggested)) ? (
                  <Text style={{ fontFamily: font.sans, fontSize: 12, lineHeight: 17, color: t.dim }}>
                    SUGERIDO: no lo elegiste, lo propone Tabi para completar el día. DE PASO: parada corta que queda de camino. Toca cualquiera para quitarla o moverla.
                  </Text>
                ) : null}
                {draft.days.map(d => {
                  const inCity = draft.cityDays.find(c => c.city === d.city)?.days ?? 1
                  const cityDay = cityDaysOf(d.city).findIndex(x => x.number === d.number) + 1
                  return (
                    <View key={d.number} style={{ gap: 6 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                        <Text style={{ fontFamily: font.mono600, fontSize: 11, color: t.dim, letterSpacing: 1 }}>DÍA {pad2(d.number)}{d.date ? ` · ${formatDayDate(d.date)}` : ''}</Text>
                        <View style={{ flex: 1, height: 1, backgroundColor: t.line }} />
                        {draft.cityDays.length > 1 ? (
                          <Pressable accessibilityRole="button" accessibilityLabel={`Quitar el día ${d.number}`} onPress={() => removeDay(d.city, inCity, d.stops.map(x => x.place.id))} style={{ minHeight: 48, paddingLeft: 10, justifyContent: 'center' }}>
                            <Text style={{ fontFamily: font.mono600, fontSize: 10, color: t.dim, letterSpacing: 0.8 }}>QUITAR DÍA</Text>
                          </Pressable>
                        ) : null}
                      </View>
                      <Text style={{ fontFamily: font.cond700, fontSize: 20, color: t.fg, textTransform: 'uppercase', letterSpacing: 0.3 }}>{d.title}</Text>
                      {d.stops.length === 0 ? (
                        <Text style={{ fontFamily: font.sans, fontSize: 13, color: t.dim }}>Día libre.</Text>
                      ) : d.stops.map((x, i) => (
                        <Pressable key={x.place.id} accessibilityRole="button" accessibilityLabel={`${x.place.name}. Quitar o mover`} onPress={() => setSheet({ kind: 'stop', placeId: x.place.id, city: d.city, cityDay, name: x.place.name })} style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                          <Text style={{ width: 20, fontFamily: font.mono, fontSize: 11, color: t.dim }}>{pad2(i + 1)}</Text>
                          <Text numberOfLines={2} style={{ flex: 1, fontFamily: font.cond600, fontSize: 16, color: x.suggested ? t.dim : t.body, textTransform: 'uppercase' }}>{x.place.name}</Text>
                          {x.suggested ? <Text style={{ fontFamily: font.mono, fontSize: 9, color: t.dim, letterSpacing: 0.8 }}>{x.place.passing ? 'DE PASO' : 'SUGERIDO'}</Text> : null}
                          <Text style={{ fontFamily: font.mono600, fontSize: 14, color: t.dim }}>···</Text>
                        </Pressable>
                      ))}
                      {d.eat.length > 0 ? (
                        <View style={{ flexDirection: 'row', gap: 10, paddingVertical: 6, paddingHorizontal: 10, backgroundColor: t.panel }}>
                          <Text style={{ fontFamily: font.mono600, fontSize: 10, color: t.accentText, letterSpacing: 0.8, lineHeight: 19 }}>PROBAR</Text>
                          <Text style={{ flex: 1, fontFamily: font.sans, fontSize: 13, lineHeight: 19, color: t.body }}>{d.eat.map(e => e.name).join(', ')}</Text>
                        </View>
                      ) : null}
                    </View>
                  )
                })}
                {draft.cityDays.some(c => c.left.length > 0) ? (
                  <View style={{ padding: 12, gap: 10, backgroundColor: t.panel }}>
                    {label(`NO CABEN · ${pad2(draft.cityDays.reduce((n, c) => n + c.left.length, 0))}`)}
                    <Text style={{ fontFamily: font.sans, fontSize: 13, lineHeight: 19, color: t.body }}>Dale más días a su ciudad o mete uno a mano en el día que quieras; ese día quedará más cargado.</Text>
                    {draft.cityDays.filter(c => c.left.length > 0).map(c => (
                      <View key={c.city} style={{ gap: 2 }}>
                        <Text style={{ fontFamily: font.mono600, fontSize: 10, color: t.warn, letterSpacing: 0.8 }}>{nameOfCity(c.city).toUpperCase()}</Text>
                        {c.left.map(p => (
                          <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={`Añadir ${p.name} a un día`} onPress={() => setSheet({ kind: 'left', placeId: p.id, city: c.city, name: p.name })} style={{ minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                            <Text numberOfLines={1} style={{ flex: 1, fontFamily: font.cond600, fontSize: 16, color: t.body, textTransform: 'uppercase' }}>{p.name}</Text>
                            <Text style={{ fontFamily: font.mono600, fontSize: 10, color: t.accentText, letterSpacing: 0.8 }}>AÑADIR A DÍA…</Text>
                          </Pressable>
                        ))}
                      </View>
                    ))}
                  </View>
                ) : null}
                {draft.dishesLeft.length > 0 ? (
                  <View style={{ padding: 12, gap: 4, backgroundColor: t.panel }}>
                    {label(`PLATOS SIN DÍA · ${pad2(draft.dishesLeft.length)}`)}
                    <Text style={{ fontFamily: font.sans, fontSize: 13, lineHeight: 19, color: t.body }}>{draft.dishesLeft.map(e => `${e.name} (${nameOfCity(e.city)})`).join(', ')}. Su ciudad no está en el viaje o ya tiene los días llenos de comida.</Text>
                  </View>
                ) : null}
                {draft.wishlist.some(p => !draft.cityDays.some(c => c.city === p.city)) ? (
                  <View style={{ padding: 12, gap: 4, backgroundColor: t.panel }}>
                    {label('DE CIUDADES FUERA DEL VIAJE')}
                    <Text style={{ fontFamily: font.sans, fontSize: 13, lineHeight: 19, color: t.body }}>
                      {draft.wishlist.filter(p => !draft.cityDays.some(c => c.city === p.city)).slice(0, 8).map(p => p.name).join(', ')}.
                    </Text>
                  </View>
                ) : null}
              </>
            )}
          </ScrollView>
          <View style={{ paddingHorizontal: 20, paddingTop: 10, borderTopWidth: 1, borderTopColor: t.line, gap: 8 }}>
            {primary(saving ? 'Guardando…' : !tripReady ? 'Cargando viaje…' : replanId ? 'Guardar cambios' : 'Abrir mi viaje', () => { void save() }, saving || !tripReady || draft.days.length === 0)}
            <Text style={{ fontFamily: font.sans, fontSize: 12, lineHeight: 17, color: t.dim, textAlign: 'center' }}>
              {replanId ? 'Se rehace el itinerario de este viaje con lo que ves aquí.' : 'Se guarda en este móvil. Podrás cambiarlo todo después.'}
            </Text>
          </View>

          <Modal visible={sheet != null} transparent animationType="slide" onRequestClose={() => setSheet(null)}>
            <Pressable accessibilityLabel="Cerrar" onPress={() => setSheet(null)} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.55)' }} />
            <View style={{ maxHeight: '75%', backgroundColor: t.bg, borderTopWidth: 1, borderTopColor: t.line, paddingTop: 16, paddingBottom: insets.bottom + 14 }}>
              <ScrollView contentContainerStyle={{ paddingHorizontal: 20, gap: 10 }}>
                {sheet?.kind === 'stop' || sheet?.kind === 'left' ? (
                  <>
                    <Text accessibilityRole="header" style={{ fontFamily: font.cond700, fontSize: 24, lineHeight: 26, color: t.fg, textTransform: 'uppercase' }}>{sheet.name}</Text>
                    {sheet.kind === 'stop' && cityDaysOf(sheet.city).length < 2
                      ? <Text style={{ fontFamily: font.sans, fontSize: 13, lineHeight: 19, color: t.body }}>{nameOfCity(sheet.city)} solo tiene un día en el viaje, así que no hay otro al que moverla. Dale más días a la ciudad arriba, en «Ciudades».</Text>
                      : label(sheet.kind === 'stop' ? `MOVER A OTRO DÍA DE ${nameOfCity(sheet.city).toUpperCase()}` : `AÑADIR A UN DÍA DE ${nameOfCity(sheet.city).toUpperCase()}`)}
                    {(sheet.kind === 'stop' && cityDaysOf(sheet.city).length < 2 ? [] : cityDaysOf(sheet.city)).map((d, i) => {
                      const here = sheet.kind === 'stop' && sheet.cityDay === i + 1
                      return (
                        <Pressable
                          key={d.number}
                          accessibilityRole="button"
                          disabled={here}
                          onPress={() => {
                            push([{ kind: sheet.kind === 'stop' ? 'moveStop' : 'addStop', city: sheet.city, placeId: sheet.placeId, day: i + 1 }])
                            setSheet(null)
                          }}
                          style={{ minHeight: 48, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: t.panel, opacity: here ? 0.4 : 1 }}
                        >
                          <Text style={{ fontFamily: font.mono600, fontSize: 12, color: t.fg, letterSpacing: 0.8 }}>DÍA {pad2(d.number)}</Text>
                          <Text numberOfLines={1} style={{ flex: 1, fontFamily: font.sans, fontSize: 13, color: t.body }}>{d.title}</Text>
                          <Text style={{ fontFamily: font.mono, fontSize: 10, color: t.dim, letterSpacing: 0.6 }}>{here ? 'AQUÍ' : `${d.stops.length} PARADAS`}</Text>
                        </Pressable>
                      )
                    })}
                    {sheet.kind === 'stop' ? (
                      <Pressable accessibilityRole="button" onPress={() => { push([{ kind: 'removeStop', city: sheet.city, placeId: sheet.placeId }]); setSheet(null) }} style={{ minHeight: 48, paddingHorizontal: 12, justifyContent: 'center', backgroundColor: t.panel, borderLeftWidth: 3, borderLeftColor: t.warn }}>
                        <Text style={{ fontFamily: font.mono600, fontSize: 12, color: t.warn, letterSpacing: 0.8 }}>QUITAR DEL VIAJE</Text>
                      </Pressable>
                    ) : null}
                  </>
                ) : sheet?.kind === 'history' ? (
                  <>
                    <Text accessibilityRole="header" style={{ fontFamily: font.cond700, fontSize: 24, color: t.fg, textTransform: 'uppercase' }}>Historial</Text>
                    <Text style={{ fontFamily: font.sans, fontSize: 13, lineHeight: 19, color: t.body }}>Deshaz cualquier cambio suelto: los demás se quedan como están.</Text>
                    {changes.length === 0 ? <Text style={{ fontFamily: font.sans, fontSize: 13, color: t.dim }}>Sin cambios.</Text> : null}
                    {historyGroups.map(g => (
                      <View key={g.title} style={{ gap: 6 }}>
                        {label(g.title)}
                        {g.items.map(c => {
                          const dead = applied.skipped.includes(c.id)
                          return (
                            <View key={c.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, backgroundColor: t.panel }}>
                              <View style={{ flex: 1, gap: 2 }}>
                                <Text style={{ fontFamily: font.sans, fontSize: 14, lineHeight: 19, color: dead ? t.dim : t.fg, textDecorationLine: dead ? 'line-through' : 'none' }}>{changeLabel(c, { places: catalog.places })}</Text>
                                {c.why ? <Text style={{ fontFamily: font.sans, fontSize: 12, lineHeight: 17, color: t.body }}>{c.why}</Text> : null}
                                {dead || c.by === 'ai' ? (
                                  <Text style={{ fontFamily: font.mono600, fontSize: 9, color: dead ? t.warn : t.accentText, letterSpacing: 0.8 }}>{[c.by === 'ai' ? 'PROPUESTO POR IA' : null, dead ? 'YA NO APLICA' : null].filter(Boolean).join(' · ')}</Text>
                                ) : null}
                              </View>
                              {small('DESHACER', () => undo(c.id), { a11y: `Deshacer: ${changeLabel(c, { places: catalog.places })}` })}
                            </View>
                          )
                        })}
                      </View>
                    ))}
                  </>
                ) : sheet?.kind === 'review' && review ? (
                  <>
                    <Text accessibilityRole="header" style={{ fontFamily: font.cond700, fontSize: 24, color: t.fg, textTransform: 'uppercase' }}>Repaso con IA</Text>
                    {review.loading ? (
                      <Text style={{ fontFamily: font.mono600, fontSize: 12, color: t.dim, letterSpacing: 1, paddingVertical: 20 }}>LEYENDO TU VIAJE…</Text>
                    ) : review.error ? (
                      <Text style={{ fontFamily: font.sans, fontSize: 14, lineHeight: 20, color: t.body }}>{review.error}</Text>
                    ) : (
                      <>
                        {review.summary ? <Text style={{ fontFamily: font.sans, fontSize: 14, lineHeight: 20, color: t.body }}>{review.summary}</Text> : null}
                        {review.proposals.length === 0 ? (
                          <Text style={{ fontFamily: font.sans, fontSize: 13, lineHeight: 19, color: t.dim }}>No quedan propuestas. Lo aceptado está en el historial y se puede deshacer.</Text>
                        ) : review.proposals.map((p, i) => (
                          <View key={i} style={{ padding: 12, gap: 8, backgroundColor: t.panel }}>
                            <Text style={{ fontFamily: font.cond700, fontSize: 18, lineHeight: 21, color: t.fg, textTransform: 'uppercase' }}>{changeLabel(p.change, { places: catalog.places })}</Text>
                            <Text style={{ fontFamily: font.sans, fontSize: 13, lineHeight: 19, color: t.body }}>{p.why}</Text>
                            <View style={{ flexDirection: 'row', gap: 8 }}>
                              <Tap accessibilityRole="button" onPress={() => answerProposal(p, true)} style={{ flex: 1, height: 44, alignItems: 'center', justifyContent: 'center', backgroundColor: t.accent }}>
                                <Text style={{ fontFamily: font.cond700, fontSize: 15, color: t.onAccent, textTransform: 'uppercase', letterSpacing: 0.6 }}>Aceptar</Text>
                              </Tap>
                              <Tap accessibilityRole="button" onPress={() => answerProposal(p, false)} style={{ flex: 1, height: 44, alignItems: 'center', justifyContent: 'center', backgroundColor: t.bg }}>
                                <Text style={{ fontFamily: font.cond700, fontSize: 15, color: t.fg, textTransform: 'uppercase', letterSpacing: 0.6 }}>Descartar</Text>
                              </Tap>
                            </View>
                          </View>
                        ))}
                      </>
                    )}
                  </>
                ) : null}
                {small('CERRAR', () => setSheet(null))}
              </ScrollView>
            </View>
          </Modal>
        </View>
      ) : null}
    </View>
  )
}
